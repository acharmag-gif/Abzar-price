# webscrape/services/price_review_service.py
# -*- coding: utf-8 -*-
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Iterable, Optional, Sequence, Tuple
from urllib.parse import urlparse
from datetime import datetime, timedelta, time

import jdatetime
from django.utils import timezone
from django.db.models import Prefetch, QuerySet

from webscrape.models import (
    Product,
    Offer,
    PartnerInventoryItem,
    ReferenceProduct,
    Site,
    Category,
    Brand,
)
from webscrape.services.rule_profiles import PROFILES, RuleProfile
from webscrape.utils.outlier_utils import detect_outliers_iqr


# ----------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------
def _final_from_offer(of: Offer) -> int:
    base = of.sale_price or of.price
    return int(base or 0)


def _final_from_partner_item(pi: PartnerInventoryItem) -> int:
    return int(pi.price or 0)


def _score_candidate(c: dict[str, Any], prof: RuleProfile, product_current_price: int) -> Decimal:
    score = Decimal("0")
    if prof.prefer_coworker and c["source"] == "coworker":
        score += 5
    if (not prof.prefer_coworker) and c["source"] == "scraper":
        score += 3

    if product_current_price > 0:
        delta_pct = abs(Decimal(c["final_price"]) - Decimal(product_current_price)) / Decimal(product_current_price) * Decimal("100")
        if delta_pct <= prof.max_delta_pct:
            score += 2
        else:
            score -= 1

    if prof.prefer_lower_price:
        # امتیاز برای قیمت کمتر
        score += Decimal("1000000000") / Decimal(max(int(c["final_price"]), 1))

    if c["source"] == "scraper":
        conf = c.get("confidence") or 0
        if conf >= prof.min_scraper_confidence:
            score += 1
        else:
            score -= 1
    return score


def _normalize_netloc(u: str) -> Optional[str]:
    try:
        netloc = urlparse(u).netloc
        if not netloc:
            return None
        return netloc.lower().lstrip("www.")
    except Exception:
        return None


def _sites_by_netloc_map() -> dict[str, str]:
    """map of normalized netloc -> site name (فقط سایت‌های فعال)"""
    out: dict[str, str] = {}
    for s in Site.objects.filter(is_active=True).only("domain", "name"):
        n = _normalize_netloc(s.domain or "")
        if n:
            out[n] = s.name
    return out


def _is_torob(of: Offer) -> bool:
    try:
        name = (of.shop_name or "").strip().lower()
        url = (of.url or "").strip().lower()
        return ("torob" in name) or ("ترب" in (of.shop_name or "")) or ("torob.com" in url)
    except Exception:
        return False


def _tz_aware_range_for_jalali(
    jfrom: Optional[str], jto: Optional[str]
) -> Tuple[Optional[datetime], Optional[datetime]]:
    """
    ورودی جلالی به شکل 'YYYY-MM-DD' (مثلاً '1403-06-18')
    خروجی: datetime-aware به تایم‌زون جاری برای بازه‌ی [start, end]
    """
    tz = timezone.get_current_timezone()
    start_dt_aware: Optional[datetime] = None
    end_dt_aware: Optional[datetime] = None

    if jfrom:
        # روز از ابتدا (00:00:00)
        try:
            yy, mm, dd = map(int, jfrom.split("-"))
            jdt = jdatetime.datetime(yy, mm, dd, 0, 0, 0)
            gdt = jdt.togregorian()
            start_dt_aware = timezone.make_aware(datetime.combine(gdt.date(), time.min), tz)
        except Exception:
            start_dt_aware = None

    if jto:
        # روز تا انتها (23:59:59.999999)
        try:
            yy, mm, dd = map(int, jto.split("-"))
            jdt = jdatetime.datetime(yy, mm, dd, 23, 59, 59, 999999)
            gdt = jdt.togregorian()
            end_dt_aware = timezone.make_aware(datetime.combine(gdt.date(), time.max), tz)
        except Exception:
            end_dt_aware = None

    return start_dt_aware, end_dt_aware


