# -*- coding: utf-8 -*-
from __future__ import annotations
import logging
from typing import Any, Dict, Optional
from datetime import timedelta

from celery import shared_task
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from webscrape.models import (
    MirrorBinding,
    PartnerInventoryItem,
    MirrorPendingChange,
    MirrorChangeLog,
    Product,
    PriceReviewCandidate,
    PriceReviewLog,
)
from webscrape.services.price_review_service import enter_pending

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


def _handle_partner_item(
    partner_item: PartnerInventoryItem, gate_on_pending: bool = True
) -> None:
    product: Product | None = getattr(partner_item.reference, "bound_product", None)
    if not product:
        log.warning("No bound product for partner_item=%s", partner_item.id)
        return

    candidate, created = PriceReviewCandidate.objects.get_or_create(
        product=product,
        source="coworker",
        source_ref=str(partner_item.id),
        defaults={
            "base_price": partner_item.regular_price or partner_item.price or 0,
            "final_price": partner_item.price or 0,
            "status": "pending",
        },
    )
    if not created:
        candidate.base_price = partner_item.regular_price or partner_item.price or 0
        candidate.final_price = partner_item.price or 0
        candidate.status = "pending"
        candidate.decided_at = None
        candidate.decided_by = None
        candidate.save(
            update_fields=[
                "base_price",
                "final_price",
                "status",
                "decided_at",
                "decided_by",
            ]
        )

    PriceReviewLog.objects.create(
        product=product,
        action="detect",
        source="coworker",
        source_ref=str(partner_item.id),
        final_price=partner_item.price or 0,
    )

    if gate_on_pending:
        try:
            enter_pending(product.id, actor_user_id=None)
        except Exception:
            log.exception("enter_pending failed for product=%s", product.id)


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
    queue="mirror",
)
def detect_partner_update_task(
    self, partner_item_id: int, gate_on_pending: bool = True
) -> Dict[str, Any]:
    if not partner_item_id:
        return _err("bad_request", detail="partner_item_id is required")
    try:
        partner_item = (
            PartnerInventoryItem.objects.select_related("reference", "list__site")
            .filter(id=partner_item_id)
            .first()
        )
        if not partner_item:
            return _err("partner_item_not_found", partner_item_id=partner_item_id)

        with transaction.atomic():
            _handle_partner_item(partner_item, gate_on_pending=gate_on_pending)
        return _ok(
            {"partner_item_id": partner_item_id, "gate_on_pending": gate_on_pending}
        )
    except Exception as e:
        log.exception(
            "detect_partner_update_task failed",
            extra={
                "partner_item_id": partner_item_id,
                "gate_on_pending": gate_on_pending,
            },
        )
        raise e


@shared_task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_backoff_max=600,
    retry_jitter=True,
    max_retries=5,
    acks_late=True,
    reject_on_worker_lost=True,
    time_limit=180,
    soft_time_limit=120,
    rate_limit="10/m",
    default_retry_delay=20,
    queue="mirror",
)
def detect_changes_for_binding_task(
    self, binding_id: int, gate_on_pending: bool = True
) -> Dict[str, Any]:
    if not binding_id:
        return _err("bad_request", detail="binding_id is required")
    try:
        binding = (
            MirrorBinding.objects.select_related("reference", "source_list")
            .filter(id=binding_id, enabled=True)
            .first()
        )
        if not binding:
            return _err("binding_not_found_or_disabled", binding_id=binding_id)

        pitem = (
            PartnerInventoryItem.objects.filter(
                list_id=binding.source_list_id, reference_id=binding.reference_id
            )
            .order_by("-updated_at", "-id")
            .select_related("reference", "list__site")
            .first()
        )
        if not pitem:
            return _err(
                "partner_item_not_found",
                binding_id=binding_id,
                reference_id=binding.reference_id,
                source_list_id=binding.source_list_id,
            )

        with transaction.atomic():
            _handle_partner_item(pitem, gate_on_pending=gate_on_pending)
        return _ok(
            {
                "binding_id": binding_id,
                "partner_item_id": pitem.id,
                "gate_on_pending": gate_on_pending,
            }
        )
    except Exception as e:
        log.exception(
            "detect_changes_for_binding_task failed",
            extra={"binding_id": binding_id, "gate_on_pending": gate_on_pending},
        )
        raise e
