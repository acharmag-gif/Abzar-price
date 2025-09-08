# -*- coding: utf-8 -*-
from __future__ import annotations

from celery import shared_task
from decimal import Decimal
from typing import Optional

from webscrape.models import Product, PriceReviewLog
from webscrape.services.update_product_service import (
    update_and_sync_product_by_id,
)

@shared_task(bind=True)
def apply_and_sync_price(
    self,
    product_id: int,
    final_price: int,
    user_id: Optional[int],
    log_id: Optional[int],
):
    """
    تسک تایید و انتشار قیمت:
    - دیگر محصول را مستقیم save نمی‌کند.
    - داده‌ها را به سرویس by_id می‌دهد تا هم ذخیره و هم سینک ووکامرس انجام شود.
    """
    # فقط برای اطمینان از وجود رکورد
    try:
        Product.objects.only("id").get(id=product_id)
    except Product.DoesNotExist:
        if log_id:
            PriceReviewLog.objects.create(
                product_id=product_id,
                action="sync_failed",
                actor_id=user_id,
                task_id=self.request.id,
            )
        return False

    # داده‌هایی که باید اعمال شود (تغییر قیمت، خنثی کردن sale/discount)
    data = {
        "use_company_price": False,
        "regular_price": final_price,
        "sale_price": None,
        "discount_percent": Decimal("0"),
        # اگر سیاست‌تان نیاز داشت:
        # "stock_status": "instock",
        # "stock_quantity": 1,
    }

    ok = False
    try:
        res = update_and_sync_product_by_id(product_id, data, user=user_id)
        ok = bool(res and res.get("success"))
        PriceReviewLog.objects.create(
            product_id=product_id,
            action="sync_success" if ok else "sync_failed",
            actor_id=user_id,
            task_id=self.request.id,
        )
        return ok
    except Exception:
        PriceReviewLog.objects.create(
            product_id=product_id,
            action="sync_failed",
            actor_id=user_id,
            task_id=self.request.id,
        )
        raise
