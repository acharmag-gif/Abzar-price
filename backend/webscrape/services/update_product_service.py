# -*- coding: utf-8 -*-
from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from django.db import transaction
from django.utils.timezone import now
from typing import Optional, Dict, Any

from ..models import Product, ProductPriceHistory
from ..serializers.product_serializers import ProductUpdateSerializer, ProductSerializer
from ..utils.woocommerce import update_woo_product
import logging

logger = logging.getLogger(__name__)


def _to_int_decimal(val):
    if val is None or val == "":
        return None
    try:
        d = Decimal(str(val))
    except (InvalidOperation, ValueError):
        return None
    return d.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def _clamp_discount(dp):
    try:
        dpd = Decimal(str(dp))
    except (InvalidOperation, ValueError, TypeError):
        return Decimal("0")
    if dpd < 0:
        return Decimal("0")
    if dpd > 100:
        return Decimal("100")
    return dpd


def _calc_sale_from_discount(regular_price: Decimal, discount_percent: Decimal):
    if not regular_price or regular_price <= 0 or discount_percent is None:
        return None
    rate = (Decimal("100") - discount_percent) / Decimal("100")
    sale = (regular_price * rate).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if sale < 0:
        sale = Decimal("0")
    if sale >= regular_price:
        return None
    return sale


def _apply_business_rules(product: Product, data: dict) -> dict:
    # نرمال‌سازی عددی
    for key in ("regular_price", "sale_price"):
        if key in data:
            data[key] = _to_int_decimal(data[key])

    use_company_price = bool(data.get("use_company_price", product.use_company_price))
    discount_percent_in = data.get("discount_percent", product.discount_percent)
    discount_percent = _clamp_discount(discount_percent_in) if discount_percent_in is not None else None

    if use_company_price:
        latest_cp = product.company_prices.order_by("-created_at").first()
        if latest_cp:
            data["regular_price"] = _to_int_decimal(latest_cp.price)

    reg = data.get("regular_price") if "regular_price" in data else product.regular_price
    if discount_percent is not None and reg:
        data["sale_price"] = _calc_sale_from_discount(reg, discount_percent)
        data["discount_percent"] = discount_percent
    else:
        if "sale_price" in data and data["sale_price"] is not None and reg:
            if data["sale_price"] >= reg:
                data["sale_price"] = None
                data["discount_percent"] = Decimal("0")

    if "stock_status" in data:
        ss = data["stock_status"]
        if ss == "outofstock":
            data["stock_quantity"] = 0
        elif ss == "instock" and "stock_quantity" not in data:
            data["stock_quantity"] = product.stock_quantity or 1

    # در مسیر بر اساس id اینها لازم نیست
    data.pop("site_id", None)
    data.pop("woo_id", None)
    return data


def _persist_and_sync(product: Product, data: dict) -> Dict[str, Any]:
    """
    ذخیرهٔ تغییرات در DB + تماس با WooCommerce + خروجی نهایی
    اگر data خالی باشد، فقط سینک ووکامرس بر اساس وضعیت فعلی محصول انجام می‌شود.
    """
    if data:
        serializer = ProductUpdateSerializer(instance=product, data=data, partial=True)
        if not serializer.is_valid():
            logger.error(f"خطای اعتبارسنجی: {serializer.errors}")
            return {"success": False, "errors": serializer.errors}

        new_regular = serializer.validated_data.get("regular_price", product.regular_price)

        try:
            with transaction.atomic():
                if new_regular is not None and new_regular != product.regular_price:
                    ProductPriceHistory.objects.create(
                        product=product, price=new_regular, recorded_at=now()
                    )
                updated_product = serializer.save()
        except Exception as e:
            logger.exception("خطا در ذخیره محصول")
            return {"success": False, "error": f"خطا در ذخیره محصول: {str(e)}"}
    else:
        updated_product = product  # فقط سینک

    # آماده‌سازی payload ووکامرس
    woo_data = {
        "name": updated_product.name,
        "regular_price": str(updated_product.regular_price) if updated_product.regular_price is not None else "",
        "sale_price": str(updated_product.sale_price) if updated_product.sale_price is not None else "",
        "stock_status": updated_product.stock_status,
        "stock_quantity": updated_product.stock_quantity,
        "status": updated_product.status,
    }
    if updated_product.type:
        woo_data["type"] = updated_product.type
    if updated_product.sku:
        woo_data["sku"] = updated_product.sku

    try:
        if not updated_product.site or not updated_product.site.is_active:
            return {"success": False, "error": "سایت غیرفعال است"}
        woo_response = update_woo_product(updated_product.site, updated_product.woo_id, data=woo_data)
    except Exception as e:
        logger.exception("استثنا در فراخوانی ووکامرس")
        return {"success": False, "error": f"خطا در ارتباط با ووکامرس: {str(e)}"}

    if not woo_response or (isinstance(woo_response, dict) and woo_response.get("error")):
        err = woo_response.get("error") if isinstance(woo_response, dict) else "پاسخ نامعتبر از ووکامرس"
        logger.error(f"خطا در همگام‌سازی ووکامرس: {err}")
        return {"success": False, "error": f"خطا در همگام‌سازی با ووکامرس: {err}", "woo_response": woo_response}

    product.refresh_from_db()
    out = ProductSerializer(product)
    return {
        "success": True,
        "message": "محصول به‌روز و با ووکامرس سینک شد",
        "product_id": product.id,
        "product": out.data,
        "woo_response": woo_response,
    }


def update_and_sync_product_by_id(product_id: int, data: dict, user=None) -> Dict[str, Any]:
    """
    مسیر جدید بر اساس id داخلی
    """
    try:
        product = Product.objects.select_related("site").get(id=product_id)
    except Product.DoesNotExist:
        return {"success": False, "error": "محصول یافت نشد"}

    data = _apply_business_rules(product, dict(data))
    return _persist_and_sync(product, data)


# --- سازگاری عقبگرد برای ایمپورت قدیمی در signals.py و هر جای دیگر ---
def update_and_sync_product(data, user=None) -> Dict[str, Any]:
    """
    مسیر قدیمی بر اساس site_id و woo_id.
    همچنین اگر اشتباهاً یک Product پاس داده شود، فقط سینک انجام می‌شود تا کرش نکند.
    """
    # اگر اشتباهاً Product داده شد → فقط سینک کن
    if isinstance(data, Product):
        product = data
        if getattr(product, "site", None) is None:
            try:
                product = Product.objects.select_related("site").get(id=product.id)
            except Product.DoesNotExist:
                return {"success": False, "error": "محصول یافت نشد"}
        return _persist_and_sync(product, {})  # فقط سینک

    # مسیر اصلی قدیمی (dict)
    woo_id = data.get("woo_id")
    site_id = data.get("site_id")
    if not woo_id or not site_id:
        return {"success": False, "error": "فیلدهای site_id و woo_id الزامی است"}

    try:
        product = Product.objects.select_related("site").get(site_id=site_id, woo_id=woo_id)
    except Product.DoesNotExist:
        return {"success": False, "error": "محصول یافت نشد"}

    data = _apply_business_rules(product, dict(data))
    return _persist_and_sync(product, data)
