# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from decimal import Decimal
from celery import shared_task
from django.db import transaction
from django.utils import timezone
from django.db.models.functions import Coalesce
from django.db.models import Value, CharField
from django.conf import settings
from django.contrib.postgres.search import SearchVector
from webscrape.models import CompanyPrice, Product

from webscrape.services.update_product_service import update_and_sync_product

logger = logging.getLogger(__name__)


def _build_search_text(product: Product) -> str:
    """
    متن ایندکس جست‌وجو را *بدون جوین داخل UPDATE* می‌سازد.
    ابتدا داده‌های مرتبط را در حافظه می‌گیریم، سپس با Value به DB می‌فرستیم.
    """
    brand_name = product.brand.name if product.brand_id else ""
    cat_names = " ".join(product.categories.values_list("name", flat=True)) if product.id else ""
    tag_names = " ".join(product.tags.values_list("name", flat=True)) if product.id else ""

    parts = [
        product.name or "",
        product.sku or "",
        brand_name,
        cat_names,
        tag_names,
    ]
    return " ".join([p for p in parts if p]).strip()


@shared_task(name="webscrape.tasks.company_price.apply_company_price_to_product", rate_limit="20/m")
def apply_company_price_to_product(company_price_id: int) -> dict:
    """
    وقتی CompanyPrice ساخته/آپدیت شد، اگر محصول از قیمت شرکت استفاده کند:
    - regular_price از آخرین CompanyPrice ست می‌شود
    - discount_percent خود محصول اعمال شده و sale_price محاسبه می‌شود
    - با ووکامرس سینک می‌کنیم
    - در انتها سرچ‌وکتور را بازسازی می‌کنیم (بدون جوین در UPDATE)
    """
    try:
        cp = CompanyPrice.objects.select_related("product", "product__site", "product__brand").get(id=company_price_id)
    except CompanyPrice.DoesNotExist:
        return {"success": False, "error": "CompanyPrice not found"}

    product: Product = cp.product

    # اگر از قیمت شرکت استفاده نمی‌کند، رد شو
    if not product.use_company_price:
        return {"success": True, "skipped": True, "reason": "use_company_price is False"}

    # آخرین رکورد شرکت
    latest = product.company_prices.order_by("-created_at").first()
    if not latest or latest.id != cp.id:
        return {"success": True, "skipped": True, "reason": "not latest company price"}

    # داده برای مسیر قدیمیِ سرویس (site_id + woo_id)
    data = {
        "woo_id": product.woo_id,
        "site_id": product.site_id,
        "regular_price": Decimal(str(latest.price)).quantize(Decimal('1')),
        "use_company_price": True,
        "discount_percent": product.discount_percent,
    }

    # داخل on_commit که اگر چیزی نوشتیم بعداً سینک بشود
    with transaction.atomic():
        res = update_and_sync_product(data)
        # حتی اگر ووکامرس خطا داد، سرچ‌وکتور را مستقل به‌روزرسانی می‌کنیم
        # چون صرفاً ایندکس محلی است.
        search_text = _build_search_text(product)

        # توجه: از Value() استفاده می‌کنیم که UPDATE بدون جوین باشد
        
        config = getattr(settings, "FTS_CONFIG", "simple")
        Product.objects.filter(id=product.id).update(
            search_vector=SearchVector(
                Value(search_text, output_field=CharField()),
                config=config
            ),
            updated_at=timezone.now()
        )

    return res or {"success": False, "error": "unknown error"}


@shared_task(name="webscrape.tasks.company_price.rebuild_product_search_vector", rate_limit="60/m")
def rebuild_product_search_vector(product_id: int) -> dict:
    """
    بازسازی دستی سرچ‌وکتور برای یک محصول (ایمن برای UPDATE بدون جوین).
    در صورت نیاز می‌تونی هرجا صدا بزنی.
    """
    pr = (
        Product.objects.select_related("brand")
        .prefetch_related("categories", "tags")
        .filter(id=product_id)
        .first()
    )
    if not pr:
        return {"success": False, "error": "product not found"}

    search_text = _build_search_text(pr)
    Product.objects.filter(id=product_id).update(
        search_vector=SearchVector(
            Value(search_text, output_field=CharField()),
            config="persian"
        ),
        updated_at=timezone.now()
    )
    return {"success": True, "product_id": product_id}
