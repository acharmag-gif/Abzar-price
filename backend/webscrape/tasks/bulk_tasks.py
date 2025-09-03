# -*- coding: utf-8 -*-
from __future__ import annotations
from celery import shared_task
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from django.db import transaction

from webscrape.models import Product
from webscrape.services.update_product_service import (
    update_and_sync_product_by_id,
)

def _q0(v):
    if v is None or v == "": return None
    try:
        d = Decimal(str(v))
    except (InvalidOperation, ValueError):
        return None
    return d.quantize(Decimal("1"), rounding=ROUND_HALF_UP)

@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3, queue="celery")
def bulk_update_products(self, product_ids, operation, extra_data=None):
    """
    عملیات‌های دسته‌ای روی محصولات، همراه با همگام‌سازی ووکامرس بر اساس سرویس آماده‌ی پروژه.
    ورودی‌ها:
      - product_ids: list[int]
      - operation: one of
         "zero_company_price", "zero_discount", "read_from_company",
         "make_instock", "make_outofstock", "sync_woo",
         "increase_percent", "decrease_percent"
      - extra_data: dict (برای درصد افزایش/کاهش یا مقادیر اضافه)
    خروجی: dict با شمارش موفق/ناموفق و لیست خطاها
    """
    extra_data = extra_data or {}
    ok_count = 0
    errors = []
    results = []

    for pid in product_ids:
        try:
            p = Product.objects.select_related("site").get(id=pid)
        except Product.DoesNotExist:
            errors.append({"product_id": pid, "error": "محصول یافت نشد"})
            continue

        payload = {}

        try:
            if operation == "zero_company_price":
                # خاموش کردن استفاده از قیمت شرکت و صفر کردن قیمت‌ها
                payload.update({
                    "use_company_price": False,
                    "regular_price": 0,
                    "sale_price": None,
                    "discount_percent": 0,
                })

            elif operation == "zero_discount":
                # حذف تخفیف؛ sale_price می‌شود None و درصد تخفیف 0
                payload.update({
                    "discount_percent": 0,
                    "sale_price": None,
                })

            elif operation == "read_from_company":
                # از آخرین CompanyPrice بخوان و use_company_price=True
                payload.update({
                    "use_company_price": True,
                    # regular_price توسط سرویس از company price ست می‌شود
                })

            elif operation == "make_instock":
                qty = extra_data.get("stock_quantity")
                try:
                    qty = int(qty) if qty is not None else (p.stock_quantity or 1)
                    if qty <= 0: qty = 1
                except Exception:
                    qty = p.stock_quantity or 1
                payload.update({
                    "stock_status": "instock",
                    "stock_quantity": qty,
                })

            elif operation == "make_outofstock":
                payload.update({
                    "stock_status": "outofstock",
                    "stock_quantity": 0,
                })

            elif operation == "sync_woo":
                # بدون تغییر قیمتی؛ فقط سینک با همان مقادیر فعلی
                payload.update({})

            elif operation in ("increase_percent", "decrease_percent"):
                # تغییر درصد تخفیف نسبت به مقدار فعلی
                delta = _q0(extra_data.get("percent"))
                if delta is None:
                    raise ValueError("percent در extra_data الزامی است")
                # discount جدید = فعلی ± delta، سپس سرویس خودش sale را محاسبه می‌کند
                current = p.discount_percent or Decimal("0")
                new_dp = current + (delta if operation == "increase_percent" else -delta)
                # بقیه‌ی منطق clamp داخل سرویس هست
                payload.update({
                    "discount_percent": new_dp,
                })

            else:
                raise ValueError("عملیات نامعتبر")

            # اجرای اتمیک به ازای هر محصول
            with transaction.atomic():
                res = update_and_sync_product_by_id(product_id=p.id, data=payload, user=None)
                if not res.get("success"):
                    errors.append({"product_id": pid, "error": res.get("error") or res})
                else:
                    ok_count += 1
                    results.append({"product_id": pid, "ok": True})

        except Exception as e:
            errors.append({"product_id": pid, "error": str(e)})

    return {
        "requested": len(product_ids),
        "success": ok_count,
        "failed": len(errors),
        "errors": errors,
        "results": results,
        "operation": operation,
    }
