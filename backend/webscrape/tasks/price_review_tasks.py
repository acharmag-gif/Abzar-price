# tasks.py
# -*- coding: utf-8 -*-
from __future__ import annotations
from typing import List, Optional, Dict, Any
from datetime import timedelta

from celery import shared_task
from django.utils import timezone
from django.db import transaction
from django.core.cache import caches

from webscrape.models import Product, PriceReviewLog, PriceReviewCandidate
from webscrape.services.update_product_service import update_and_sync_product_by_id

cache = caches["default"]
RETENTION_DAYS = 60  # حذف کاندیدهای ردشده بعد از 60 روز
EXPIRE_DAYS = 14  # انقضا


def _bust_product_cache(product_id: int):
    try:
        cache.delete_pattern("pr:list:*")
        cache.delete_pattern(f"pr:cands:{product_id}:*")
    except Exception:
        pass


@shared_task(name="price_review.expire_candidates_daily", ignore_result=True)
def expire_candidates_daily() -> None:
    """
    هر روز: pending که expires_at < now ⇒ rejected
    """
    now = timezone.now()
    qs = PriceReviewCandidate.objects.filter(status="pending", expires_at__lt=now)
    ids = list(qs.values_list("product_id", flat=True))
    with transaction.atomic():
        qs.update(status="rejected",)
        logs = [
            PriceReviewLog(product_id=pid, action="auto_rejected", source="system")
            for pid in ids
        ]
        PriceReviewLog.objects.bulk_create(logs, ignore_conflicts=True)
    for pid in set(ids):
        _bust_product_cache(pid)


@shared_task(name="price_review.cleanup_rejected_candidates", ignore_result=True)
def cleanup_rejected_candidates() -> None:
    """
    هر روز: rejected قدیمی‌تر از 60 روز حذف می‌شوند.
    """
    cutoff = timezone.now() - timedelta(days=RETENTION_DAYS)
    old_qs = PriceReviewCandidate.objects.filter(
        status="rejected", decided_at__lt=cutoff
    )
    ids = list(old_qs.values_list("product_id", flat=True))
    old_qs.delete()
    for pid in set(ids):
        _bust_product_cache(pid)


# ——— نسخه خودت را اگر داری نگه دار؛ این‌ها را برای سازگاری می‌گذارم:
@shared_task(name="price_review.null_and_sync_products_bulk", ignore_result=True)
def null_and_sync_products_bulk(
    product_ids: List[int], actor_user_id: Optional[int] = None
):
    if not product_ids:
        return
    now = timezone.now()
    with transaction.atomic():
        Product.objects.filter(id__in=product_ids).update(
            price=None,
            regular_price=None,
            sale_price=None,
            discount_percent=None,
            updated_at=now,
        )
        PriceReviewCandidate.objects.filter(
            product_id__in=product_ids, status="pending"
        ).update(status="rejected", decided_at=now)
        PriceReviewLog.objects.bulk_create(
            [
                PriceReviewLog(
                    product_id=i, action="auto_rejected_nullified", source="system"
                )
                for i in product_ids
            ],
            ignore_conflicts=True,
        )
    for pid in product_ids:
        try:
            update_and_sync_product_by_id(
                pid,
                {
                    "price": "",
                    "regular_price": "",
                    "sale_price": "",
                    "discount_percent": "",
                },
                user=actor_user_id,
            )
        except Exception:
            PriceReviewLog.objects.create(
                product_id=pid, action="sync_failed", source="system"
            )
        _bust_product_cache(pid)


@shared_task(name="price_review.apply_and_sync_price", ignore_result=True)
def apply_and_sync_price(
    product_id: int,
    final_price: Optional[int],
    actor_user_id: Optional[int] = None,
    log_id: Optional[int] = None,
):
    try:
        update_and_sync_product_by_id(
            product_id,
            {
                "price": final_price,
                "regular_price": final_price,
                "sale_price": None,
                "discount_percent": None,
            },
            user=actor_user_id,
        )
        PriceReviewLog.objects.create(
            product_id=product_id,
            action="sync_success",
            actor_id=actor_user_id,
            source="system",
        )
        _bust_product_cache(product_id)
    except Exception:
        PriceReviewLog.objects.create(
            product_id=product_id,
            action="sync_failed",
            actor_id=actor_user_id,
            source="system",
        )