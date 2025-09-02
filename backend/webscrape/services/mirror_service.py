# -*- coding: utf-8 -*-
from __future__ import annotations

from typing import Optional, Tuple
from datetime import timedelta
import logging
from decimal import Decimal

from django.db import transaction
from django.core.cache import caches
from django.utils import timezone
from django.contrib.auth import get_user_model
from rest_framework.exceptions import APIException, ValidationError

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
PENDING_TTL_DAYS = 7


def _has_open_pending(reference_id: int) -> bool:
    return MirrorPendingChange.objects.filter(
        reference_id=reference_id, status="pending"
    ).exists()


def _stock_lock_key(reference_id: int) -> str:
    return f"mirror:stocklock:{reference_id}"


def _release_stock_lock(reference_id: int) -> None:
    _cache.delete(_stock_lock_key(reference_id))


def _set_out_of_stock_once(reference_id: int) -> None:
    """
    فقط یکبار تا وقتی pending باز است: ووکامرس را موقتاً outofstock می‌کنیم.
    quantity را تغییر نمی‌دهیم.
    """
    if _cache.add(_stock_lock_key(reference_id), "1", timeout=STOCK_LOCK_TTL):
        transaction.on_commit(
            lambda: wp_update_stock(reference_id=reference_id, in_stock=False)
        )


def _restore_instock(reference_id: int) -> None:
    """
    اگر pending باز نداریم، ووکامرس را instock می‌کنیم.
    """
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


# ====== به‌روزرسانی موجودی/وضعیت در DB محلی ======
def _freeze_local_product_availability(reference_id: int) -> None:
    """
    فقط stock_status را outofstock می‌کنیم. quantity دست نمی‌خورد.
    """
    prod_id = (
        ReferenceProduct.objects.filter(pk=reference_id)
        .values_list("main_product_id", flat=True)
        .first()
    )
    if not prod_id:
        return
    pr = (
        Product.objects.filter(pk=prod_id)
        .only("id", "stock_status")
        .first()
    )
    if not pr:
        return
    if pr.stock_status != "outofstock":
        pr.stock_status = "outofstock"
        pr.save(update_fields=["stock_status", "updated_at"])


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


def _apply_prices_to_local_product(reference_id: int, regular, sale, discount) -> None:
    """
    قیمت‌های Product اصلی مرتبط با Reference را اعمال می‌کند.
    """
    prod_id = (
        ReferenceProduct.objects.filter(pk=reference_id)
        .values_list("main_product_id", flat=True)
        .first()
    )
    if not prod_id:
        return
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
    if not pr:
        return
    pr.use_company_price = False
    pr.regular_price = regular or 0
    pr.sale_price = sale if sale is not None else None
    if discount is not None:
        pr.discount_percent = discount
    pr.save(
        update_fields=[
            "use_company_price",
            "regular_price",
            "sale_price",
            "discount_percent",
        ]
    )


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
    """
    اگر تفاوتی با snapshot بایند دید → پندینگ می‌سازیم.
    هم‌زمان: ووکامرس و DB محلی outofstock می‌شوند (بدون دست‌زدن به quantity).
    """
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

    open_pending_qs = MirrorPendingChange.objects.filter(
        reference_id=reference_id, status="pending"
    )
    if gate_on_pending and open_pending_qs.exists():
        # فقط snapshot را آپدیت نکنیم تا بتوانیم روی expire قیمت قبلی را برگردانیم
        # (پس اینجا snapshot را دست‌نمی‌زنیم)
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
        pending.expires_at = timezone.now() + timedelta(days=PENDING_TTL_DAYS)
        pending.save()

        # Freeze/locks: وو و DB محلی outofstock؛ quantity دست نمی‌خورد
        _set_out_of_stock_once(reference_id)
        _freeze_local_product_availability(reference_id)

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


# ====== Approve / Reject (با پشتیبانی override در approve) ======

def _as_dec_or_none(v):
    if v in (None, ""):
        return None
    try:
        return Decimal(str(v))
    except Exception:
        return None

def _as_bool_or_none(v):
    if v in (None, ""):
        return None
    s = str(v).strip().lower()
    if s in ("1","true","yes","y","on"):  return True
    if s in ("0","false","no","n","off"): return False
    return None


