# -*- coding: utf-8 -*-
from __future__ import annotations
from typing import Optional, Dict, Any
from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from django.core.cache import caches
from webscrape.models import Product, PriceReviewCandidate, PriceReviewLog
from webscrape.services.product_price_service import (
    nullify_prices_realtime,
    apply_price_realtime,
)

cache = caches["default"]

PENDING_TTL_DAYS = 14  # ربات/سلکتور/ترب
COWORKER_TTL_DAYS = 30  # همکار
LIST_CACHE_TTL = 60  # ثانیه


# --------------------------- Logging ---------------------------
def _log(
    product_id: int,
    action: str,
    actor_user_id: Optional[int] = None,
    source: str = "system",
    source_ref: Optional[str] = None,
    final_price: Optional[int] = None,
) -> None:
    PriceReviewLog.objects.create(
        product_id=product_id,
        action=action,
        actor_user_id=actor_user_id,   # ← ✅ کاما اضافه شد
        source=source,
        source_ref=source_ref,
        final_price=final_price,
    )



# --------------------------- Cache helpers ---------------------------
def _bust_product_caches(product_id: int):
    try:
        cache.delete_pattern("pr:list:*")
        cache.delete_pattern(f"pr:cands:{product_id}:*")
    except Exception:
        cache.clear()


# --------------------------- Public API ---------------------------
def enter_pending(
    product_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    محصول را به حالت Pending می‌برد:
    - قیمت در DB=Null
    - قیمت در WooCommerce=Null
    """
    with transaction.atomic():
        product = Product.objects.select_for_update().get(id=product_id)
        res = nullify_prices_realtime(product, actor_user_id=actor_user_id)
        _log(product.id, "pending_start", actor_user_id)

    _bust_product_caches(product.id)
    return res


def approve_candidate(
    candidate_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    تأیید یک کاندید:
    - سایر approved ها → pending
    - اعمال قیمت روی DB + Woo درجا
    """
    with transaction.atomic():
        cand = (
            PriceReviewCandidate.objects.select_related("product", "product__site")
            .select_for_update()
            .get(id=candidate_id)
        )
        product = cand.product
        final_price = int(cand.final_price or 0)
        if final_price <= 0:
            return {"ok": False, "reason": "final_price_invalid"}

        # سایر approvedها → pending
        PriceReviewCandidate.objects.filter(
            product_id=product.id, status="approved"
        ).exclude(id=cand.id).update(status="pending", decided_at=None)

        cand.status = "approved"
        cand.decided_at = timezone.now()
        cand.save(update_fields=["status", "decided_at"])

        # DB + WooCommerce
        res = apply_price_realtime(product, final_price, actor_user_id=actor_user_id)
        _log(
            product.id,
            "approved",
            actor_user_id,
            cand.source,
            cand.source_ref,
            final_price,
        )

    _bust_product_caches(product.id)
    if not res.get("ok"):
        return res
    res.update({"candidate_id": cand.id})
    return res


def clear_approval(
    product_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    لغو تأیید:
    - همه approved → pending
    - محصول دوباره pending می‌شود (Null قیمت)
    """
    with transaction.atomic():
        PriceReviewCandidate.objects.filter(
            product_id=product_id, status="approved"
        ).update(status="pending", decided_at=None)
        _log(product_id, "approval_cleared", actor_user_id)

    _bust_product_caches(product_id)
    return enter_pending(product_id, actor_user_id)


def set_candidate_invalid(
    candidate_id: int, invalid: bool, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    رد/بازگشت اعتبار (نمایشی)؛ روی قیمت محصول اثری ندارد.
    """
    with transaction.atomic():
        c = (
            PriceReviewCandidate.objects.select_for_update()
            .filter(id=candidate_id)
            .first()
        )
        if not c:
            return {"ok": False, "reason": "candidate_not_found"}
        c.is_invalid = bool(invalid)
        c.save(update_fields=["is_invalid"])
        _log(
            c.product_id,
            "mark_invalid" if invalid else "mark_valid",
            actor_user_id,
            source=c.source,
            source_ref=c.source_ref,
            final_price=int(c.final_price or 0),
        )

    _bust_product_caches(c.product_id)
    return {"ok": True, "candidate_id": c.id, "is_invalid": c.is_invalid}


def ingest_offer(
    *,
    product_id: int,
    source: str,
    source_ref: Optional[str],
    base_price: Optional[int],
    final_price: Optional[int],
    metadata: Optional[Dict[str, Any]] = None,
    auto_enter_pending: bool = True,
    actor_user_id: Optional[int] = None,
) -> Optional[int]:
    """
    ورودی واحد برای همه پیشنهادها (torob, selector, coworker, woo).
    - فقط اگر final_price > 0 → کاندید ساخته می‌شود.
    - TTL: همکار ۳۰ روز، بقیه ۱۴ روز.
    - اگر auto_enter_pending=True → همان لحظه محصول Pending می‌شود (DB+Woo Null).
    """
    if not final_price or int(final_price) <= 0:
        return None

    ttl_days = COWORKER_TTL_DAYS if source.lower() == "coworker" else PENDING_TTL_DAYS

    with transaction.atomic():
        product = Product.objects.select_for_update().get(id=product_id)
        cand = PriceReviewCandidate.objects.create(
            product=product,
            source=source,
            source_ref=source_ref,
            base_price=int(base_price or final_price),
            final_price=int(final_price),
            status="pending",
            expires_at=timezone.now() + timedelta(days=ttl_days),
            metadata=metadata or {},
        )
        _log(product.id, "detect", actor_user_id, source, source_ref, int(final_price))

    if auto_enter_pending:
        enter_pending(product_id=product_id, actor_user_id=actor_user_id)

    _bust_product_caches(product_id)
    return cand.id


def expire_candidates() -> int:
    """
    رد سیستمی کاندیدهایی که منقضی شده‌اند:
    - status=pending و expires_at < now  →  status=expired
    """
    now = timezone.now()
    updated = PriceReviewCandidate.objects.filter(
        status="pending", expires_at__lt=now
    ).update(status="expired", decided_at=now)
    return updated
