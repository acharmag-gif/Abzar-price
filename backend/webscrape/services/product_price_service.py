# -*- coding: utf-8 -*-
from __future__ import annotations
import logging
from typing import Optional, Dict, Any, List

from django.db import transaction
from django.utils import timezone

from webscrape.models import Product, CompanyPrice
from .woo_service import update_woo_product, sync_product_to_woo

logger = logging.getLogger(__name__)


# ----------------------------- Helpers ----------------------------- #
def normalize_prices(product: Product, data: dict) -> Product:
    """
    ست‌کردن مستقیم price/regular/sale/discount بر اساس داده ورودی
    (بدون محاسبات مشتق)
    """
    if "regular_price" in data:
        product.regular_price = data.get("regular_price")
    if "sale_price" in data:
        product.sale_price = data.get("sale_price")
    if "discount_percent" in data:
        product.discount_percent = data.get("discount_percent")

    if "price" in data:
        product.price = data.get("price")
    else:
        product.price = product.sale_price or product.regular_price

    product.updated_at = timezone.now()
    return product


def _apply_company_price(product: Product) -> Product:
    """
    اگر use_company_price فعال باشد → آخرین CompanyPrice اعمال شود
    """
    latest_cp = CompanyPrice.objects.filter(product=product).order_by("-created_at").first()
    if latest_cp:
        product.price = latest_cp.price
        product.regular_price = latest_cp.price
        product.sale_price = latest_cp.price
        product.discount_percent = 0
    return product


def _build_woo_payload(product: Product) -> dict:
    """
    ساخت payload برای ووکامرس
    """
    return {
        "name": product.name,
        "regular_price": str(product.regular_price or ""),
        "sale_price": str(product.sale_price or ""),
        "stock_status": product.stock_status,
        "stock_quantity": product.stock_quantity,
        "status": product.status,
        "meta_data": [
            {"key": "_discount_percent", "value": str(product.discount_percent or 0)},
            {"key": "_use_company_price", "value": str(product.use_company_price)},
        ],
    }


# ----------------------------- Single Update ----------------------------- #
def update_and_sync_product_by_id(
    *,
    product_id: int,
    data: Optional[Dict[str, Any]] = None,
    actor_user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    آپدیت محصول در دیتابیس و همگام‌سازی با ووکامرس (تکی)
    """
    product = Product.objects.filter(id=product_id).select_related("site").first()
    if not product:
        return {"ok": False, "error": "Product not found"}

    if not product.site or not product.woo_id:
        return {"ok": False, "error": "Site or Woo ID missing"}

    with transaction.atomic():
        if data:
            if "name" in data:
                product.name = data["name"]

            if any(k in data for k in ("regular_price", "sale_price", "discount_percent", "price")):
                product = normalize_prices(product, data)

            if "stock_status" in data:
                product.stock_status = data["stock_status"]

            if "stock_quantity" in data:
                try:
                    product.stock_quantity = int(data["stock_quantity"])
                except Exception:
                    product.stock_quantity = 0

            if "status" in data:
                product.status = data["status"]

            if "use_company_price" in data:
                product.use_company_price = bool(data["use_company_price"])
                if product.use_company_price:
                    product = _apply_company_price(product)

        product.updated_at = timezone.now()
        product.save()

        # --- Woo payload ---
        woo_payload = _build_woo_payload(product)
        woo_res = update_woo_product(product.site, product.woo_id, woo_payload)

    return {
        "ok": bool(woo_res.get("ok")),
        "product_id": product.id,
        "updated_fields": woo_payload,
        "woo_response": woo_res,
    }


# ----------------------------- Bulk Update ----------------------------- #
def bulk_update_and_sync_products(
    *,
    product_ids: List[int],
    data: Dict[str, Any],
    actor_user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    آپدیت گروهی محصولات و همگام‌سازی با ووکامرس.
    """
    results: List[Dict[str, Any]] = []
    success_count, fail_count = 0, 0

    for pid in product_ids:
        try:
            res = update_and_sync_product_by_id(
                product_id=pid,
                data=data,
                actor_user_id=actor_user_id,
            )
            results.append(res)
            if res.get("ok"):
                success_count += 1
            else:
                fail_count += 1
        except Exception as e:
            logger.exception("bulk_update failed for %s", pid)
            results.append({"ok": False, "product_id": pid, "error": str(e)})
            fail_count += 1

    return {
        "ok": fail_count == 0,
        "success_count": success_count,
        "fail_count": fail_count,
        "results": results,
    }


# --- Backward compatibility alias ---
update_and_sync_product = update_and_sync_product_by_id


def nullify_prices_realtime(
    product: Product, actor_user_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    قیمت محصول نال شود:
    - در DB → price=None
    - در ووکامرس → regular_price=""
    """
    with transaction.atomic():
        product.price = None
        product.regular_price = None
        product.sale_price = None
        product.discount_percent = 0
        product.updated_at = timezone.now()
        product.save(
            update_fields=["price", "regular_price", "sale_price", "discount_percent", "updated_at"]
        )

        woo_res = sync_product_to_woo(product.id, None)

    res = {"ok": bool(woo_res.get("ok")), "product_id": product.id, "new_price": None}
    if not woo_res.get("ok"):
        res.update({"warning": "DB updated but Woo failed"})
    return res


def apply_price_realtime(
    product: Product | int,
    data: dict | int | float | str,
    actor_user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Wrapper سازگار با کدهای قدیمی.
    الان فقط از update_and_sync_product_by_id استفاده می‌کند.
    """
    product_id = product.id if isinstance(product, Product) else int(product)

    # اگر data عدد/رشته بود (مثلاً final_price)، به dict تبدیل کن
    if isinstance(data, (int, float, str)):
        data = {"price": data, "regular_price": data, "sale_price": data, "discount_percent": 0}

    return update_and_sync_product_by_id(
        product_id=product_id,
        data=data,
        actor_user_id=actor_user_id,
    )
