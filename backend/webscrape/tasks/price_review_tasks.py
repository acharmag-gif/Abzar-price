# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from typing import List, Optional, Dict, Any

from celery import shared_task
from django.db import transaction
from django.utils import timezone
from django.contrib.auth import get_user_model
from django.core.cache import caches

from webscrape.models import Product, PriceReviewLog, PriceReviewCandidate
from webscrape.services.update_product_service import update_and_sync_product_by_id

logger = logging.getLogger(__name__)
User = get_user_model()
cache = caches["default"]

def _bust_product_cache(product_id: int):
    # حذف کش‌های مرتبط با این محصول
    try:
        # pattern delete اگر Redis backend پشتیبانی کنه:
        cache.delete(f"pr:cands:{product_id}:balanced:both:-:-")
        # از آنجاکه کلیدهای ما پارامتریک هستند، اینجا یک invalidate ساده انجام می‌دیم
    except Exception:
        pass

@shared_task(name="webscrape.tasks.price_review_tasks.null_and_sync_products_bulk", ignore_result=True)
def null_and_sync_products_bulk(product_ids: List[int], actor_user_id: Optional[int] = None):
    if not product_ids:
        return

    try:
        update_kwargs: Dict[str, Any] = {}
        # ایمن نسبت به nullable
        try:
            price_field = Product._meta.get_field("price")
            update_kwargs["price"] = None if getattr(price_field, "null", False) else ""
        except Exception:
            update_kwargs["price"] = 0
        try:
            rp_field = Product._meta.get_field("regular_price")
            update_kwargs["regular_price"] = None if getattr(rp_field, "null", False) else ""
        except Exception:
            update_kwargs["regular_price"] = ""
        try:
            sp_field = Product._meta.get_field("sale_price")
            update_kwargs["sale_price"] = None if getattr(sp_field, "null", False) else ""
        except Exception:
            update_kwargs["sale_price"] = ""
        try:
            dp_field = Product._meta.get_field("discount_percent")
            update_kwargs["discount_percent"] = None if getattr(dp_field, "null", False) else ""
        except Exception:
            update_kwargs["discount_percent"] = ""

        with transaction.atomic():
            Product.objects.filter(id__in=product_ids).update(**update_kwargs)
            now = timezone.now()

            # لاگ کلی
            bulk_logs = [
                PriceReviewLog(
                    product_id=pid,
                    action="auto_rejected_nullified",
                    actor_id=actor_user_id,
                    source="system",
                    source_ref=None,
                    final_price=None,
                    created_at=now,
                )
                for pid in product_ids
            ]
            PriceReviewLog.objects.bulk_create(bulk_logs, ignore_conflicts=True)

            # pending → rejected
            pending_qs = PriceReviewCandidate.objects.filter(product_id__in=product_ids, status="pending")
            update_data = {"status": "rejected", "decided_at": now}
            if actor_user_id:
                update_data["decided_by_id"] = int(actor_user_id)
            pending_qs.update(**update_data)

        # bust cache
        for pid in product_ids:
            _bust_product_cache(pid)

        # سینک تکی
        for pid in product_ids:
            try:
                update_and_sync_product_by_id(
                    pid,
                    {
                        "price": update_kwargs.get("price"),
                        "regular_price": update_kwargs.get("regular_price"),
                        "sale_price": update_kwargs.get("sale_price"),
                        "discount_percent": update_kwargs.get("discount_percent"),
                    },
                    user=actor_user_id,
                )
            except Exception:
                logger.exception("Failed to update_and_sync_product_by_id for product %s", pid)

    except Exception:
        logger.exception("null_and_sync_products_bulk failed")


@shared_task(name="webscrape.tasks.price_review_tasks.apply_and_sync_price", ignore_result=True)
def apply_and_sync_price(product_id: int, final_price: Optional[int], actor_user_id: Optional[int] = None, log_id: Optional[int] = None):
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
            task_id=None,
            source="system",
            source_ref=None,
        )
        _bust_product_cache(product_id)
    except Exception:
        logger.exception("apply_and_sync_price failed for product %s", product_id)
        try:
            PriceReviewLog.objects.create(
                product_id=product_id,
                action="sync_failed",
                actor_id=actor_user_id,
                source="system",
                source_ref=None,
            )
        except Exception:
            logger.exception("Failed to create sync_failed log for product %s", product_id)
