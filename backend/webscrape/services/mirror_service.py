# -*- coding: utf-8 -*-
from __future__ import annotations

from typing import Optional, Tuple
from datetime import timedelta
import hashlib
import logging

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
    Product,
)

from webscrape.adapters.wp_adapter import (
    wp_update_stock,
    wp_update_price_and_stock,
)

User = get_user_model()
log = logging.getLogger(__name__)

# ====== قفل نرم برای out-of-stock روی ووکامرس ======
_cache = caches["default"]
STOCK_LOCK_TTL = 60 * 10  # 10 دقیقه


def _has_open_pending(reference_id: int) -> bool:
    return MirrorPendingChange.objects.filter(
        reference_id=reference_id, status="pending"
    ).exists()


def _stock_lock_key(reference_id: int) -> str:
    return f"mirror:stocklock:{reference_id}"


def _release_stock_lock(reference_id: int) -> None:
    _cache.delete(_stock_lock_key(reference_id))


def _set_out_of_stock_once(reference_id: int) -> None:
    # فقط یک بار تا وقتی pending باز است
    if _cache.add(_stock_lock_key(reference_id), "1", timeout=STOCK_LOCK_TTL):
        transaction.on_commit(
            lambda: wp_update_stock(reference_id=reference_id, in_stock=False)
        )


def _restore_instock(reference_id: int) -> None:
    def _do():
        if not _has_open_pending(reference_id):
            wp_update_stock(reference_id=reference_id, in_stock=True)
        _release_stock_lock(reference_id)

    transaction.on_commit(_do)


# ====== لاگ ======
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
    payload = {"action": action, "reference_id": int(reference_id)}
    if source_list_id is not None:
        payload["source_list_id"] = int(source_list_id)
    if actor is not None:
        payload["actor"] = actor

    before = before or {}
    after = after or {}
    map_before = dict(
        before_regular="before_regular",
        before_sale="before_sale",
        before_discount="before_discount",
        before_price="before_price",
        before_available="before_available",
    )
    map_after = dict(
        after_regular="after_regular",
        after_sale="after_sale",
        after_discount="after_discount",
        after_price="after_price",
        after_available="after_available",
    )
    for k, fld in map_before.items():
        if k in before:
            payload[fld] = before[k]
    for k, fld in map_after.items():
        if k in after:
            payload[fld] = after[k]
    MirrorChangeLog.objects.create(**payload)


# ====== هماهنگ‌سازی موجودی «اینجا» ======
def _freeze_partner_item_availability(pitem: PartnerInventoryItem) -> None:
    if pitem.is_available:
        pitem.is_available = False
        pitem.save(update_fields=["is_available", "updated_at"])


def _restore_partner_item_availability(reference_id: int, source_list_id: int) -> None:
    item = (
        PartnerInventoryItem.objects.filter(
            list_id=source_list_id, reference_id=reference_id
        )
        .only("id", "is_available")
        .first()
    )
    if item and not item.is_available:
        item.is_available = True
        item.save(update_fields=["is_available", "updated_at"])


def _freeze_local_product_availability(reference_id: int) -> None:
    prod_id = (
        ReferenceProduct.objects.filter(pk=reference_id)
        .values_list("main_product_id", flat=True)
        .first()
    )
    if not prod_id:
        return
    pr = (
        Product.objects.filter(pk=prod_id)
        .only("id", "stock_status", "stock_quantity")
        .first()
    )
    if not pr:
        return
    changed = False
    if pr.stock_status != "outofstock":
        pr.stock_status = "outofstock"
        changed = True
    if (pr.stock_quantity or 0) != 0:
        pr.stock_quantity = 0
        changed = True
    if changed:
        pr.save(update_fields=["stock_status", "stock_quantity", "updated_at"])


def _restore_local_product_availability(reference_id: int) -> None:
    prod_id = (
        ReferenceProduct.objects.filter(pk=reference_id)
        .values_list("main_product_id", flat=True)
        .first()
    )
    if not prod_id:
        return
    pr = Product.objects.filter(pk=prod_id).only("id", "stock_status").first()
    if pr and pr.stock_status != "instock":
        pr.stock_status = "instock"
        pr.save(update_fields=["stock_status", "updated_at"])


