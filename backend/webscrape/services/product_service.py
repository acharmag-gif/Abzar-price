# -*- coding: utf-8 -*-
from __future__ import annotations
from typing import Any, Dict, Optional, Iterable
import re

from django.db.models import (
    Q, F, Subquery, OuterRef, Case, When, Value,
    BooleanField, QuerySet, IntegerField, Func, DecimalField
)
from django.db.models.functions import Coalesce, Lower
from django.conf import settings
from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector

from ..models import Product, Site, CompanyPrice

# ---------- helpers ----------
def _s(v: Optional[str]) -> str:
    return (v or "").strip()

def _as_list(v: Optional[str]) -> list[str]:
    s = _s(v)
    return [x.strip() for x in s.split(",") if x.strip()] if s else []

def _choice(v: Optional[str], allowed: Iterable[str]) -> Optional[str]:
    s = _s(v).lower()
    return s if s in set(allowed) else None

_DIGIT_MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

def _normalize_query(q: str) -> str:
    q = (q or "").translate(_DIGIT_MAP)
    q = re.sub(r"[^\w\s\-\.]", " ", q, flags=re.UNICODE)
    return " ".join(q.split())

class Unaccent(Func):
    function = "unaccent"
    arity = 1

def _build_precise_tsquery(search_raw: str) -> Optional[SearchQuery]:
    terms = re.findall(r"[\w\-\.]+", search_raw, flags=re.UNICODE)
    parts = [f"{t}:*" for t in terms if len(t) >= 2]
    if not parts:
        return None
    raw = " & ".join(parts)
    cfg = getattr(settings, "FTS_CONFIG", "persian")
    return SearchQuery(raw, search_type="raw", config=cfg)

def _get_base_qs_by_site(site_id: Optional[int]) -> QuerySet[Product]:
    if site_id:
        try:
            s = Site.objects.get(id=site_id)
        except Site.DoesNotExist:
            return Product.objects.none()
        return Product.objects.filter(site=s)
    try:
        s = Site.objects.get(is_reference=True)
    except Site.DoesNotExist:
        return Product.objects.none()
    return Product.objects.filter(site=s)

def _model_field_names(model):
    return {f.name for f in model._meta.get_fields() if hasattr(f, "attname")}

def _existing_fields(model, candidates: tuple[str, ...]) -> tuple[str, ...]:
    names = _model_field_names(model)
    return tuple(f for f in candidates if f in names)

def _coalesce_prices(model, *fields: str) -> Coalesce:
    existing = _existing_fields(model, fields)
    if not existing:
        return Coalesce(Value(0), output_field=DecimalField(max_digits=14, decimal_places=2))
    args = [F(f) for f in existing]
    return Coalesce(*args, Value(0), output_field=DecimalField(max_digits=14, decimal_places=2))

LIST_PRICE_CANDIDATES = ("regular_price", "list_price", "price")
SALE_PRICE_CANDIDATES = ("sale_price", "final_price")

# سورت امن (برای multi-sort):
ALLOWED_SORT_FIELDS = {
    "id": F("id"),
    "name": Lower(Unaccent(F("name"))),
    "brand": Lower(Unaccent(F("brand__name"))),
    "regular_price": F("_list_price"),
    "sale_price": F("_sale_price"),
    "company_price": F("latest_company_price"),
    "discount_percent": F("discount_percent"),
    "stock_status": F("stock_status"),
    "site": Lower(Unaccent(F("site__name"))),
}

def _parse_multi_sort(filters: Dict[str, Any]) -> list[F]:
    """
    پشتیبانی از پارامتر sort به فرم:
      sort=field:asc,field2:desc,field3:asc
    اگر نبود، از sort_by + order قدیمی پشتیبانی می‌کنیم.
    """
    sort_param = _s(filters.get("sort"))
    orderings = []
    if sort_param:
        parts = [p.strip() for p in sort_param.split(",") if p.strip()]
        for p in parts:
            if ":" in p:
                field, dirn = p.split(":", 1)
                field = field.strip()
                dirn = (dirn.strip() or "asc").lower()
            else:
                field, dirn = p.strip(), "asc"
            expr = ALLOWED_SORT_FIELDS.get(field)
            if not expr:
                continue
            orderings.append(expr.asc(nulls_first=True) if dirn == "asc" else expr.desc(nulls_last=True))

    if not orderings:
        sort_by = _s(filters.get("sort_by")) or "id"
        order = _choice(filters.get("order"), {"asc", "desc"}) or "desc"
        expr = ALLOWED_SORT_FIELDS.get(sort_by, F("id"))
        orderings = [expr.asc(nulls_first=True) if order == "asc" else expr.desc(nulls_last=True)]
    return orderings

