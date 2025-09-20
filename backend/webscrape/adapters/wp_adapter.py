# -*- coding: utf-8 -*-
"""
Adapter نازک برای ارتباط با ووکامرس
"""
from __future__ import annotations
from typing import Optional
from decimal import Decimal
import requests
from webscrape.models import ReferenceProduct, Product
from webscrape.utils.woo_client import update_woo_product  # یوتیلیتی موجود شما


def _as_str_or_empty(v) -> str:
    if v is None:
        return ""
    if isinstance(v, Decimal):
        return str(v.quantize(Decimal("1")))
    return str(v)


def _resolve_site_and_woo_id(reference_id: int):
    ref = (
        ReferenceProduct.objects
        .filter(pk=reference_id)
        .select_related("main_product__site")
        .first()
    )
    if not ref or not ref.main_product or not ref.main_product.site:
        return None, None, None
    return ref, ref.main_product.site, ref.main_product.woo_id


def wp_update_stock(reference_id: int, stock: int = 0, in_stock: bool = False):
    ref, site, woo_id = _resolve_site_and_woo_id(reference_id)
    if not site or not woo_id:
        return {"error": "Mapping not found for reference/main_product"}

    payload = {
        "stock_quantity": int(stock or 0),
        "stock_status": "instock" if in_stock else "outofstock",
    }
    return update_woo_product(site, woo_id, data=payload)


def wp_update_price(reference_id: int, price: str, regular: str, in_stock: Optional[bool] = None):
    ref, site, woo_id = _resolve_site_and_woo_id(reference_id)
    if not site or not woo_id:
        return {"error": "Mapping not found for reference/main_product"}

    payload = {
        "regular_price": _as_str_or_empty(regular),
        "sale_price": _as_str_or_empty(price),
    }
    if not payload["sale_price"]:
        payload["sale_price"] = ""  # حذف تخفیف

    if in_stock is not None:
        payload["stock_status"] = "instock" if in_stock else "outofstock"

    return update_woo_product(site, woo_id, data=payload)


def wp_update_price_and_stock(reference_id: int, price: str, regular: str,
                              stock: Optional[int], in_stock: Optional[bool]):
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
