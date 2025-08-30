# -*- coding: utf-8 -*-
from __future__ import annotations
import hashlib
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from django.db import transaction
from django.utils import timezone

from webscrape.models import (
    ReferenceProduct, Product,
    PartnerInventoryList, PartnerInventoryItem,
    MirrorBinding, MirrorPendingChange, MirrorChangeLog,
)

# ----------------- helpers -----------------
def D(v):
    if v is None or v == "":
        return None
    try:
        return Decimal(v).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, TypeError, ValueError):
        return None

def clamp_dp(dp: Decimal | None):
    if dp is None: return Decimal("0")
    if dp < 0: return Decimal("0")
    if dp > 100: return Decimal("100")
    return Decimal(dp).quantize(Decimal("1"), rounding=ROUND_HALF_UP)

def sale_from_dp(regular: Decimal | None, dp: Decimal | None):
    if regular is None or regular <= 0: return None
    dp = clamp_dp(dp)
    if dp == 0: return None
    s = (regular * (Decimal(100) - dp) / Decimal(100)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return max(Decimal(0), s)

def dp_from_sale(regular: Decimal | None, sale: Decimal | None):
    if regular is None or regular <= 0 or sale is None: return Decimal("0")
    if sale >= regular: return Decimal("0")
    dp = (Decimal(100) - (sale * Decimal(100) / regular)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if dp < 0: dp = Decimal("0")
    if dp > 100: dp = Decimal("100")
    return dp

def make_hash(reference_id: int, regular, discount, sale, is_available) -> str:
    parts = [
        str(reference_id),
        str(regular if regular is not None else ""),
        str(discount if discount is not None else ""),
        str(sale if sale is not None else ""),
        "1" if is_available else "0",
    ]
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()

def _log(ref: ReferenceProduct, action: str, source_list: PartnerInventoryList | None = None,
         actor=None, before=None, after=None):
    MirrorChangeLog.objects.create(
        reference=ref,
        source_list=source_list,
        action=action,
        actor=actor,
        before_regular=(before or {}).get("regular"),
        before_sale=(before or {}).get("sale"),
        before_discount=(before or {}).get("discount"),
        before_price=(before or {}).get("price"),
        before_available=(before or {}).get("available"),
        after_regular=(after or {}).get("regular"),
        after_sale=(after or {}).get("sale"),
        after_discount=(after or {}).get("discount"),
        after_price=(after or {}).get("price"),
        after_available=(after or {}).get("available"),
    )

# ----------------- core ops -----------------

@transaction.atomic
def bind_reference(*, reference_id: int, source_list_id: int, force: bool = False, actor=None):
    """
    بایند کردن یک لیست همکار به مرجع. اگر آیتمی برای این مرجع در آن لیست باشد،
    Reference اصلی (main_product) همسو می‌شود و اسنپ‌شات بایند به‌روزرسانی می‌گردد.
    """
    ref = ReferenceProduct.objects.select_for_update().get(id=reference_id)
    sl  = PartnerInventoryList.objects.get(id=source_list_id)

    binding, created = MirrorBinding.objects.select_for_update().get_or_create(
        reference=ref, defaults=dict(source_list=sl)
    )
    if not created and binding.source_list_id != sl.id:
        if not force:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("برای این مرجع قبلاً بایند شده. برای جایگزینی force بده.")
        binding.source_list = sl

    pitem = (PartnerInventoryItem.objects
             .filter(list=sl, reference=ref)
             .order_by("-updated_at", "-id")
             .first())

    before = dict(
        regular=binding.last_seen_regular,
        sale=binding.last_seen_sale,
        discount=binding.last_seen_discount,
        price=binding.last_seen_price,
        available=binding.last_seen_available,
    )

    if pitem:
        new_regular = D(pitem.regular_price) or Decimal("0")
        new_dp      = clamp_dp(D(pitem.discount_percent))
        new_sale    = D(pitem.sale_price)
        if new_sale is None:
            new_sale = sale_from_dp(new_regular, new_dp)
        new_price   = new_sale if (new_sale is not None and new_sale < new_regular) else new_regular
        new_avail   = bool(pitem.is_available)

        mp: Product | None = getattr(ref, "main_product", None)
        if mp:
            mp.regular_price = new_regular
            mp.sale_price    = new_sale
            mp.discount_percent = new_dp
            mp.stock_status  = "instock" if new_avail else "outofstock"
            mp.stock_quantity = 0 if not new_avail else max(mp.stock_quantity or 0, 1)
            mp.save()

        binding.last_seen_regular   = new_regular
        binding.last_seen_sale      = new_sale
        binding.last_seen_discount  = new_dp
        binding.last_seen_price     = new_price
        binding.last_seen_available = new_avail
        binding.last_seen_hash      = make_hash(ref.id, new_regular, new_dp, new_sale, new_avail)
        binding.enabled = True
        binding.paused  = False
        binding.save()

        _log(ref, "switch_source" if not created else "detect", sl, actor, before=before, after=dict(
            regular=new_regular, sale=new_sale, discount=new_dp, price=new_price, available=new_avail
        ))
    else:
        binding.enabled = True
        binding.paused  = False
        binding.save()
        _log(ref, "switch_source" if not created else "detect", sl, actor, before=before, after=None)

    return binding


@transaction.atomic
def detect_partner_update(*, partner_item_id: int, gate_on_pending: bool = True):
    """
    از Celery صدا زده می‌شود: بررسی آیتم همکار → اگر به بایند فعال تعلق دارد و با اسنپ‌شات فرق دارد:
    - MirrorPendingChange را ایجاد/آپدیت می‌کنیم
    - Gate: محصول مرجع (main_product) موقتاً ناموجود می‌شود تا تأیید ادمین
    """
    p = (PartnerInventoryItem.objects
         .select_related("list", "reference")
         .select_for_update()
         .get(id=partner_item_id))
    ref = p.reference

    try:
        binding = MirrorBinding.objects.select_for_update().get(reference=ref, enabled=True)
    except MirrorBinding.DoesNotExist:
        return None

    if binding.paused or binding.source_list_id != p.list_id:
        return None

    reg = D(p.regular_price) or Decimal("0")
    dp  = clamp_dp(D(p.discount_percent))
    sp  = D(p.sale_price)
    if sp is None:
        sp = sale_from_dp(reg, dp)
    fp  = sp if (sp is not None and sp < reg) else reg
    av  = bool(p.is_available)

    new_hash = make_hash(ref.id, reg, dp, sp, av)
    if new_hash == binding.last_seen_hash:
        return None  # تغییری نسبت به آخرین وضعیت تایید‌شده نیست

    # OneToOne: pending را بساز/آپدیت کن
    pending, created = MirrorPendingChange.objects.get_or_create(
        reference=ref,
        defaults=dict(
            source_list=binding.source_list,
            regular_price=reg, sale_price=sp, discount_percent=dp, price=fp,
            is_available=av, status="pending"
        )
    )
    if not created:
        pending.source_list = binding.source_list
        pending.regular_price = reg
        pending.sale_price = sp
        pending.discount_percent = dp
        pending.price = fp
        pending.is_available = av
        pending.status = "pending"
        pending.detected_at = timezone.now()
        pending.save()

    _log(ref, "detect", binding.source_list, None,
         before=dict(
             regular=binding.last_seen_regular, sale=binding.last_seen_sale,
             discount=binding.last_seen_discount, price=binding.last_seen_price,
             available=binding.last_seen_available
         ),
         after=dict(regular=reg, sale=sp, discount=dp, price=fp, available=av)
    )

    # Gate → ناموجود کردن محصول اصلی
    if gate_on_pending:
        mp: Product | None = getattr(ref, "main_product", None)
        if mp:
            mp.stock_status = "outofstock"
            mp.stock_quantity = 0
            mp.save()
        _log(ref, "pause", binding.source_list)

    return pending


@transaction.atomic
def approve_pending(*, reference_id: int, actor):
    ref = ReferenceProduct.objects.select_for_update().get(id=reference_id)
    binding = MirrorBinding.objects.select_for_update().get(reference=ref, enabled=True)
    pending = MirrorPendingChange.objects.select_for_update().get(reference=ref)

    before = dict(
        regular=binding.last_seen_regular, sale=binding.last_seen_sale,
        discount=binding.last_seen_discount, price=binding.last_seen_price,
        available=binding.last_seen_available,
    )

    # به‌روزرسانی اسنپ‌شات بایند
    binding.last_seen_regular   = pending.regular_price
    binding.last_seen_sale      = pending.sale_price
    binding.last_seen_discount  = pending.discount_percent
    binding.last_seen_price     = pending.price
    binding.last_seen_available = pending.is_available
    binding.last_seen_hash      = make_hash(ref.id, pending.regular_price, pending.discount_percent,
                                           pending.sale_price, pending.is_available)
    binding.save()

    # همسوسازی محصول اصلی
    mp: Product | None = getattr(ref, "main_product", None)
    if mp:
        mp.regular_price = D(pending.regular_price) or Decimal("0")
        mp.sale_price    = D(pending.sale_price)
        mp.discount_percent = D(pending.discount_percent) or Decimal("0")
        mp.stock_status  = "instock" if pending.is_available else "outofstock"
        mp.stock_quantity = 0 if not pending.is_available else max(mp.stock_quantity or 0, 1)
        mp.save()

    # بستن پندینگ
    pending.status = "approved"
    pending.applied_at = timezone.now()
    pending.decided_by = actor
    pending.save()

    _log(ref, "approve", binding.source_list, actor, before=before, after=dict(
        regular=binding.last_seen_regular, sale=binding.last_seen_sale,
        discount=binding.last_seen_discount, price=binding.last_seen_price,
        available=binding.last_seen_available,
    ))
    _log(ref, "resume", binding.source_list, actor)

    return True


@transaction.atomic
def reject_pending(*, reference_id: int, actor, note: str | None = None):
    ref = ReferenceProduct.objects.select_for_update().get(id=reference_id)
    binding = MirrorBinding.objects.select_for_update().get(reference=ref, enabled=True)
    pending = MirrorPendingChange.objects.select_for_update().get(reference=ref)

    # Reference به همان last_seen باقی می‌ماند؛ Gate برداشته شود
    mp: Product | None = getattr(ref, "main_product", None)
    if mp:
        mp.stock_status = "instock" if binding.last_seen_available else "outofstock"
        mp.stock_quantity = 0 if not binding.last_seen_available else max(mp.stock_quantity or 0, 1)
        mp.save()

    pending.status = "rejected"
    pending.applied_at = timezone.now()
    pending.decided_by = actor
    pending.decided_note = note or ""
    pending.save()

    _log(ref, "reject", binding.source_list, actor)

    return True
