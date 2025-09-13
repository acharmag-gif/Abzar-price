# webscrape/tasks/price_review_tasks.py
# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from typing import List, Optional, Dict, Any

from celery import shared_task
from django.db import transaction
from django.utils import timezone
from django.contrib.auth import get_user_model

from webscrape.models import Product, PriceReviewLog, PriceReviewCandidate
from webscrape.services.update_product_service import update_and_sync_product_by_id

logger = logging.getLogger(__name__)
User = get_user_model()


@shared_task(name="webscrape.tasks.price_review_tasks.null_and_sync_products_bulk", ignore_result=True)
def null_and_sync_products_bulk(product_ids: List[int], actor_user_id: Optional[int] = None):
    """
    1) bulk update: اگر فیلدها nullable بودند NULL بزن، در غیر اینصورت مقدار ایمن (0 یا False) بزن
    2) لاگ زدن
    3) تبدیل کاندیدهای pending -> rejected برای این محصولات (تا پیشنهادی که رد شده، pending نماند)
    4) فراخوانی update_and_sync_product_by_id برای هر محصول
    """
    if not product_ids:
        return

    try:
        # --- آماده‌سازی مقادیر آپدیت متناسب با nullable بودن فیلدها ---
        update_kwargs: Dict[str, Any] = {}

        # price
        try:
            price_field = Product._meta.get_field("price")
            if getattr(price_field, "null", False):
                update_kwargs["price"] = None
            else:
                # اگر NOT NULL است، مقدار معقول (مثلاً 0) قرار می‌دهیم
                update_kwargs["price"] = 0
        except Exception:
            # اگر فیلد پیدا نشد یا خطا، مقدار پیش‌فرض 0
            update_kwargs["price"] = 0

        # regular_price
        try:
            rp_field = Product._meta.get_field("regular_price")
            if getattr(rp_field, "null", False):
                update_kwargs["regular_price"] = None
            else:
                update_kwargs["regular_price"] = 0
        except Exception:
            update_kwargs["regular_price"] = 0

        # sale_price
        try:
            sp_field = Product._meta.get_field("sale_price")
            if getattr(sp_field, "null", False):
                update_kwargs["sale_price"] = None
            else:
                update_kwargs["sale_price"] = 0
        except Exception:
            update_kwargs["sale_price"] = 0

        # discount_percent
        try:
            dp_field = Product._meta.get_field("discount_percent")
            if getattr(dp_field, "null", False):
                update_kwargs["discount_percent"] = None
            else:
                update_kwargs["discount_percent"] = 0
        except Exception:
            update_kwargs["discount_percent"] = 0

        # اگر فیلد دیگری نیاز هست اضافه کنید...

        # --- bulk update امن ---
        with transaction.atomic():
            Product.objects.filter(id__in=product_ids).update(**update_kwargs)

            # لاگ کلی برای هر محصول
            for pid in product_ids:
                try:
                    PriceReviewLog.objects.create(
                        product_id=pid,
                        action="auto_rejected_nullified",
                        actor_id=actor_user_id,
                        source="system",
                        source_ref=None,
                        final_price=None,
                    )
                except Exception:
                    logger.exception("Failed to create PriceReviewLog for product %s", pid)

            # تبدیل کاندیدهای pending -> rejected و ست کردن decided_by و decided_at
            try:
                now = timezone.now()
                # اگر actor_user_id موجود است از آن استفاده کن، در غیر اینصورت None (system)
                # استفاده از update برای set کردن decided_by_id ممکن است لازم باشد.
                # توجه: decided_by باید FK به User باشد؛ می‌توانیم decided_by_id را آپدیت کنیم.
                pending_qs = PriceReviewCandidate.objects.filter(product_id__in=product_ids, status="pending")
                # بروز رسانی دسته‌ای (توجه: update هر فیلد FK را از طریق decided_by_id انجام می‌دهد)
                update_data = {"status": "rejected", "decided_at": now}
                if actor_user_id:
                    update_data["decided_by_id"] = int(actor_user_id)
                pending_qs.update(**update_data)
            except Exception:
                logger.exception("Failed to mark pending candidates as rejected for products %s", product_ids)

        # --- حالا هر محصول را به‌صورت جداگانه سینک کن (تا آپدیت‌های پیچیده هم در update_and_sync اعمال شود) ---
        for pid in product_ids:
            try:
                # اگر update_and_sync قبول ندارد که مقدار None برای price ارسال شود،
                # update_and_sync_product_by_id در داخل خودش باید با توجه به نیاز رفتار کند.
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
    """
    تسک که برای سینک یک قیمت به ووکامرس استفاده می‌شود.
    final_price == None -> پاک کردن قیمت در ووکامرس (یا ارسال مقدار مناسب برای API)
    """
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
        try:
            PriceReviewLog.objects.create(
                product_id=product_id,
                action="sync_success",
                actor_id=actor_user_id,
                task_id=None,
                source="system",
                source_ref=None,
            )
        except Exception:
            logger.exception("Failed to create sync_success log for product %s", product_id)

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
