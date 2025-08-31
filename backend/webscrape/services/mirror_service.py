# -*- coding: utf-8 -*-
from __future__ import annotations

from typing import Optional, Tuple
from django.db import transaction
from django.core.cache import caches
from django.utils import timezone
from django.contrib.auth import get_user_model
from rest_framework.exceptions import APIException

from webscrape.models import (
    MirrorBinding,
    MirrorPendingChange,
    MirrorChangeLog,
    PartnerInventoryItem,
    ReferenceProduct,
)

from webscrape.adapters.wp_adapter import (
    wp_update_stock,
    wp_update_price_and_stock,
)

User = get_user_model()

# ====== کش/قفل برای کنترل ناموجود کردن ======
_cache = caches["default"]
STOCK_LOCK_TTL = 60 * 10  # 10 دقیقه

def _has_open_pending(reference_id: int) -> bool:
    return MirrorPendingChange.objects.filter(reference_id=reference_id, status="pending").exists()

def _stock_lock_key(reference_id: int) -> str:
    return f"mirror:stocklock:{reference_id}"

def _release_stock_lock(reference_id: int) -> None:
    _cache.delete(_stock_lock_key(reference_id))

def _set_out_of_stock_once(reference_id: int) -> None:
    if _cache.add(_stock_lock_key(reference_id), "1", timeout=STOCK_LOCK_TTL):
        transaction.on_commit(lambda: wp_update_stock(reference_id=reference_id, in_stock=False))

def _restore_instock(reference_id: int) -> None:
    def _do():
        if not _has_open_pending(reference_id):
            wp_update_stock(reference_id=reference_id, in_stock=True)
        _release_stock_lock(reference_id)
    transaction.on_commit(_do)

# ====== ابزارهای سازگاری ======

class Conflict(APIException):
    status_code = 409
    default_detail = "Conflict"

def _create_changelog(
    *,
    action: str,
    reference_id: int,
    actor: Optional[User],
    source_list_id: Optional[int] = None,
    before: dict | None = None,
    after: dict | None = None,
) -> None:
    payload = {
        "action": action,
        "reference_id": int(reference_id),
    }
    if source_list_id is not None:
        payload["source_list_id"] = int(source_list_id)
    if actor is not None:
        payload["actor"] = actor

    # فیلدهای قبل/بعد اختیاری
    before = before or {}
    after = after or {}
    mapping = dict(
        before_regular="before_regular",
        before_sale="before_sale",
        before_discount="before_discount",
        before_price="before_price",
        before_available="before_available",
        after_regular="after_regular",
        after_sale="after_sale",
        after_discount="after_discount",
        after_price="after_price",
        after_available="after_available",
    )
    for k, fld in mapping.items():
        if k in before:
            payload[fld] = before[k]
        if k in after:
            payload[fld] = after[k]

    MirrorChangeLog.objects.create(**payload)

# ====== منطق بایند ======

def bind_reference(reference_id: int, source_list_id: int, force: bool = False, actor: Optional[User] = None) -> MirrorBinding:
    with transaction.atomic():
        b, created = MirrorBinding.objects.select_for_update().get_or_create(
            reference_id=reference_id,
            defaults={"source_list_id": source_list_id, "enabled": True, "paused": False},
        )
        if created:
            pass
        else:
            if b.source_list_id != source_list_id:
                if not force:
                    raise Conflict("Mirror source is another list; set force=true to switch")
                b.source_list_id = source_list_id
                b.enabled = True
                b.paused = False
                b.save(update_fields=["source_list_id", "enabled", "paused"])
            else:
                if not b.enabled or b.paused:
                    b.enabled = True
                    b.paused = False
                    b.save(update_fields=["enabled", "paused"])

        _create_changelog(
            action="switch_source" if not created else "detect",
            reference_id=reference_id,
            actor=actor,
            source_list_id=b.source_list_id,
        )
        return b

# ====== تشخیص تغییر ======

def _binding_diff(binding: MirrorBinding, pitem: PartnerInventoryItem) -> Tuple[bool, dict]:
    """
    اختلاف بین آخرین اسنپ‌شات بایند و وضعیت فعلی آیتم همکار.
    """
    diff, changed = {}, False
    pairs = [
        ("regular_price", "last_seen_regular"),
        ("sale_price", "last_seen_sale"),
        ("discount_percent", "last_seen_discount"),
        ("price", "last_seen_price"),
        ("is_available", "last_seen_available"),
    ]
    for item_field, snap_field in pairs:
        src_val = getattr(pitem, item_field, None)
        ref_val = getattr(binding, snap_field, None)
        if src_val != ref_val:
            diff[item_field] = {"from": ref_val, "to": src_val}
            changed = True
    return changed, diff


