# -*- coding: utf-8 -*-
from __future__ import annotations
import random
from typing import List

from django.db.models import Q, Exists, OuterRef
from django.core.cache import caches

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions

from webscrape.models import PriceReviewCandidate, Product, Site
from webscrape.serializers.price_review_serializers import CandidateSerializer
from webscrape.services.candidate_service import (
    approve_candidate,
    clear_approval,
    enter_pending,
    set_candidate_invalid,
)

cache = caches["default"]
LIST_CACHE_TTL = 60


# ---------------- Helpers ----------------
def _is_selector(c: PriceReviewCandidate) -> bool:
    md = c.metadata or {}
    return bool(md.get("has_selector") or md.get("selector_id"))


def _is_torob(c: PriceReviewCandidate) -> bool:
    if (c.source or "").lower() in ("torob", "scraper_torob"):
        return True
    md = c.metadata or {}
    return (md.get("provider") or "").lower() == "torob"


def _is_coworker(c: PriceReviewCandidate) -> bool:
    return (c.source or "").lower() == "coworker"


def _decorate(c: PriceReviewCandidate) -> PriceReviewCandidate:
    """اضافه کردن فیلدهای کمکی برای نمایش"""
    md = c.metadata or {}
    c.extra = {
        "shop": md.get("shop") or md.get("shop_name"),
        "partner_name": md.get("partner_name"),
        "provider": md.get("provider"),
    }
    src = (c.source or "").lower()
    if src == "coworker":
        c.source_label = "پیشنهاد همکار"
    elif src == "torob":
        c.source_label = "پیشنهاد ترب"
    elif src == "selector":
        c.source_label = "پیشنهاد اسکرپر"
    else:
        c.source_label = "پیشنهاد عمومی"
    return c


# ---------------- Helpers ----------------
def _filter_and_order(rows: List[PriceReviewCandidate]) -> List[PriceReviewCandidate]:
    """
    ترتیب‌دهی نهایی کاندیدها:
    - coworker → همه
    - selector → همه
    - torob → min + max + 2 random
    - بقیه torob → حذف (نیان)
    - سایر منابع → همه (به جز صفر)
    """
    def price(r: PriceReviewCandidate) -> int:
        try:
            return int(r.final_price or 0)
        except Exception:
            return 0

    coworkers = [r for r in rows if _is_coworker(r) and price(r) > 0]
    selectors = [r for r in rows if _is_selector(r) and price(r) > 0]
    torobs = [r for r in rows if _is_torob(r) and price(r) > 0]
    others = [
        r for r in rows
        if r not in coworkers and r not in selectors and r not in torobs and price(r) > 0
    ]

    ordered: List[PriceReviewCandidate] = []

    # --- coworker: همه کامل ---
    ordered.extend(sorted(coworkers, key=price))

    # --- selector: همه کامل ---
    ordered.extend(sorted(selectors, key=price))

    # --- torob: فقط min + max + 2 random ---
    if torobs:
        torobs_sorted = sorted(torobs, key=price)

        picked: List[PriceReviewCandidate] = []
        picked.append(torobs_sorted[0])  # min
        if len(torobs_sorted) > 1:
            picked.append(torobs_sorted[-1])  # max

        middle = torobs_sorted[1:-1]
        if middle:
            picked.extend(random.sample(middle, min(2, len(middle))))

        ordered.extend(picked)  # فقط همین‌ها

    # --- سایر منابع: همه ---
    ordered.extend(sorted(others, key=price))

    return ordered

# ---------------- Commands ----------------
class ApproveCandidateAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, candidate_id: int):
        res = approve_candidate(candidate_id, actor_user_id=request.user.id)
        return Response(res, status=200 if res.get("ok") else 400)


class ClearApprovalAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        res = clear_approval(product_id, actor_user_id=request.user.id)
        return Response(res, status=200 if res.get("ok") else 400)


class EnterPendingAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        res = enter_pending(product_id, actor_user_id=request.user.id)
        return Response(res, status=200 if res.get("ok") else 400)


class InvalidateCandidateAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, candidate_id: int):
        res = set_candidate_invalid(candidate_id, True, actor_user_id=request.user.id)
        return Response(res, status=200 if res.get("ok") else 400)


class ValidateCandidateAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, candidate_id: int):
        res = set_candidate_invalid(candidate_id, False, actor_user_id=request.user.id)
        return Response(res, status=200 if res.get("ok") else 400)


# ---------------- Unified APIs ----------------
class PriceReviewProductsListAPIView(APIView):
    """
    GET /price-review/products/?page=1&limit=20&q=&status=pending
    خروجی: لیست محصولات + کاندیدها
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        status_filter = (request.query_params.get("status") or "").strip().lower()
        page = max(1, int(request.query_params.get("page", 1)))
        limit = max(1, min(100, int(request.query_params.get("limit", 20))))

        cache_key = f"pr:list:{q}:{status_filter}:{page}:{limit}"
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)

        valid = PriceReviewCandidate.objects.filter(
            product_id=OuterRef("pk"), final_price__gt=0
        )
        qs = Product.objects.filter(Exists(valid))

        # فیلتر وضعیت
        if status_filter == "approved":
            qs = qs.filter(
                Exists(
                    PriceReviewCandidate.objects.filter(
                        product_id=OuterRef("pk"), status="approved"
                    )
                )
            )
        elif status_filter == "pending":
            qs = qs.filter(
                Exists(
                    PriceReviewCandidate.objects.filter(
                        product_id=OuterRef("pk"), status="pending"
                    )
                )
            )

        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(sku__icontains=q))

        total = qs.count()
        start = (page - 1) * limit
        items = list(qs.order_by("-updated_at")[start:start + limit])

        results = []
        for p in items:
            rows = list(p.candidates.filter(final_price__gt=0))
            if not rows:
                continue

            final_rows = _filter_and_order(rows)

            cand_serialized = CandidateSerializer(
                [_decorate(r) for r in final_rows], many=True
            ).data
            approved = next(
                (c for c in cand_serialized if c.get("status") == "approved"), None
            )

            results.append(
                {
                    "product": {
                        "id": p.id,
                        "name": p.name,
                        "price": p.price,
                        "site_id": p.site_id,
                        "site_name": p.site.name if p.site else None,
                        "image_url": p.image_url,
                    },
                    "candidates": cand_serialized,
                    "approved_candidate": approved,
                }
            )

        payload = {"count": total, "page": page, "limit": limit, "results": results}
        cache.set(cache_key, payload, LIST_CACHE_TTL)
        return Response(payload)


class PriceReviewSitesAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(list(Site.objects.filter(is_active=True).values("id", "name")))


class PriceReviewCoworkersAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (
            PriceReviewCandidate.objects.filter(source="coworker")
            .values_list("metadata__partner_name", flat=True)
            .distinct()
        )
        return Response([{"name": name} for name in qs if name])