# ----------------------------------------------------------------------
# Main service
# ----------------------------------------------------------------------
def load_products_with_candidates(
    qs: Iterable[Product],
    *,
    profile_key: str | None = None,
    # فیلتر منبع: 'scraper' | 'coworker' | None (هر دو)
    source: str | None = None,
    # اگر فقط پیشنهادهای یک همکار خاص (مالک PartnerInventoryList) لازم است
    coworker_owner_id: int | None = None,
    # حداکثر تعداد پیشنهادهای رباتی (پس از حذف صفرها)
    max_scraper_candidates: int = 5,
    # قیمت 0 حذف شود؟
    exclude_zero_prices: bool = True,
    # اگر False، پیشنهادهای torob حذف می‌شود.
    include_torob: bool = True,
    # اگر True، فقط پیشنهادهایی که دامنه‌شان در جدول Site ماست نگه‌دار (برای ربات)
    only_known_sites: bool = False,
    # ---------- فیلترهای محصول ----------
    brand_id: int | None = None,
    category_ids: Optional[Sequence[int]] = None,
    site_id: int | None = None,
    # ---------- فیلتر تاریخ (جلالی) برای کاندیداها ----------
    # روی ربات: Offer.created_at
    # روی همکار: PartnerInventoryItem.updated_at
    date_from_jalali: Optional[str] = None,  # 'YYYY-MM-DD'
    date_to_jalali: Optional[str] = None,    # 'YYYY-MM-DD'
    # اگر True، محصولاتی که هیچ کاندیدایی ندارند حذف می‌شوند
    skip_products_without_candidates: bool = True,
) -> list[dict[str, Any]]:
    """
    خروجی هر آیتم:
    {
      "product": <Product>,
      "candidates": [ {...}, ... ],
      "suggested_order": [indexes]
    }
    """

    # --------- اعمال فیلترهای محصول روی qs ورودی ---------
    if isinstance(qs, QuerySet):
        if brand_id:
            qs = qs.filter(brand_id=int(brand_id))
        if site_id:
            qs = qs.filter(site_id=int(site_id))
        if category_ids:
            qs = qs.filter(categories__id__in=list(category_ids)).distinct()

    # Prefetch ها
    products = list(
        qs.select_related("brand", "reference")
          .prefetch_related(
              Prefetch("offers", queryset=Offer.objects.order_by("-created_at")),
          )
    )

    # داده‌های سایت‌های خودمان برای برچسب‌گذاری پیشنهادهای ربات
    sites_map = _sites_by_netloc_map()

    # بازه زمانی (اگر داده شده)
    dt_from, dt_to = _tz_aware_range_for_jalali(date_from_jalali, date_to_jalali)

    out: list[dict[str, Any]] = []

    for p in products:
        # ----------------------
        # کاندیداها
        # ----------------------
        cand_list: list[dict[str, Any]] = []

        # ============= همکارها (از Reference → PartnerInventoryItem) =============
        if p.reference_id and (source in (None, "coworker")):
            ref: ReferenceProduct = p.reference
            items_qs = ref.partner_items.select_related("list__owner").all()

            if coworker_owner_id:
                items_qs = [it for it in items_qs if getattr(it.list.owner, "id", None) == int(coworker_owner_id)]

            # فیلتر تاریخ (updated_at در جلالی)
            def _match_pi_date(it: PartnerInventoryItem) -> bool:
                if not (dt_from or dt_to):
                    return True
                upd = timezone.localtime(it.updated_at)
                if dt_from and upd < dt_from:
                    return False
                if dt_to and upd > dt_to:
                    return False
                return True

            for it in items_qs:
                if not _match_pi_date(it):
                    continue
                final_price = _final_from_partner_item(it)
                if exclude_zero_prices and final_price <= 0:
                    continue

                cand_list.append({
                    "source": "coworker",
                    "source_label": f"همکار: {it.list.owner.username}",
                    "source_ref": str(it.list_id),  # در UI نمایش نده
                    "base_price": int(it.price or 0),
                    "final_price": final_price,
                    "adjustment_percent": Decimal("0.00"),
                    "confidence": None,
                    "extra": {
                        "list_title": it.list.title or "",
                        "available": str(it.is_available),
                        "created_at": timezone.localtime(it.updated_at).isoformat(),
                        "valid_until": (timezone.localtime(it.updated_at) + timedelta(days=14)).isoformat(),
                        "owner_id": getattr(it.list.owner, "id", None),
                        "owner_username": it.list.owner.username,
                        "owner_is_staff": bool(getattr(it.list.owner, "is_staff", False)),
                    }
                })

        # ============= ربات (Offer) =============
        if source in (None, "scraper"):
            offers: list[Offer] = list(getattr(p, "offers").all() if hasattr(p, "offers") else [])

            # فیلتر تاریخ (created_at)
            def _match_offer_date(of: Offer) -> bool:
                if not (dt_from or dt_to):
                    return True
                created = timezone.localtime(of.created_at)
                if dt_from and created < dt_from:
                    return False
                if dt_to and created > dt_to:
                    return False
                return True

            filtered_offers: list[Offer] = []
            for of in offers:
                if not _match_offer_date(of):
                    continue

                final_price = _final_from_offer(of)
                if exclude_zero_prices and final_price <= 0:
                    continue

                # حذف torob در صورت نیاز
                if (not include_torob) and _is_torob(of):
                    continue

                # فقط دامنه‌های موجود در دیتابیس خودمان؟
                if only_known_sites:
                    netloc = _normalize_netloc(of.url or "")
                    if not (netloc and netloc in sites_map):
                        continue

                filtered_offers.append(of)

            # فقط چند مورد اول (مرتب‌شده نزولی بر اساس created_at طبق Prefetch)
            filtered_offers = filtered_offers[: max_scraper_candidates]

            for of in filtered_offers:
                final_price = _final_from_offer(of)
                netloc = _normalize_netloc(of.url or "")
                site_name = sites_map.get(netloc, "") if netloc else ""

                cand_list.append({
                    "source": "scraper",
                    "source_label": f"ربات: {of.shop_name}",
                    "source_ref": None,  # URL نمایش داده نشود
                    "base_price": int(of.price or 0),
                    "final_price": final_price,
                    "adjustment_percent": Decimal("0.00"),
                    "confidence": None,
                    "extra": {
                        "shop": of.shop_name,
                        "created_at": timezone.localtime(of.created_at).isoformat(),
                        "valid_until": (timezone.localtime(of.created_at) + timedelta(days=14)).isoformat(),
                        "is_torob": _is_torob(of),
                        "is_our_site": bool(netloc and netloc in sites_map),
                        "site_netloc": netloc or "",
                        "site_name": site_name,
                    }
                })

        # اگر هیچ کاندیدایی نیست و تنظیم فعال است، این محصول را رد کن
        if skip_products_without_candidates and not cand_list:
            continue

        # ----------------------
        # علامت‌گذاری Outlier
        # ----------------------
        prices = [int(c["final_price"]) for c in cand_list if c.get("final_price")]
        if prices:
            flags = detect_outliers_iqr(prices)
            if flags and flags.get("is_outlier"):
                # بر اساس ترتیب فعلی cand_list
                # هر قیمت را با اولین رخدادش در prices مچ می‌کنیم
                tmp_prices = prices[:]  # کپی تا بتونیم رخداد استفاده‌شده را بی‌اثر کنیم
                for c in cand_list:
                    val = int(c.get("final_price") or 0)
                    try:
                        pos = tmp_prices.index(val)
                    except ValueError:
                        continue
                    if flags["is_outlier"][pos]:
                        c["is_outlier"] = True
                    # جلوگیری از برچسب خوردن تکراریِ همان مقدار
                    tmp_prices[pos] = None

        # ----------------------
        # سورت پیشنهادی بر اساس Rule Profile
        # ----------------------
        prof = next((x for x in PROFILES if x.key == profile_key), PROFILES[1])  # balanced
        scored = [(idx, _score_candidate(c, prof, int(p.price or 0))) for idx, c in enumerate(cand_list)]
        scored.sort(key=lambda x: x[1], reverse=True)
        suggested_order = [i for i, _ in scored]

        out.append({
            "product": p,
            "candidates": cand_list,
            "suggested_order": suggested_order,
        })

    return out
