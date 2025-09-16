# -*- coding: utf-8 -*-
from __future__ import annotations
import logging
from typing import Any, Dict, Optional

from celery import shared_task
from django.db import transaction

from webscrape.models import PartnerInventoryItem
from webscrape.services.offer_ingest_service import ingest_offer

log = logging.getLogger(__name__)


def _ok(payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    base: Dict[str, Any] = {"ok": True}
    if payload:
        base.update(payload)
    return base


def _err(reason: str, **extra: Any) -> Dict[str, Any]:
    payload: Dict[str, Any] = {"ok": False, "reason": reason}
    if extra:
        payload.update(extra)
    return payload


def _handle_partner_item(partner_item) -> None:
    """
    هر PartnerInventoryItem که آپدیت شود → یک candidate (PriceReviewCandidate) ساخته می‌شود.
    """
    product = getattr(partner_item.reference, "main_product", None)
    if not product:
        log.warning(
            "PartnerInventoryItem has no bound product",
            extra={"partner_item_id": partner_item.id},
        )
        return

    final_price = int(partner_item.price or 0)
    base_price = int(partner_item.regular_price or final_price)

    metadata = {
        "shop": getattr(partner_item.list, "title", None),
        "provider": "coworker",
        "is_our_site": False,
        "list_title": getattr(partner_item.list, "title", None),
    }

    ingest_offer(
        product_id=product.id,
        source="coworker",
        source_ref=str(partner_item.id),
        base_price=base_price,
        final_price=final_price,
        metadata=metadata,
        auto_enter_pending=True,
        actor_user_id=None,
    )


@shared_task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_backoff_max=600,
    retry_jitter=True,
    max_retries=5,
    acks_late=True,
    reject_on_worker_lost=True,
    time_limit=120,
    soft_time_limit=90,
    rate_limit="20/m",
    default_retry_delay=15,
    queue="partner_inventory",
)
def detect_partner_update_task(self, partner_item_id: int) -> Dict[str, Any]:
    """
    این تسک بعد از هر تغییر PartnerInventoryItem اجرا می‌شود.
    """
    if not partner_item_id:
        return _err("bad_request", detail="partner_item_id is required")

    try:
        partner_item = (
            PartnerInventoryItem.objects
            .select_related("reference", "list")
            .filter(id=partner_item_id)
            .first()
        )
        if not partner_item:
            return _err("partner_item_not_found", partner_item_id=partner_item_id)

        with transaction.atomic():
            _handle_partner_item(partner_item)

        return _ok({"partner_item_id": partner_item_id})
    except Exception as e:
        log.exception(
            "detect_partner_update_task failed",
            extra={"partner_item_id": partner_item_id}
        )
        raise e