def upsert_pending_from_partner_update(reference_id: int, pitem: PartnerInventoryItem, gate_on_pending: bool = True) -> Optional[MirrorPendingChange]:
    binding = (MirrorBinding.objects
               .select_related("reference", "source_list")
               .filter(reference_id=reference_id, source_list_id=pitem.list_id, enabled=True, paused=False)
               .first())
    if not binding:
        return None

    changed, diff = _binding_diff(binding, pitem)
    if not changed:
        return None

    with transaction.atomic():
        # چون OneToOne هست، یا می‌سازیم یا همان را آپدیت می‌کنیم
        pending, created = MirrorPendingChange.objects.select_for_update().get_or_create(
            reference_id=reference_id,
            defaults=dict(
                source_list_id=pitem.list_id,
                status="pending",
            ),
        )
        # ست‌کردن «to»‌ها روی فیلدهای پندینگ
        pending.diff = diff  # ← property روی مدل
        pending.source_list_id = pitem.list_id
        pending.status = "pending"
        pending.expires_at = pending.expires_at or (timezone.now() + timezone.timedelta(days=7))
        pending.save()

        # موجودی مرجع را موقتاً out-of-stock کن
        _set_out_of_stock_once(reference_id)

        # لاگ
        _create_changelog(
            action="detect",
            reference_id=reference_id,
            actor=None,
            source_list_id=pitem.list_id,
            before=dict(
                before_regular=binding.last_seen_regular,
                before_sale=binding.last_seen_sale,
                before_discount=binding.last_seen_discount,
                before_price=binding.last_seen_price,
                before_available=binding.last_seen_available,
            ),
            after=dict(
                after_regular=pending.regular_price,
                after_sale=pending.sale_price,
                after_discount=pending.discount_percent,
                after_price=pending.price,
                after_available=pending.is_available,
            ),
        )
        return pending


def detect_partner_update(partner_item_id: int, gate_on_pending: bool = True):
    pitem = (PartnerInventoryItem.objects
             .select_related("reference", "list")
             .filter(pk=partner_item_id)
             .first())
    if not pitem or not pitem.reference_id:
        return
    upsert_pending_from_partner_update(reference_id=pitem.reference_id, pitem=pitem, gate_on_pending=gate_on_pending)

# ====== تأیید / رد ======

def approve_pending(reference_id: int, actor: Optional[User] = None, note: Optional[str] = None):
    with transaction.atomic():
        pending = (MirrorPendingChange.objects
                   .select_for_update()
                   .filter(reference_id=reference_id, status="pending")
                   .first())
        if not pending:
            return

        # binding برای from-values و بروزرسانی snapshot
        binding = (MirrorBinding.objects
                   .select_for_update()
                   .filter(reference_id=reference_id)
                   .first())

        # dict سازگار با .diff (from: snapshot, to: pending fields)
        d = pending.diff  # property

        # اعمال در ووکامرس/مرجع بیرونی
        price_to = d.get("sale_price", {}).get("to")
        regular_to = d.get("regular_price", {}).get("to")
        wp_update_price_and_stock(
            reference_id,
            price=str(price_to) if price_to is not None else "",
            regular=str(regular_to) if regular_to is not None else "",
            stock=None,
            in_stock=True,
        )

        # وضعیت پندینگ
        pending.status = "approved"
        pending.applied_at = timezone.now()
        pending.decided_by = actor
        pending.decided_note = note or pending.decided_note
        pending.save(update_fields=["status", "applied_at", "decided_by", "decided_note"])

        # snapshot بایند را به مقادیر «to» بروزرسانی کن
        if binding:
            binding.last_seen_regular = pending.regular_price
            binding.last_seen_sale = pending.sale_price
            binding.last_seen_discount = pending.discount_percent
            binding.last_seen_price = pending.price
            binding.last_seen_available = pending.is_available
            binding.last_sync_at = timezone.now()
            binding.save(update_fields=[
                "last_seen_regular", "last_seen_sale", "last_seen_discount",
                "last_seen_price", "last_seen_available", "last_sync_at"
            ])

        # لاگ
        _create_changelog(
            action="approve",
            reference_id=reference_id,
            actor=actor,
            source_list_id=pending.source_list_id,
            before=dict(
                before_regular=(binding.last_seen_regular if binding else None),
                before_sale=(binding.last_seen_sale if binding else None),
                before_discount=(binding.last_seen_discount if binding else None),
                before_price=(binding.last_seen_price if binding else None),
                before_available=(binding.last_seen_available if binding else None),
            ),
            after=dict(
                after_regular=pending.regular_price,
                after_sale=pending.sale_price,
                after_discount=pending.discount_percent,
                after_price=pending.price,
                after_available=pending.is_available,
            ),
        )

    _restore_instock(reference_id)


def reject_pending(reference_id: int, actor: Optional[User] = None, note: str = ""):
    with transaction.atomic():
        pending = (MirrorPendingChange.objects
                   .select_for_update()
                   .filter(reference_id=reference_id, status="pending")
                   .first())
        if not pending:
            return

        pending.status = "rejected"
        pending.decided_by = actor
        pending.decided_note = note or pending.decided_note
        pending.save(update_fields=["status", "decided_by", "decided_note"])

        _create_changelog(
            action="reject",
            reference_id=reference_id,
            actor=actor,
            source_list_id=pending.source_list_id,
        )

    # در حالت رد: موجودی را برنمی‌گردانیم؛ فقط لاک آزاد می‌شود.
    _release_stock_lock(reference_id)