def filter_products(filters: Dict[str, Any]) -> QuerySet[Product]:
    filters = filters or {}
    # سایت
    site_id = None
    try:
        site_id = int(str(filters.get("site_id") or "").strip() or 0) or None
    except Exception:
        site_id = None

    base_qs = _get_base_qs_by_site(site_id)
    if not base_qs.exists():
        return Product.objects.none()

    qs = (
        base_qs.select_related("brand", "site")
        .prefetch_related("categories", "tags", "company_prices")
        .annotate(
            latest_company_price=Subquery(
                CompanyPrice.objects.filter(product=OuterRef("pk"))
                .order_by("-created_at").values("price")[:1]
            ),
            latest_company_available=Subquery(
                CompanyPrice.objects.filter(product=OuterRef("pk"))
                .order_by("-created_at").values("is_available")[:1]
            ),
            has_company_price=Case(
                When(latest_company_price__gt=0, then=Value(True)),
                default=Value(False), output_field=BooleanField(),
            ),
            _list_price=_coalesce_prices(Product, *LIST_PRICE_CANDIDATES),
            _sale_price=_coalesce_prices(Product, *SALE_PRICE_CANDIDATES),
            has_list_price=Case(
                When(_list_price__gt=0, then=Value(True)),
                default=Value(False), output_field=BooleanField(),
            ),
            has_sale_price=Case(
                When(_sale_price__gt=0, then=Value(True)),
                default=Value(False), output_field=BooleanField(),
            ),
        )
    )

    # فیلترها
    # قیمت همکار/شرکت (alias)
    company_price = _choice(filters.get("company_price"), {"all", "with", "without"})
    colleague_price = _choice(filters.get("colleague_price"), {"all", "with", "without"})  # NEW alias
    eff_cp = colleague_price or company_price
    if eff_cp == "with":
        qs = qs.filter(has_company_price=True)
    elif eff_cp == "without":
        qs = qs.filter(has_company_price=False)

    sale_price = _choice(filters.get("sale_price"), {"all", "with", "without"})
    if sale_price == "with":
        qs = qs.filter(has_sale_price=True)
    elif sale_price == "without":
        qs = qs.filter(has_sale_price=False)

    site_stock = _choice(filters.get("site_stock"), {"all", "in", "out"})
    if site_stock == "in":
        qs = qs.filter(stock_status="instock")
    elif site_stock == "out":
        qs = qs.filter(stock_status="outofstock")

    company_stock = _choice(filters.get("company_stock"), {"all", "in", "out"})
    if company_stock == "in":
        qs = qs.filter(latest_company_available=True)
    elif company_stock == "out":
        qs = qs.filter(Q(latest_company_available=False) | Q(latest_company_available__isnull=True))

    # برند/دسته
    brand_ids = [int(x) for x in _as_list(filters.get("brand_ids")) if x.isdigit()]
    if brand_ids:
        qs = qs.filter(brand_id__in=brand_ids)

    brand_q = _s(filters.get("brand"))
    if brand_q:
        qs = qs.filter(brand__name__icontains=brand_q)

    category_ids = [int(x) for x in _as_list(filters.get("category_ids")) if x.isdigit()]
    if category_ids:
        qs = qs.filter(categories__id__in=category_ids)

    # سرچ
    search_raw = _normalize_query(filters.get("search", ""))
    if search_raw:
        cfg = getattr(settings, "FTS_CONFIG", "persian")
        tsq = _build_precise_tsquery(search_raw)
        fb = Q()
        for t in re.findall(r"[\w\-\.]+", search_raw, flags=re.UNICODE):
            if len(t) >= 2:
                fb &= Q(name__icontains=t)

        name_sv = SearchVector(Unaccent(F("name")), config=cfg)
        match_qs = base_qs
        if tsq is not None:
            match_qs = (
                match_qs.annotate(_sv=name_sv, _rank=SearchRank(F("_sv"), tsq))
                .filter(Q(_sv=tsq) | fb).order_by("-_rank", "-id")
            )
        else:
            match_qs = match_qs.filter(fb).order_by("-id")

        cap = int(getattr(settings, "FTS_MAX_LIMIT", 200) or 200)
        match_ids = list(match_qs.values_list("id", flat=True)[:cap])
        if not match_ids:
            return Product.objects.none()

        preserved = Case(
            *[When(id=pid, then=pos) for pos, pid in enumerate(match_ids)],
            output_field=IntegerField(),
        )
        return qs.filter(id__in=match_ids).order_by(preserved).distinct()

    # سورت چند ستونه
    orderings = _parse_multi_sort(filters)
    return qs.order_by(*orderings).distinct()


def get_filtered_ids(filters: Dict[str, Any], hard_cap: int = 200000) -> list[int]:
    qs = filter_products(filters).only("id")
    count = qs.count()
    if count > hard_cap:
        return list(qs.values_list("id", flat=True)[:hard_cap])
    return list(qs.values_list("id", flat=True))
