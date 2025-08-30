# -*- coding: utf-8 -*-
from __future__ import annotations
from celery import shared_task
import logging

from webscrape.services.mirror_service import detect_partner_update

log = logging.getLogger(__name__)

@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=5)
def detect_partner_update_task(self, partner_item_id: int, gate_on_pending: bool = True):
    """
    Celery task → اجرای منطق mirror برای آیتم همکار ذخیره‌شده
    """
    try:
        detect_partner_update(partner_item_id=partner_item_id, gate_on_pending=gate_on_pending)
    except Exception as e:
        log.exception("Mirror detect failed for PartnerInventoryItem id=%s", partner_item_id)
        raise e
