# -*- coding: utf-8 -*-
# webscrape/tasks/mirror_tasks.py
from __future__ import annotations

import logging
from celery import shared_task

from webscrape.services.mirror_service import detect_partner_update
from webscrape.models import MirrorBinding, PartnerInventoryItem

log = logging.getLogger(__name__)

@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=5)
def detect_partner_update_task(self, partner_item_id: int, gate_on_pending: bool = True):
    """
    اجرای منطق mirror برای یک آیتم همکار (PartnerInventoryItem).
    معمولاً بعد از ذخیره‌ی آیتم همکار صدا زده می‌شود.
    """
    try:
        detect_partner_update(
            partner_item_id=partner_item_id,
            gate_on_pending=gate_on_pending,
        )
        return {"ok": True, "partner_item_id": partner_item_id}
    except Exception as e:
        log.exception("Mirror detect failed for PartnerInventoryItem id=%s", partner_item_id)
        raise e

@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=5)
def detect_changes_for_binding_task(self, binding_id: int, gate_on_pending: bool = True):
    """
    برای یک MirrorBinding، آخرین PartnerInventoryItem متناظر را پیدا می‌کند
    و detect_partner_update را روی آن اجرا می‌کند.
    """
    try:
        binding = (
            MirrorBinding.objects
            .select_related("reference", "source_list")
            .filter(id=binding_id, enabled=True)
            .first()
        )
        if not binding:
            log.info("detect_changes_for_binding_task: binding %s not found or disabled.", binding_id)
            return {"ok": False, "reason": "binding_not_found_or_disabled"}

        pitem_id = (
            PartnerInventoryItem.objects
            .filter(list_id=binding.source_list_id, reference_id=binding.reference_id)
            .order_by("-updated_at", "-id")
            .values_list("id", flat=True)
            .first()
        )
        if not pitem_id:
            log.info(
                "detect_changes_for_binding_task: no PartnerInventoryItem for binding %s (ref=%s, list=%s).",
                binding_id, binding.reference_id, binding.source_list_id
            )
            return {"ok": False, "reason": "partner_item_not_found"}

        detect_partner_update(
            partner_item_id=int(pitem_id),
            gate_on_pending=gate_on_pending,
        )
        return {"ok": True, "binding_id": binding_id, "partner_item_id": int(pitem_id)}

    except Exception as e:
        log.exception("detect_changes_for_binding_task failed for binding=%s", binding_id)
        raise e
