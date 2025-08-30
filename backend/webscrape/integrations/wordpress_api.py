# -*- coding: utf-8 -*-
"""
Adapter نازک برای ارتباط با ووکامرس
- از ReferenceProduct -> main_product -> (site, woo_id) را استخراج می‌کند
- سپس با util فعلی پروژه: update_woo_product(...) فراخوانی می‌کند

نکته:
- اگر نگاشت ref -> product متفاوت است، اینجا را مطابق دیتامدل خودت تغییر بده.
"""

from __future__ import annotations
from typing import Optional

from decimal import Decimal
from django.utils import timezone

from webscrape.models import ReferenceProduct, Product
from webscrape.utils.woocommerce import update_woo_product  # ← یوتیلیتی موجود شما


def _as_str_or_empty(v) -> str:
    if v is None:
        return ""
    if isinstance(v, Decimal):
        return str(v.quantize(Decimal("1")))
    return str(v)


def _resolve_site_and_woo_id(reference_id: int):
    """
    از ReferenceProduct به main_product دسترسی می‌گیریم تا (site, woo_id) را به‌دست آوریم.
    اگر main_product نداشت، None برمی‌گردانیم.
    """
    ref = (
        ReferenceProduct.objects
        .filter(pk=reference_id)
        .select_related("main_product__site")
        .first()
    )
    if not ref or not ref.main_product or not ref.main_product.site:
        return None, None, None  # (ref, site, woo_id)
    return ref, ref.main_product.site, ref.main_product.woo_id


def wp_update_stock(reference_id: int, stock: int = 0, in_stock: bool = False):
    """
    فقط وضعیت موجودی را به‌روزرسانی می‌کند.
    - اگر in_stock=False → stock_status='outofstock'
    - اگر in_stock=True  → stock_status='instock'
    """
    ref, site, woo_id = _resolve_site_and_woo_id(reference_id)
    if not site or not woo_id:
        # نگاشت ناقص است؛ می‌توانی لاگ هم اضافه کنی
        return {"error": "Mapping not found for reference/main_product"}

    payload = {
        # WooCommerce معمولاً این سه فیلد را قبول دارد:
        # manage_stock: اگر در سایت شما مدیریت موجودی فعال است.
        # اگر پروژه‌ات مدیریت موجودی را متفاوت هندل می‌کند می‌توانی این فیلد را برداری.
        # "manage_stock": True,
        "stock_quantity": int(stock or 0),
        "stock_status": "instock" if in_stock else "outofstock",
    }

    # اگر نیاز داری نوع محصول یا فیلدهای دیگر را هم ست کنی، اینجا اضافه کن.

    return update_woo_product(site, woo_id, data=payload)


def wp_update_price(reference_id: int, price: str, regular: str, in_stock: Optional[bool] = None):
    """
    قیمت را سینک می‌کند:
    - regular_price ← regular
    - sale_price    ← price (اگر خالی باشد، sale حذف می‌شود)
    - اگر in_stock مشخص بود، stock_status را هم ست می‌کنیم.
    """
    ref, site, woo_id = _resolve_site_and_woo_id(reference_id)
    if not site or not woo_id:
        return {"error": "Mapping not found for reference/main_product"}

    payload = {
        "regular_price": _as_str_or_empty(regular),
        "sale_price": _as_str_or_empty(price),
    }

    # اگر sale_price خالی/None بود، بهتر است حذف شود تا ووکامرس به حالت بدون حراج برگردد
    if not payload["sale_price"]:
        # برخی نسخه‌ها با empty-string مشکلی ندارند؛ برای تمیزتر شدن می‌توانیم کلید را حذف کنیم
        payload["sale_price"] = ""

    if in_stock is not None:
        payload["stock_status"] = "instock" if in_stock else "outofstock"

    return update_woo_product(site, woo_id, data=payload)


def wp_update_price_and_stock(reference_id: int, price: str, regular: str, stock: Optional[int], in_stock: Optional[bool]):
    """
    اگر خواستی هم‌زمان قیمت و موجودی را بفرستی. استفاده اختیاری.
    """
    ref, site, woo_id = _resolve_site_and_woo_id(reference_id)
    if not site or not woo_id:
        return {"error": "Mapping not found for reference/main_product"}

    payload = {
        "regular_price": _as_str_or_empty(regular),
        "sale_price": _as_str_or_empty(price),
    }
    if stock is not None:
        payload["stock_quantity"] = int(stock or 0)
    if in_stock is not None:
        payload["stock_status"] = "instock" if in_stock else "outofstock"

    return update_woo_product(site, woo_id, data=payload)