# ====== بایند ======
def bind_reference(
    reference_id: int,
    source_list_id: int,
    force: bool = False,
    actor: Optional[User] = None,
) -> MirrorBinding:
    with transaction.atomic():
        b, created = MirrorBinding.objects.select_for_update().get_or_create(
            reference_id=reference_id,
            defaults={
                "source_list_id": source_list_id,
                "enabled": True,
                "paused": False,
            },
        )
        action = None
        if created:
            action = "resume"
        else:
            if b.source_list_id != source_list_id:
                if not force:
                    raise Conflict(
                        "Mirror source is another list; set force=true to switch"
                    )
                b.source_list_id = source_list_id
                b.enabled = True
                b.paused = False
                b.save(update_fields=["source_list_id", "enabled", "paused"])
                action = "switch_source"
            elif (not b.enabled) or b.paused:
                b.enabled = True
                b.paused = False
                b.save(update_fields=["enabled", "paused"])
                action = "resume"

        if action:
            _create_changelog(
                action=action,
                reference_id=reference_id,
                actor=actor,
                source_list_id=b.source_list_id,
            )
        return b


# ====== تشخیص تغییر ======
def _binding_diff(
    binding: MirrorBinding, pitem: PartnerInventoryItem
) -> Tuple[bool, dict]:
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


def upsert_pending_from_partner_update(
    reference_id: int, pitem: PartnerInventoryItem, gate_on_pending: bool = True
) -> Optional[MirrorPendingChange]:
    binding = (
        MirrorBinding.objects.select_related("reference", "source_list")
        .filter(
            reference_id=reference_id,
            source_list_id=pitem.list_id,
            enabled=True,
            paused=False,
        )
        .first()
    )
    if not binding:
        return None

    changed, _ = _binding_diff(binding, pitem)
    if not changed:
        return None

    # اگر پندینگ باز داریم و gate_on_pending=True → فقط اسنپ‌شات بایند را به‌روز کن
    open_pending_qs = MirrorPendingChange.objects.filter(
        reference_id=reference_id, status="pending"
    )
    if gate_on_pending and open_pending_qs.exists():
        binding.last_seen_regular = pitem.regular_price
        binding.last_seen_sale = pitem.sale_price
        binding.last_seen_discount = pitem.discount_percent
        binding.last_seen_price = pitem.price
        binding.last_seen_available = pitem.is_available
        binding.last_sync_at = timezone.now()
        binding.save(
            update_fields=[
                "last_seen_regular",
                "last_seen_sale",
                "last_seen_discount",
                "last_seen_price",
                "last_seen_available",
                "last_sync_at",
                "updated_at",
            ]
        )
        return open_pending_qs.first()

    with transaction.atomic():
        pending = (
            MirrorPendingChange.objects.select_for_update()
            .filter(reference_id=reference_id)
            .first()
        )
        if not pending:
            pending = MirrorPendingChange(
                reference_id=reference_id,
                source_list_id=pitem.list_id,
            )

        pending.source_list_id = pitem.list_id
        pending.regular_price = pitem.regular_price
        pending.sale_price = pitem.sale_price
        pending.discount_percent = pitem.discount_percent
        pending.price = pitem.price
        pending.is_available = pitem.is_available

        pending.status = "pending"
        pending.applied_at = None
        pending.decided_by = None
        pending.decided_note = None
        pending.detected_at = timezone.now()
        pending.expires_at = timezone.now() + timedelta(days=7)
        pending.save()

        # Freeze/locks
        _set_out_of_stock_once(reference_id)
        _freeze_local_product_availability(reference_id)
        _freeze_partner_item_availability(pitem)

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
    pitem = (
        PartnerInventoryItem.objects.select_related("reference", "list")
        .filter(pk=partner_item_id)
        .first()
    )
    if not pitem or not pitem.reference_id:
        return
    upsert_pending_from_partner_update(
        reference_id=pitem.reference_id,
        pitem=pitem,
        gate_on_pending=gate_on_pending,
    )


