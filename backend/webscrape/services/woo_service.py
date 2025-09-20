# -*- coding: utf-8 -*-
"""
WooCommerce sync + local product persistence
"""
from __future__ import annotations

import logging
import requests
from decimal import Decimal
from typing import Optional, Dict, Any

from django.db import transaction
from django.utils import timezone

from webscrape.models import (
    Site,
    Product,
    Category,
    Brand,
    Tag,
    ProductPriceHistory,
    ReferenceProduct,
)

logger = logging.getLogger(__name__)


# ======================================================================
# Woo Request Helpers
# ======================================================================
def _woo_request(
    site: Site, method: str, endpoint: str, payload: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    ارسال درخواست مستقیم به WooCommerce برای یک سایت مشخص.
    """
    base = (
        site.get_api_base_url()
        if hasattr(site, "get_api_base_url")
        else site.api_base_url
    )
    url = f"{str(base).rstrip('/')}/{endpoint.lstrip('/')}"
    params = {
        "consumer_key": site.consumer_key,
        "consumer_secret": site.consumer_secret,
    }
    headers = {"User-Agent": "AbzarPriceBot/1.0", "Content-Type": "application/json"}

    try:
        res = requests.request(
            method,
            url,
            params=params,
            headers=headers,
            json=payload,
            timeout=getattr(site, "api_timeout", 30),
        )
        res.raise_for_status()
        data = res.json() if res.content else {}
        return {"ok": True, "status": res.status_code, "data": data}
    except requests.exceptions.HTTPError as http_err:
        logger.error(
            f"[WooSync] HTTP error for site={site.name}, url={url}: {http_err} – {getattr(http_err.response, 'text', '')}"
        )
        return {
            "ok": False,
            "error": str(http_err),
            "raw": getattr(http_err.response, "text", ""),
        }
    except Exception as e:
        logger.error(f"[WooSync] Request failed for site={site.name}, url={url}: {e}")
        return {"ok": False, "error": str(e)}


def update_woo_product(site: Site, woo_id: int, data: Dict[str, Any]) -> Dict[str, Any]:
    """PUT یک محصول خاص در ووکامرس"""
    return _woo_request(site, "PUT", f"products/{woo_id}", payload=data)


def sync_product_to_woo(product_id: int, price: Optional[int] = None) -> Dict[str, Any]:
    """
    همگام‌سازی قیمت محصول با ووکامرس (سازگاری با کدهای قدیمی).
    """
    product = Product.objects.filter(id=product_id).select_related("site").first()
    if not product or not product.woo_id or not product.site:
        return {"ok": False, "error": "محصول یا woo_id یا site نامعتبر است"}

    payload = {"regular_price": str(price) if price is not None else ""}  # null → ""
    return update_woo_product(product.site, product.woo_id, payload)


# ======================================================================
# Price Parsing
# ======================================================================
def parse_price(price_str: Optional[str]) -> Decimal:
    if price_str is None:
        return Decimal("0")
    return Decimal(str(price_str).replace(",", "").replace("٫", "").replace(" ", ""))


# ======================================================================
# ORM Helpers
# ======================================================================
def get_or_create_category(cat_data, site) -> Category:
    obj, _ = Category.objects.get_or_create(
        site=site,
        woo_id=cat_data.get("id"),
        defaults={"name": cat_data.get("name", ""), "slug": cat_data.get("slug", "")},
    )
    return obj


def get_or_create_brand(brand_data, site) -> Brand:
    obj, _ = Brand.objects.get_or_create(
        site=site,
        woo_id=brand_data.get("id"),
        defaults={
            "name": brand_data.get("name", ""),
            "slug": brand_data.get("slug", ""),
        },
    )
    return obj


def get_or_create_tag(tag_data, site) -> Tag:
    obj, _ = Tag.objects.get_or_create(
        site=site,
        woo_id=tag_data.get("id"),
        defaults={"name": tag_data.get("name", ""), "slug": tag_data.get("slug", "")},
    )
    return obj


def product_has_changes(product: Product, data: dict) -> bool:
    """مقایسه دیتای جدید ووکامرس با رکورد موجود"""
    if product.name != data.get("name"):
        return True
    if product.permalink != data.get("permalink"):
        return True
    if product.type != data.get("type"):
        return True
    if product.sku != data.get("sku"):
        return True
    if product.price != parse_price(data.get("price")):
        return True
    if product.regular_price != parse_price(data.get("regular_price")):
        return True
    if product.sale_price != (p := parse_price(data.get("sale_price"))) and (
        p > 0 or product.sale_price
    ):
        return True

    from decimal import Decimal as _D

    if product.discount_percent != _D(str(data.get("discount_percent") or "0")):
        return True

    if product.stock_status != data.get("stock_status", ""):
        return True
    if product.stock_quantity != (data.get("stock_quantity") or 0):
        return True

    image_url = data.get("images", [{}])[0].get("src", "") if data.get("images") else ""
    if product.image_url != image_url:
        return True
    if product.status != data.get("status"):
        return True

    return False


# ======================================================================
# Product Persistence
# ======================================================================
def _save_or_update_product(product_data: dict, site: Site) -> Optional[Product]:
    """ایجاد یا آپدیت محصول در دیتابیس"""
    from decimal import Decimal as _D

    if product_data.get("status") != "publish":
        return None

    woo_id = product_data.get("id")
    sale_price = parse_price(product_data.get("sale_price"))
    discount_percent = _D(str(product_data.get("discount_percent") or "0"))

    try:
        product = Product.objects.get(site=site, woo_id=woo_id)
        if product_has_changes(product, product_data):
            product.name = product_data.get("name")
            product.permalink = product_data.get("permalink")
            product.type = product_data.get("type")
            product.sku = product_data.get("sku")
            product.price = parse_price(product_data.get("price"))
            product.regular_price = parse_price(product_data.get("regular_price"))
            product.sale_price = sale_price if sale_price > 0 else None
            product.discount_percent = discount_percent
            product.stock_status = product_data.get("stock_status", "")
            product.stock_quantity = product_data.get("stock_quantity") or 0
            product.image_url = (
                product_data.get("images", [{}])[0].get("src", "")
                if product_data.get("images")
                else ""
            )
            product.status = product_data.get("status")
            product.updated_at = timezone.now()
            product.save()
    except Product.DoesNotExist:
        product = Product.objects.create(
            site=site,
            woo_id=woo_id,
            name=product_data.get("name"),
            permalink=product_data.get("permalink"),
            type=product_data.get("type"),
            sku=product_data.get("sku"),
            price=parse_price(product_data.get("price")),
            regular_price=parse_price(product_data.get("regular_price")),
            sale_price=sale_price if sale_price > 0 else None,
            discount_percent=discount_percent,
            stock_status=product_data.get("stock_status", ""),
            stock_quantity=product_data.get("stock_quantity") or 0,
            image_url=(
                product_data.get("images", [{}])[0].get("src", "")
                if product_data.get("images")
                else ""
            ),
            status=product_data.get("status"),
        )

    # روابط
    if "categories" in product_data:
        categories = [
            get_or_create_category(cat, site) for cat in product_data["categories"]
        ]
        product.categories.set(categories)

    if "brands" in product_data and product_data["brands"]:
        brand_obj = get_or_create_brand(product_data["brands"][0], site)
        product.brand = brand_obj
        product.save(update_fields=["brand"])

    if "tags" in product_data:
        tags = [get_or_create_tag(tag, site) for tag in product_data["tags"]]
        product.tags.set(tags)

    return product


# ======================================================================
# Price History
# ======================================================================
def _save_price_history(product: Product, price_str: str) -> None:
    price = parse_price(price_str)
    last = (
        ProductPriceHistory.objects.filter(product=product)
        .order_by("-recorded_at")
        .first()
    )
    if not last or last.price != price:
        ProductPriceHistory.objects.create(
            product=product, price=price, recorded_at=timezone.now()
        )


# ======================================================================
# High-level API
# ======================================================================
def process_product_data(product_data: dict, offers_data=None) -> Optional[Product]:
    """
    ذخیره کامل محصول + تاریخچه قیمت + Reference + ایجاد Candidate
    """
    # اگر خود دیتا site_id داشت، همونو بردار؛ وگرنه سایت مرجع
    site = None
    site_id = product_data.get("site_id")
    if site_id:
        site = Site.objects.filter(id=site_id, is_active=True).first()
    else:
        site = Site.objects.filter(is_reference=True, is_active=True).first()

    if site is None:
        raise RuntimeError("هیچ سایت معتبری پیدا نشد (site_id یا reference site)!")

    with transaction.atomic():
        product = _save_or_update_product(product_data, site)
        if not product:
            return None

        # ذخیره تاریخچه قیمت
        if product_data.get("price"):
            _save_price_history(product, product_data["price"])

        # اتصال به ReferenceProduct بر اساس sku
        if product.sku:
            try:
                reference = ReferenceProduct.objects.get(sku=product.sku)
                if product.reference != reference:
                    product.reference = reference
                    product.save(update_fields=["reference"])
            except ReferenceProduct.DoesNotExist:
                pass

        # ساخت پیشنهادها (candidates) از offers_data (selector)
        if offers_data:
            from .candidate_service import ingest_offer

            for offer in offers_data:
                shop_name, price = offer.get("shop_name"), offer.get("price")
                if not shop_name or price is None:
                    continue
                # parse_price → Decimal؛ برای ذخیره، int می‌خواهیم
                price_int = int(parse_price(price))
                if price_int <= 0:
                    continue

                ingest_offer(
                    product_id=product.id,
                    source="selector",
                    source_ref=product.permalink or "",
                    base_price=price_int,
                    final_price=price_int,
                    metadata={"shop": shop_name, "has_selector": True},
                    auto_enter_pending=False,  # اینجا عموماً هنگام ایندکس کردن Pending نمی‌کنیم
                    actor_user_id=None,
                )

        return product
