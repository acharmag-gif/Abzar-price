# -*- coding: utf-8 -*-
from __future__ import annotations

from typing import Any, Dict, Optional
import re

from django.db.models import (
    Q,
    F,
    Subquery,
    OuterRef,
    Case,
    When,
    Value,
    BooleanField,
    QuerySet,
)
from django.contrib.postgres.search import SearchQuery, SearchRank
from django.conf import settings

from ..models import Product, Site, CompanyPrice


# ---------- helpers ----------
def _s(v: Optional[str]) -> str:
    return (v or "").strip()

def _as_int(v: Optional[str]) -> Optional[int]:
    s = _s(v)
    if not s:
        return None
    try:
        return int(s)
    except (ValueError, TypeError):
        return None

def _choice(v: Optional[str], allowed: set[str]) -> Optional[str]:
    s = _s(v).lower()
    return s if s in allowed else None

_DIGIT_MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

def _normalize_query(q: str) -> str:
    # اعداد فارسی/عربی → انگلیسی + حذف نویز
    q = (q or "").translate(_DIGIT_MAP)
    q = re.sub(r"[^\w\s\-\.]", " ", q, flags=re.UNICODE)
    return " ".join(q.split())


def filter_products(filters: Dict[str, Any]) -> QuerySet[Product]:
    filters = filters or {}

    # ---- تعیین دامنهٔ داده‌ها (reference_only) ----
    # اگر درخواستی برای جستجو هست، پیش‌فرض رو روی کل دیتابیس می‌گذاریم (reference_only=0)
    search_raw = _normalize_query(filters.get("search", ""))
    reference_only = filters.get("reference_only")
    if search_raw and reference_only is None:
        reference_only = "0"  # جستجو روی کل دیتابیس

    ref_only = _choice(reference_only, {"0", "1"})
    if ref_only == "1":
        try:
            reference_site = Site.objects.get(is_reference=True)
        except Site.DoesNotExist:
            return Product.objects.none()
        base_qs = Product.objects.filter(site=reference_site)
    else:
        base_qs = Product.objects.all()

    qs = (
        base_qs.select_related("brand", "site")
        .prefetch_related("categories", "tags", "company_prices")
        .annotate(
            latest_company_price=Subquery(
                CompanyPrice.objects.filter(product=OuterRef("pk"))
                .order_by("-created_at")
                .values("price")[:1]
            ),
            latest_company_available=Subquery(
                CompanyPrice.objects.filter(product=OuterRef("pk"))
                .order_by("-created_at")
                .values("is_available")[:1]
            ),
            has_company_price=Case(
                When(latest_company_price__gt=0, then=Value(True)),
                default=Value(False),
                output_field=BooleanField(),
            ),
        )
    )

    # ----- فیلترها -----
    list_price_filter = _choice(filters.get("list_price"), {"instock", "outofstock"})
    if list_price_filter == "instock":
        qs = qs.filter(latest_company_price__gt=0)
    elif list_price_filter == "outofstock":
        qs = qs.filter(Q(latest_company_price__lte=0) | Q(latest_company_price__isnull=True))

    partner_filter = _choice(filters.get("partner_price"), {"with_price", "without_price"})
    if partner_filter == "with_price":
        qs = qs.filter(reference__partner_items__regular_price__gt=0)
    elif partner_filter == "without_price":
        qs = qs.filter(Q(reference__partner_items__regular_price=0) | Q(reference__partner_items__isnull=True))

    sale_filter = _choice(filters.get("sale_price"), {"with_sale", "without_sale"})
    if sale_filter == "with_sale":
        qs = qs.filter(sale_price__gt=0)
    elif sale_filter == "without_sale":
        qs = qs.filter(Q(sale_price__lte=0) | Q(sale_price__isnull=True))

    stock_site_filter = _choice(filters.get("stock_site"), {"instock", "outofstock"})
    if stock_site_filter == "instock":
        qs = qs.filter(stock_status="instock")
    elif stock_site_filter == "outofstock":
        qs = qs.filter(stock_status="outofstock")

    stock_company_filter = _choice(filters.get("stock_company"), {"instock", "outofstock"})
    if stock_company_filter == "instock":
        qs = qs.filter(latest_company_available=True, latest_company_price__gt=0)
    elif stock_company_filter == "outofstock":
        qs = qs.filter(
            Q(latest_company_available=False)
            | Q(latest_company_price__lte=0)
            | Q(latest_company_available__isnull=True)
        )

    brand_id = _as_int(filters.get("brand_id"))
    if brand_id:
        qs = qs.filter(brand_id=brand_id)

    category_slug = _s(filters.get("category_slug")) or _s(filters.get("category"))
    if category_slug:
        qs = qs.filter(categories__slug=category_slug)

    # ---------- Search (FA/EN) with prefix + fallback ----------
    config = getattr(settings, "FTS_CONFIG", "persian")
    if search_raw:
        terms = re.findall(r"[\w\-\.]+", search_raw, flags=re.UNICODE)

        # FTS (prefix)
        sq = None
        if terms:
            ts_raw = " & ".join(f"{t}:*" for t in terms if len(t) >= 2)
            if ts_raw:
                sq = SearchQuery(ts_raw, search_type="raw", config=config)

        # fallback برای اعداد/کلمات کوتاه/جدا از ایندکس
        fb = Q()
        for t in terms:
            if len(t) >= 2:
                fb |= (
                    Q(name__icontains=t)
                    | Q(sku__icontains=t)
                    | Q(brand__name__icontains=t)
                    | Q(categories__name__icontains=t)
                    | Q(tags__name__icontains=t)
                )

        if sq is not None:
            qs = qs.annotate(rank=SearchRank(F("search_vector"), sq)).filter(Q(search_vector=sq) | fb).order_by("-rank", "-id")
        else:
            qs = qs.filter(fb).order_by("-id")

    # ---------- مرتب‌سازی وقتی search نداریم ----------
    else:
        sort_by = _s(filters.get("sort_by")) or "-id"
        order = _choice(filters.get("order"), {"asc", "desc"}) or "desc"
        sort_field = sort_by.lstrip("-") if order == "asc" else f"-{sort_by.lstrip('-')}"
        qs = qs.order_by(sort_field)

    return qs.distinct()