# ====== تأیید / رد ======
def approve_pending(
    reference_id: int, actor: Optional[User] = None, note: Optional[str] = None
):
    with transaction.atomic():
        pending = (
            MirrorPendingChange.objects.select_for_update()
            .filter(reference_id=reference_id, status="pending")
            .first()
        )
        if not pending:
            return

        binding = (
            MirrorBinding.objects.select_for_update()
            .filter(reference_id=reference_id)
            .first()
        )

        before_snapshot = {}
        if binding:
            before_snapshot = dict(
                before_regular=binding.last_seen_regular,
                before_sale=binding.last_seen_sale,
                before_discount=binding.last_seen_discount,
                before_price=binding.last_seen_price,
                before_available=binding.last_seen_available,
            )

        # 1) ووکامرس: قیمت + in_stock=True
        wp_update_price_and_stock(
            reference_id,
            price=str(pending.sale_price) if pending.sale_price is not None else "",
            regular=(
                str(pending.regular_price) if pending.regular_price is not None else ""
            ),
            stock=None,
            in_stock=True,
        )

        # 2) دیتابیس محلی: Product اصلی متناظر را هم به‌روزرسانی کن
        prod_id = (
            ReferenceProduct.objects.filter(pk=reference_id)
            .values_list("main_product_id", flat=True)
            .first()
        )
        if prod_id:
            pr = (
                Product.objects.select_for_update()
                .filter(pk=prod_id)
                .only(
                    "id",
                    "regular_price",
                    "sale_price",
                    "discount_percent",
                    "stock_status",
                    "use_company_price",
                )
                .first()
            )
            if pr:
                pr.use_company_price = False  # مطمئن شو از قیمت شرکتی override نشه
                pr.regular_price = pending.regular_price or 0
                # sale می‌تونه None باشه
                pr.sale_price = (
                    pending.sale_price if pending.sale_price is not None else None
                )
                # اگر discount_percent از pending داریم ست کن، وگرنه خود مدل محاسبه می‌کنه
                if pending.discount_percent is not None:
                    pr.discount_percent = pending.discount_percent
                pr.stock_status = "instock"
                # قیمت نهایی در متد save() از روی مقادیر بالا محاسبه می‌شود
                pr.save(
                    update_fields=[
                        "use_company_price",
                        "regular_price",
                        "sale_price",
                        "discount_percent",
                        "stock_status",
                    ]
                )

        # 3) بستن پندینگ
        pending.status = "approved"
        pending.applied_at = timezone.now()
        pending.decided_by = actor
        pending.decided_note = note or pending.decided_note
        pending.save(
            update_fields=["status", "applied_at", "decided_by", "decided_note"]
        )

        # 4) به‌روزرسانی اسنپ‌شات بایند
        if binding:
            binding.last_seen_regular = pending.regular_price
            binding.last_seen_sale = pending.sale_price
            binding.last_seen_discount = pending.discount_percent
            binding.last_seen_price = pending.price
            binding.last_seen_available = pending.is_available
            binding.last_sync_at = timezone.now()
            binding.save(
                update_fields=[
                    "last_seen_regular",
                    "last_seen_sale",
                    "last_seen_discount",
                    "last_seen_price",
                    "last_seen_available",
                    "last_sync_at",
                ]
            )

        _restore_partner_item_availability(reference_id, pending.source_list_id)
        _restore_local_product_availability(reference_id)

        _create_changelog(
            action="approve",
            reference_id=reference_id,
            actor=actor,
            source_list_id=pending.source_list_id,
            before=before_snapshot,
            after=dict(
                after_regular=pending.regular_price,
                after_sale=pending.sale_price,
                after_discount=pending.discount_percent,
                after_price=pending.price,
                after_available=pending.is_available,
            ),
        )

    _restore_instock(reference_id)

    with transaction.atomic():
        pending = (
            MirrorPendingChange.objects.select_for_update()
            .filter(reference_id=reference_id, status="pending")
            .first()
        )
        if not pending:
            return

        binding = (
            MirrorBinding.objects.select_for_update()
            .filter(reference_id=reference_id)
            .first()
        )

        before_snapshot = {}
        if binding:
            before_snapshot = dict(
                before_regular=binding.last_seen_regular,
                before_sale=binding.last_seen_sale,
                before_discount=binding.last_seen_discount,
                before_price=binding.last_seen_price,
                before_available=binding.last_seen_available,
            )

        wp_update_price_and_stock(
            reference_id,
            price=str(pending.sale_price) if pending.sale_price is not None else "",
            regular=(
                str(pending.regular_price) if pending.regular_price is not None else ""
            ),
            stock=None,
            in_stock=True,
        )

        pending.status = "approved"
        pending.applied_at = timezone.now()
        pending.decided_by = actor
        pending.decided_note = note or pending.decided_note
        pending.save(
            update_fields=["status", "applied_at", "decided_by", "decided_note"]
        )

        if binding:
            binding.last_seen_regular = pending.regular_price
            binding.last_seen_sale = pending.sale_price
            binding.last_seen_discount = pending.discount_percent
            binding.last_seen_price = pending.price
            binding.last_seen_available = pending.is_available
            binding.last_sync_at = timezone.now()
            binding.save(
                update_fields=[
                    "last_seen_regular",
                    "last_seen_sale",
                    "last_seen_discount",
                    "last_seen_price",
                    "last_seen_available",
                    "last_sync_at",
                ]
            )

        _restore_partner_item_availability(reference_id, pending.source_list_id)
        _restore_local_product_availability(reference_id)

        _create_changelog(
            action="approve",
            reference_id=reference_id,
            actor=actor,
            source_list_id=pending.source_list_id,
            before=before_snapshot,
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
        pending = (
            MirrorPendingChange.objects.select_for_update()
            .filter(reference_id=reference_id, status="pending")
            .first()
        )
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

    # اگر می‌خواهی پس از رد، ووکامرس هم instock شود، این را از کامنت خارج کن:
    # wp_update_stock(reference_id=reference_id, in_stock=True)
    _release_stock_lock(reference_id)