def approve_pending(
    reference_id: int,
    actor: Optional[User] = None,
    note: Optional[str] = None,
    *,
    # --- جدید: override ها ---
    override_regular_price: Optional[object] = None,
    override_sale_price: Optional[object] = None,
    override_discount_percent: Optional[object] = None,
    override_price: Optional[object] = None,
    override_is_available: Optional[object] = None,
):
    """
    اگر override_* ها ارسال شوند، دقیقاً همان‌ها اعمال می‌شوند؛
    در غیر اینصورت از فیلدهای pending استفاده می‌کنیم.
    سپس pending ⇒ approved و snapshots با مقادیر نهایی به‌روزرسانی می‌شوند.
    """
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

        # before برای لاگ
        before_snapshot = {}
        if binding:
            before_snapshot = dict(
                before_regular=binding.last_seen_regular,
                before_sale=binding.last_seen_sale,
                before_discount=binding.last_seen_discount,
                before_price=binding.last_seen_price,
                before_available=binding.last_seen_available,
            )

        # --- نهایی‌سازی مقدارها: یا override یا pending ---
        final_regular   = _as_dec_or_none(override_regular_price)
        final_sale      = _as_dec_or_none(override_sale_price)
        final_discount  = _as_dec_or_none(override_discount_percent)
        final_price     = _as_dec_or_none(override_price)
        final_available = _as_bool_or_none(override_is_available)

        if final_regular is None and pending.regular_price is not None:
            final_regular = Decimal(str(pending.regular_price))
        if final_sale is None and pending.sale_price is not None:
            final_sale = Decimal(str(pending.sale_price))
        if final_discount is None and pending.discount_percent is not None:
            final_discount = Decimal(str(pending.discount_percent))
        if final_price is None and pending.price is not None:
            final_price = Decimal(str(pending.price))
        if final_available is None:
            final_available = True  # روی approve پیش‌فرض instock شود

        # WordPress: معمولاً price = sale
        wp_price = final_sale if final_sale is not None else Decimal("0")
        wp_price_str   = str(wp_price) if final_sale is not None else ""
        wp_regular_str = str(final_regular) if final_regular is not None else ""

        # 1) وردپرس
        try:
            wp_update_price_and_stock(
                reference_id,
                price=wp_price_str,
                regular=wp_regular_str,
                stock=None,
                in_stock=bool(final_available),
            )
        except Exception as e:
            log.exception("approve_pending: wp update failed for ref=%s", reference_id)
            raise ValidationError({"detail": f"WP error: {e}"})

        # 2) دیتابیس محلی
        _apply_prices_to_local_product(reference_id, final_regular, final_sale, final_discount)
        if final_available:
            _restore_local_product_availability(reference_id)
        else:
            _freeze_local_product_availability(reference_id)

        # 3) بستن پندینگ
        pending.status = "approved"
        pending.applied_at = timezone.now()
        pending.decided_by = actor
        pending.decided_note = note or pending.decided_note
        pending.save(update_fields=["status","applied_at","decided_by","decided_note"])

        # 4) snapshot بایند
        if binding:
            binding.last_seen_regular   = final_regular
            binding.last_seen_sale      = final_sale
            binding.last_seen_discount  = final_discount
            binding.last_seen_price     = wp_price
            binding.last_seen_available = bool(final_available)
            binding.last_sync_at        = timezone.now()
            binding.save(update_fields=[
                "last_seen_regular","last_seen_sale","last_seen_discount",
                "last_seen_price","last_seen_available","last_sync_at"
            ])

        # 5) لاگ
        _create_changelog(
            action="approve",
            reference_id=reference_id,
            actor=actor,
            source_list_id=pending.source_list_id,
            before=before_snapshot,
            after=dict(
                after_regular=final_regular,
                after_sale=final_sale,
                after_discount=final_discount,
                after_price=wp_price,
                after_available=bool(final_available),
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

    # پس از رد: محصول outofstock می‌ماند (تا ادمین تصمیم جدید بگیرد)
    _release_stock_lock(reference_id)


# ====== Expire (۷ روز) ======
def expire_stale_pendings(now=None):
    """
    پندینگ‌های منقضی: status=expired
    قیمت قبلی (قبل detect) برگردانده می‌شود و محصول outofstock می‌ماند.
    """
    now = now or timezone.now()
    pendings = list(
        MirrorPendingChange.objects.select_related("reference", "source_list")
        .filter(status="pending", expires_at__lt=now)
    )
    for p in pendings:
        with transaction.atomic():
            # پیدا کردن لاگ detect متناظر برای استخراج قیمت‌های قبل
            detect_log = (
                MirrorChangeLog.objects.filter(
                    reference_id=p.reference_id, action="detect", created_at__lte=p.detected_at
                )
                .order_by("-created_at")
                .first()
            )

            prev_regular = getattr(detect_log, "before_regular", None) if detect_log else None
            prev_sale = getattr(detect_log, "before_sale", None) if detect_log else None
            prev_discount = getattr(detect_log, "before_discount", None) if detect_log else None

            # ووکامرس: برگشت قیمت قبلی و outofstock
            try:
                wp_update_price_and_stock(
                    p.reference_id,
                    price=str(prev_sale or "") if prev_sale is not None else "",
                    regular=str(prev_regular or "") if prev_regular is not None else "",
                    stock=None,
                    in_stock=False,
                )
            except Exception as e:
                log.exception("expire_stale_pendings: WP revert failed for ref=%s", p.reference_id)
            # DB محلی: برگرداندن قیمت قبلی و outofstock
            _apply_prices_to_local_product(p.reference_id, prev_regular, prev_sale, prev_discount)
            _freeze_local_product_availability(p.reference_id)

            p.status = "expired"
            p.save(update_fields=["status"])

            _create_changelog(
                action="expire",
                reference_id=p.reference_id,
                actor=None,
                source_list_id=p.source_list_id,
                before=dict(
                    before_regular=p.regular_price,
                    before_sale=p.sale_price,
                    before_discount=p.discount_percent,
                    before_price=p.price,
                    before_available=p.is_available,
                ),
                after=dict(
                    after_regular=prev_regular,
                    after_sale=prev_sale,
                    after_discount=prev_discount,
                    after_available=False,
                ),
            )
