# price_review_service.py
# -*- coding: utf-8 -*-
from __future__ import annotations
from typing import Optional, Dict, Any
from decimal import Decimal
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from django.core.cache import caches

from webscrape.models import Product, PriceReviewCandidate, PriceReviewLog
from webscrape.utils.woocommerce import update_woo_product

cache = caches["default"]

PENDING_TTL_DAYS = 14
LIST_CACHE_TTL = 60  # ثانیه


# --------------------------- Logging helpers ---------------------------
def _log(
    product_id: int,
    action: str,
    actor_id: Optional[int] = None,
    source: str = "system",
    source_ref: Optional[str] = None,
    final_price: Optional[int] = None,
) -> None:
    PriceReviewLog.objects.create(
        product_id=product_id,
        action=action,
        actor_id=actor_id,
        source=source,
        source_ref=source_ref,
        final_price=final_price,
    )


# --------------------------- Woo payloads ---------------------------
def _woounset_prices_payload() -> Dict[str, Any]:
    return {"regular_price": "", "sale_price": "", "price": ""}


def _wooset_prices_payload(final_price: int) -> Dict[str, Any]:
    f = str(int(final_price))
    return {"regular_price": f, "sale_price": "", "price": f}


# --------------------------- Cache helpers ---------------------------
def _bust_product_caches(product_id: int):
    try:
        # اگر از django-redis استفاده بشه
        cache.delete_pattern("pr:list:*")
        cache.delete_pattern(f"pr:cands:{product_id}:*")
    except Exception:
        cache.clear()  # در بدترین حالت کل کش پاک میشه


# --------------------------- DB updates ---------------------------
def _nullify_prices_in_db(product_id: int):
    Product.objects.filter(id=product_id).update(
        price=None,
        regular_price=None,
        sale_price=None,
        discount_percent=None,
        updated_at=timezone.now(),
    )


def _apply_prices_in_db(product_id: int, final_price: int):
    Product.objects.filter(id=product_id).update(
        price=Decimal(str(final_price)),
        regular_price=Decimal(str(final_price)),
        sale_price=None,
        discount_percent=None,
        updated_at=timezone.now(),
    )


# --------------------------- Public API ---------------------------
def enter_pending(
    product_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    محصول را pending می‌کند: قیمت DB و Woo خالی می‌شوند.
    """
    with transaction.atomic():
        product = (
            Product.objects.select_related("site")
            .select_for_update()
            .get(id=product_id)
        )
        _nullify_prices_in_db(product.id)

        if not product.site or not product.site.is_active:
            _log(product.id, "pending_start", actor_user_id)
            _bust_product_caches(product.id)
            return {"ok": False, "reason": "site_inactive", "product_id": product.id}

        woo_resp = update_woo_product(
            product.site, product.woo_id, data=_woounset_prices_payload()
        )
        _log(product.id, "pending_start", actor_user_id)

    _bust_product_caches(product.id)
    return {"ok": True, "product_id": product_id, "woo": woo_resp}


def approve_candidate(
    candidate_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    یک کاندید را approve می‌کند. سایر approved ها pending می‌شوند.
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

        # فقط یکی approved
        (
            PriceReviewCandidate.objects.filter(
                product_id=product.id, status="approved"
            )
            .exclude(id=cand.id)
            .update(status="pending", decided_at=None)
        )

        cand.status = "approved"
        cand.decided_at = timezone.now()
        if actor_user_id:
            cand.created_at = actor_user_id
        cand.save(update_fields=["status"])

        _apply_prices_in_db(product.id, final_price)

        if not product.site or not product.site.is_active:
            _log(
                product.id,
                "approved",
                actor_user_id,
                source=cand.source,
                source_ref=cand.source_ref,
                final_price=final_price,
            )
            _bust_product_caches(product.id)
            return {"ok": False, "reason": "site_inactive", "product_id": product.id}

        woo_resp = update_woo_product(
            product.site, product.woo_id, data=_wooset_prices_payload(final_price)
        )
        _log(
            product.id,
            "approved",
            actor_user_id,
            source=cand.source,
            source_ref=cand.source_ref,
            final_price=final_price,
        )

    _bust_product_caches(product.id)
    return {
        "ok": True,
        "product_id": product.id,
        "candidate_id": cand.id,
        "woo": woo_resp,
    }


def clear_approval(
    product_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    لغو تأیید: فقط approvedها به pending برمی‌گردند؛ invalid/rejected دست نمی‌خورند.
    سپس محصول pending می‌شود.
    """
    with transaction.atomic():
        PriceReviewCandidate.objects.filter(
            product_id=product_id, status="approved"
        ).update(status="pending")
        _log(product_id, "approval_cleared", actor_user_id)

    _bust_product_caches(product_id)
    return enter_pending(product_id, actor_user_id)


def set_candidate_invalid(
    candidate_id: int, invalid: bool, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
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
            ("mark_invalid" if invalid else "mark_valid"),
            actor_user_id,
            source=c.source,
            source_ref=c.source_ref,
            final_price=int(c.final_price or 0),
        )
    _bust_product_caches(c.product_id)
    return {"ok": True, "candidate_id": c.id, "is_invalid": c.is_invalid}


def create_candidate_if_valid(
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
    فقط اگر final_price>0 باشد Candidate می‌سازد.
    در صورت موفقیت، expires_at ست می‌شود و (در صورت تنظیم) محصول pending می‌شود.
    """
    if not final_price or int(final_price) <= 0:
        return None

    ttl_days = 30 if source.lower() == "coworker" else PENDING_TTL_DAYS  # جدید: برای coworker طولانی‌تر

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

        _log(
            product.id,
            "detect",
            actor_user_id,
            source=source,
            source_ref=source_ref,
            final_price=int(final_price),
        )

    if auto_enter_pending:
        enter_pending(product_id=product_id, actor_user_id=actor_user_id)

    # پاکسازی کش برای نمایش سریع پیشنهاد جدید
    _bust_product_caches(product_id)

    return cand.id