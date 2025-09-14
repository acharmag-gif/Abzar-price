# -*- coding: utf-8 -*-
from __future__ import annotations
from typing import Optional, Dict, Any
from decimal import Decimal
from django.db import transaction
from django.utils import timezone

from webscrape.models import Product, PriceReviewCandidate, PriceReviewLog
from webscrape.utils.woocommerce import update_woo_product

PENDING_TTL_DAYS = 14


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


def _woounset_prices_payload() -> Dict[str, Any]:
    return {"regular_price": "", "sale_price": "", "price": ""}


def _wooset_prices_payload(final_price: int) -> Dict[str, Any]:
    f = str(int(final_price))
    return {"regular_price": f, "sale_price": "", "price": f}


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


def enter_pending(
    product_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    with transaction.atomic():
        product = (
            Product.objects.select_related("site")
            .select_for_update()
            .get(id=product_id)
        )
        _nullify_prices_in_db(product.id)

        if not product.site or not product.site.is_active:
            _log(product.id, "pending_start", actor_user_id)
            return {"ok": False, "reason": "site_inactive", "product_id": product.id}

        woo_resp = update_woo_product(
            product.site, product.woo_id, data=_woounset_prices_payload()
        )
        _log(product.id, "pending_start", actor_user_id)

    return {"ok": True, "product_id": product_id, "woo": woo_resp}


def approve_candidate(
    candidate_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    with transaction.atomic():
        cand = (
            PriceReviewCandidate.objects.select_related("product", "product__site")
            .select_for_update()
            .get(id=candidate_id)
        )
        product = cand.product

        # فقط یکی approved می‌ماند
        (
            PriceReviewCandidate.objects.filter(
                product_id=product.id, status="approved"
            )
            .exclude(id=cand.id)
            .update(status="pending", decided_at=None, decided_by=None)
        )

        cand.status = "approved"
        cand.decided_at = timezone.now()
        if actor_user_id:
            cand.decided_by_id = actor_user_id
        cand.save(update_fields=["status", "decided_at", "decided_by"])

        final_price = int(cand.final_price or 0)
        if final_price <= 0:
            return {"ok": False, "reason": "final_price_invalid"}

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

        return {
            "ok": True,
            "product_id": product.id,
            "candidate_id": cand.id,
            "woo": woo_resp,
        }


def clear_approval(
    product_id: int, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    with transaction.atomic():
        (
            PriceReviewCandidate.objects.filter(
                product_id=product_id, status="approved"
            ).update(status="pending", decided_at=None, decided_by=None)
        )
        _log(product_id, "approval_cleared", actor_user_id)

    return enter_pending(product_id, actor_user_id)
