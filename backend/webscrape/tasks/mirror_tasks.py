# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from typing import Any, Dict, Optional

from celery import shared_task
from django.utils import timezone
from django.db import transaction

from webscrape.services.mirror_service import (
    detect_partner_update,
    expire_stale_pendings,
)
from webscrape.models import MirrorBinding, PartnerInventoryItem

log = logging.getLogger(__name__)


def _ok(payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    base = {"ok": True}
    if payload:
        base.update(payload)
    return base


def _err(reason: str, **extra) -> Dict[str, Any]:
    payload = {"ok": False, "reason": reason}
    if extra:
        payload.update(extra)
    return payload


@shared_task(
    bind=True,
    autoretry_for=(Exception,),      # هر خطای غیرمنتظره‌ای باعث retry شود
    retry_backoff=True,              # backoff نمایی
    retry_backoff_max=600,           # حداکثر تا 10 دقیقه
    retry_jitter=True,               # کمی randomness
    max_retries=5,
    acks_late=True,                  # اگر worker قبل از ack بمیرد، دوباره صف شود
    reject_on_worker_lost=True,      # در صورت crash فرآیند
    time_limit=120,                  # hard time limit
    soft_time_limit=90,              # soft time limit برای cleanup
    rate_limit="20/m",               # محافظت از سرویس
    default_retry_delay=15,          # تاخیر اولیه
    queue="mirror",                  # می‌توانی در celery routing برای mirror صف جدا بگذاری
)
def detect_partner_update_task(self, partner_item_id: int, gate_on_pending: bool = True) -> Dict[str, Any]:
    """
    اجرای منطق mirror برای یک PartnerInventoryItem.
    معمولاً بعد از ذخیره‌ی آیتم همکار صدا زده می‌شود.
    """
    if not partner_item_id:
        return _err("bad_request", detail="partner_item_id is required")

    try:
        # وجود آیتم را حداقل یکبار چک کنیم تا لاگ بهتری داشته باشیم
        exists = PartnerInventoryItem.objects.filter(id=partner_item_id).exists()
        if not exists:
            return _err("partner_item_not_found", partner_item_id=partner_item_id)

        # اگر منطق داخلی تراکنشی نیست، اینجا حداقلی از atomic اضافه کنیم
        with transaction.atomic():
            detect_partner_update(
                partner_item_id=partner_item_id,
                gate_on_pending=gate_on_pending,
            )
        return _ok({"partner_item_id": partner_item_id, "gate_on_pending": gate_on_pending})

    except Exception as e:
        log.exception(
            "detect_partner_update_task failed",
            extra={"partner_item_id": partner_item_id, "gate_on_pending": gate_on_pending},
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
def detect_changes_for_binding_task(self, binding_id: int, gate_on_pending: bool = True) -> Dict[str, Any]:
    """
    بر اساس MirrorBinding آخرین PartnerInventoryItem متناظر را پیدا کرده
    و detect_partner_update را اجرا می‌کند.
    """
    if not binding_id:
        return _err("bad_request", detail="binding_id is required")

    try:
        binding = (
            MirrorBinding.objects
            .select_related("reference", "source_list")
            .filter(id=binding_id, enabled=True)
            .first()
        )
        if not binding:
            return _err("binding_not_found_or_disabled", binding_id=binding_id)

        pitem_id = (
            PartnerInventoryItem.objects
            .filter(list_id=binding.source_list_id, reference_id=binding.reference_id)
            .order_by("-updated_at", "-id")
            .values_list("id", flat=True)
            .first()
        )
        if not pitem_id:
            return _err(
                "partner_item_not_found",
                binding_id=binding_id,
                reference_id=binding.reference_id,
                source_list_id=binding.source_list_id,
            )

        with transaction.atomic():
            detect_partner_update(
                partner_item_id=int(pitem_id),
                gate_on_pending=gate_on_pending,
            )

        return _ok({
            "binding_id": binding_id,
            "partner_item_id": int(pitem_id),
            "gate_on_pending": gate_on_pending,
        })

    except Exception as e:
        log.exception(
            "detect_changes_for_binding_task failed",
            extra={"binding_id": binding_id, "gate_on_pending": gate_on_pending},
        )
        raise e


@shared_task(
    bind=True,
    # کار شبانه است؛ نیازی به retry aggressive نیست ولی اگر Exception خورد، یکبار backoff کن
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_backoff_max=300,
    retry_jitter=True,
    max_retries=3,
    acks_late=True,
    reject_on_worker_lost=True,
    time_limit=300,
    soft_time_limit=240,
    rate_limit="5/m",
    default_retry_delay=60,
    queue="mirror",
)
def expire_old_pendings_task(self) -> Dict[str, Any]:
    """
    Pendingهای قدیمی را (طبق منطق expire_stale_pendings) منقضی می‌کند.
    انتظار می‌رود expire_stale_pendings(now) خودش تعیین کند کدام‌ها قدیمی‌اند.
    """
    now = timezone.now()
    try:
        with transaction.atomic():
            # توصیه: expire_stale_pendings برگرداندن تعداد آیتم‌های پردازش‌شده را پشتیبانی کند
            affected = expire_stale_pendings(now)
        return _ok({"at": now.isoformat(), "affected": affected})
    except Exception as e:
        log.exception("expire_old_pendings_task failed", extra={"at": now.isoformat()})
        raise e
