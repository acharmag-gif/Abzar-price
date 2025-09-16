# views.py
# -*- coding: utf-8 -*-
from __future__ import annotations
import random

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from django.db.models import Q, Exists, OuterRef
from django.core.cache import caches

from webscrape.serializers.price_review_serializers import CandidateSerializer
from webscrape.models import PriceReviewCandidate, Product
from webscrape.services.price_review_service import (
    approve_candidate,
    clear_approval,
    enter_pending,
    set_candidate_invalid,
)

cache = caches["default"]
LIST_CACHE_TTL = 60


# --------------------------- Approve / Clear / Pending ---------------------------
class ApproveCandidateAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, candidate_id: int):
        res = approve_candidate(candidate_id, actor_user_id=request.user.id)
        if not res.get("ok"):
            return Response(res, status=status.HTTP_400_BAD_REQUEST)
        return Response(res)


class ClearApprovalAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        res = clear_approval(product_id, actor_user_id=request.user.id)
        if not res.get("ok"):
            return Response(res, status=status.HTTP_400_BAD_REQUEST)
        return Response(res)


class EnterPendingAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        res = enter_pending(product_id, actor_user_id=request.user.id)
        if not res.get("ok"):
            return Response(res, status=status.HTTP_400_BAD_REQUEST)
        return Response(res)


# --------------------------- Mark invalid / valid ---------------------------
class InvalidateCandidateAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, candidate_id: int):
        res = set_candidate_invalid(candidate_id, True, actor_user_id=request.user.id)
        if not res.get("ok"):
            return Response(res, status=status.HTTP_400_BAD_REQUEST)
        return Response(res)


class ValidateCandidateAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, candidate_id: int):
        res = set_candidate_invalid(candidate_id, False, actor_user_id=request.user.id)
        if not res.get("ok"):
            return Response(res, status=status.HTTP_400_BAD_REQUEST)
        return Response(res)


# --------------------------- Listing Helpers ---------------------------
def _is_selector_candidate(row) -> bool:
    md = row.get("metadata") or {}
    return bool(md.get("has_selector") or md.get("selector_id"))


def _is_torob(row) -> bool:
    if (row.get("source") or "").lower() in ("torob", "scraper_torob"):
        return True
    md = row.get("metadata") or {}
    return (md.get("provider") or "").lower() == "torob"


def _is_coworker(row) -> bool:
    return (row.get("source") or "").lower() == "coworker"
    return (row.get("source") or "").lower() == "coworker"


def _decorate_candidate(c):
    md = c.get("metadata") or {}
    extra = {
        "shop": md.get("shop"),
        "list_title": md.get("list_title"),
        "is_our_site": bool(md.get("is_our_site")),
        "has_selector": bool(md.get("has_selector") or md.get("selector_id")),
        "selector_id": md.get("selector_id"),
        "provider": md.get("provider"),
    }
    c["extra"] = extra
    c["is_from_selector"] = extra["has_selector"]
    c["is_our_site"] = extra["is_our_site"]
    return c


def _order_indices_for_product(all_candidates_rows):
    """
    منطق انتخاب بهینه بر اساس درخواست:
    - coworker: همه (به ترتیب قیمت صعودی)
    - selector: همه (به ترتیب قیمت صعودی)
    - torob: min, max + 2 رندم (غیر صفر)
    - بقیه: 5 ارزان‌ترین (غیر صفر)
    """
    n = len(all_candidates_rows)
    if n == 0:
        return []

    # coworker: همه
    coworker_idx = [i for i, c in enumerate(all_candidates_rows) if _is_coworker(c)]
    if coworker_idx:
        coworker_idx.sort(key=lambda i: int(all_candidates_rows[i]["final_price"] or 0))
        return coworker_idx

    # selector: همه
    selector_idx = [
        i for i, c in enumerate(all_candidates_rows) if _is_selector_candidate(c)
    ]
    if selector_idx:
        selector_idx.sort(key=lambda i: int(all_candidates_rows[i]["final_price"] or 0))
        return selector_idx

    # torob: min, max + 2 رندم (غیر صفر)
    torob_idx = [i for i, c in enumerate(all_candidates_rows) if _is_torob(c)]
    nonzero = [
        i for i in torob_idx if int(all_candidates_rows[i]["final_price"] or 0) > 0
    ]
    if nonzero:
        nonzero.sort(key=lambda i: int(all_candidates_rows[i]["final_price"]))
        chosen = [nonzero[0], nonzero[-1]]  # min, max
        pool = nonzero[1:-1]
        random.shuffle(pool)
        for i in pool[:2]:  # 2 رندم
            chosen.append(i)
        # unique
        seen, out = set(), []
        for i in chosen:
            if i not in seen:
                out.append(i)
                seen.add(i)
        return out

    # دیفالت: 5 ارزان (غیر صفر)
    all_idx = list(range(n))
    nz = [i for i in all_idx if int(all_candidates_rows[i]["final_price"] or 0) > 0]
    nz.sort(key=lambda i: int(all_candidates_rows[i]["final_price"]))
    return nz[:5]


class CoworkerCandidatesForProductAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, product_id: int):
        order = request.query_params.get("order", "newest")
        include_stats = bool(int(request.query_params.get("include_stats", 0)))

        qs = PriceReviewCandidate.objects.filter(
            product_id=product_id, final_price__gt=0
        )

        # 🔹 اینجا order_by جداست و داخل values نمیره
        qs = qs.order_by("-created_at")

        cand_rows = list(
            qs.values(
                "id",
                "source",
                "source_ref",
                "base_price",
                "final_price",
                "status",
                "metadata",
                "created_at",
            )
        )

        cand_rows = list(
            qs.order_by("created_at").values(
                "id",
                "source",
                "source_ref",
                "base_price",
                "final_price",
                "status",
                "decided_at",
                "is_invalid",
                "expires_at",
                "metadata",
                "created_at",  # ✅ فقط created_at
            )
        )

        if not cand_rows:
            return Response(
                {"proposals": [], "approved_candidate": None}, status=status.HTTP_200_OK
            )

        # انتخاب بهینه با _order_indices_for_product
        selected_indices = _order_indices_for_product(cand_rows)
        selected_cand_rows = [cand_rows[i] for i in selected_indices]

        # derive source_label و فیلدهای اختیاری
        for c in selected_cand_rows:
            source = c["source"].lower()
            if source == "coworker":
                c["source_label"] = "پیشنهاد همکار"
            elif source == "torob":
                c["source_label"] = "پیشنهاد ترب"
            elif source == "scraper":
                c["source_label"] = "پیشنهاد اسکرپر"
            else:
                c["source_label"] = "پیشنهاد عمومی"
            c["confidence"] = c.get("confidence", 0)
            c["is_outlier"] = c.get("is_outlier", False)

        # Decorate
        decorated_cands = [_decorate_candidate(c) for c in selected_cand_rows]

        serializer = CandidateSerializer(decorated_cands, many=True)

        stats = {}
        if include_stats:
            stats = {
                "total_selected": len(selected_cand_rows),
                "total_all": len(cand_rows),
                "approved": len(
                    [c for c in selected_cand_rows if c["status"] == "approved"]
                ),
                "pending": len(
                    [c for c in selected_cand_rows if c["status"] == "pending"]
                ),
            }

        payload = {
            "proposals": serializer.data,
            "approved_candidate": next(
                (c for c in decorated_cands if c["status"] == "approved"), None
            ),
            **stats,
        }

        cache_key = f"pr:candidates:{product_id}:{order}"
        cache.set(cache_key, payload, 60)

        return Response(payload)


# --------------------------- Listing API ---------------------------
class PriceReviewProductsListAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        status_filter = (request.query_params.get("status") or "").strip()
        page = int(request.query_params.get("page", 1))
        limit = int(request.query_params.get("limit", 20))

        cache_key = f"pr:list:q={q}:status={status_filter}:page={page}:limit={limit}:filtered"  # جدید: کلید کش آپدیت شده برای فیلتر
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)

        # فقط محصولاتی که کاندید معتبر (final_price > 0) دارن
        valid_cand_subq = PriceReviewCandidate.objects.filter(
            product_id=OuterRef("pk"), final_price__gt=0
        )

        qs = Product.objects.select_related("site").filter(Exists(valid_cand_subq))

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

        total = qs.distinct().count()
        start = (page - 1) * limit
        products = list(qs.order_by("-updated_at").distinct()[start : start + limit])

        results = []
        for p in products:
            # همه‌ی کاندیدهای این محصول (اما فیلتر نشده)
            all_cand_rows = list(
                p.candidates.all()
                .order_by("-created_at")
                .values(
                    "id",
                    "source",
                    "source_ref",
                    "base_price",
                    "final_price",
                    "status",
                    "expires_at",
                    "metadata",
                    "created_at",
                    "is_invalid",  # ✅ درست
                    "decided_at",
                    "decided_by_id",
                )
            )

            # جدید: انتخاب فقط کاندیدهای منتخب بر اساس اولویت (coworker اول)
            selected_indices = _order_indices_for_product(all_cand_rows)
            selected_cand_rows = [all_cand_rows[i] for i in selected_indices]
            # دکوریت کردن
            selected_cand_rows = [_decorate_candidate(c) for c in selected_cand_rows]

            approved = next(
                (c for c in selected_cand_rows if c["status"] == "approved"), None
            )  # فقط از منتخب‌ها
            review_status = "approved" if approved else "pending"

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
                    "candidates": selected_cand_rows,  # جدید: فقط منتخب‌ها (coworker اولویت)
                    "approved_candidate": approved,
                    "review_status": review_status,
                }
            )

        payload = {"count": total, "page": page, "limit": limit, "results": results}
        cache.set(cache_key, payload, LIST_CACHE_TTL)
        return Response(payload)


class PriceReviewSitesAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from webscrape.models import Site

        cache_key = "pr:sites"
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)
        sites = list(Site.objects.filter(is_active=True).values("id", "name"))
        cache.set(cache_key, sites, 600)
        return Response(sites)


class PriceReviewCoworkersAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        distinct = request.query_params.get("distinct")
        qs = PriceReviewCandidate.objects.all()
        if distinct:
            qs = (
                qs.exclude(status="pending")
                .order_by("-created_at")
                .distinct("product_id")
            )
        owners = []  # چون دیگه decided_by نداریم
        return Response(owners)
