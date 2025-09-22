# webscrape/views.py
# -*- coding: utf-8 -*-
from __future__ import annotations
import random

from rest_framework import status, permissions, viewsets
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.decorators import action
from django.db.models import Q, Exists, OuterRef
from django.core.cache import caches

# ============================ Imports ============================
from webscrape.models import (
    CompanyPrice,
    PriceReviewCandidate,
    Product,
    PartnerInventoryList,
    PartnerInventoryItem,
    ReferenceProduct,
)
from webscrape.serializers.price_review_serializers import CandidateSerializer
from webscrape.serializers.ReferenceProductSerializer import ReferenceProductSerializer
from webscrape.serializers.partner_inventory_serializer import (
    PartnerInventoryListSerializer,
    PartnerInventoryItemSerializer,
)
from webscrape.services.ingestion_service import ingest_offer
from webscrape.services.candidate_service import (
    approve_candidate,
    clear_approval,
    enter_pending,
    set_candidate_invalid,
)
from webscrape.services.ingestion_service import ingest_from_partner

cache = caches["default"]
LIST_CACHE_TTL = 60


# ============================ Price Review APIs ============================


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


# --------------------------- Helpers ---------------------------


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


def _decorate_candidate(c):
    md = c.get("metadata") or {}
    extra = {
        "shop": md.get("shop"),
        "list_title": md.get("list_title"),
        "partner_name": md.get("partner_name"),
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
    منطق انتخاب بهینه:
    - coworker: همه (مرتب بر اساس قیمت صعودی)
    - selector: همه (مرتب بر اساس قیمت صعودی)
    - torob: min, max + 2 رندم (غیر صفر)
    - بقیه: 5 ارزان‌ترین (غیر صفر)
    """
    n = len(all_candidates_rows)
    if n == 0:
        return []

    # coworker
    coworker_idx = [i for i, c in enumerate(all_candidates_rows) if _is_coworker(c)]
    if coworker_idx:
        coworker_idx.sort(key=lambda i: int(all_candidates_rows[i]["final_price"] or 0))
        return coworker_idx

    # selector
    selector_idx = [
        i for i, c in enumerate(all_candidates_rows) if _is_selector_candidate(c)
    ]
    if selector_idx:
        selector_idx.sort(key=lambda i: int(all_candidates_rows[i]["final_price"] or 0))
        return selector_idx

    # torob
    torob_idx = [i for i, c in enumerate(all_candidates_rows) if _is_torob(c)]
    nonzero = [
        i for i in torob_idx if int(all_candidates_rows[i]["final_price"] or 0) > 0
    ]
    if nonzero:
        nonzero.sort(key=lambda i: int(all_candidates_rows[i]["final_price"]))
        chosen = [nonzero[0], nonzero[-1]]  # min, max
        pool = nonzero[1:-1]
        random.shuffle(pool)
        chosen.extend(pool[:2])  # 2 random
        return list(dict.fromkeys(chosen))  # unique while preserving order

    # default
    all_idx = list(range(n))
    nz = [i for i in all_idx if int(all_candidates_rows[i]["final_price"] or 0) > 0]
    nz.sort(key=lambda i: int(all_candidates_rows[i]["final_price"]))
    return nz[:5]


# --------------------------- Helpers ---------------------------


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
    منطق انتخاب بهینه:
    - coworker: همه (مرتب بر اساس قیمت صعودی)
    - selector: همه (مرتب بر اساس قیمت صعودی)
    - torob: min, max + 2 رندم (غیر صفر)
    - بقیه: 5 ارزان‌ترین (غیر صفر)
    """
    n = len(all_candidates_rows)
    if n == 0:
        return []

    # coworker
    coworker_idx = [i for i, c in enumerate(all_candidates_rows) if _is_coworker(c)]
    if coworker_idx:
        coworker_idx.sort(key=lambda i: int(all_candidates_rows[i]["final_price"] or 0))
        return coworker_idx

    # selector
    selector_idx = [
        i for i, c in enumerate(all_candidates_rows) if _is_selector_candidate(c)
    ]
    if selector_idx:
        selector_idx.sort(key=lambda i: int(all_candidates_rows[i]["final_price"] or 0))
        return selector_idx

    # torob
    torob_idx = [i for i, c in enumerate(all_candidates_rows) if _is_torob(c)]
    nonzero = [
        i for i in torob_idx if int(all_candidates_rows[i]["final_price"] or 0) > 0
    ]
    if nonzero:
        nonzero.sort(key=lambda i: int(all_candidates_rows[i]["final_price"]))
        chosen = [nonzero[0], nonzero[-1]]  # min, max
        pool = nonzero[1:-1]
        random.shuffle(pool)
        chosen.extend(pool[:2])  # 2 random
        return list(dict.fromkeys(chosen))  # unique while preserving order

    # default
    all_idx = list(range(n))
    nz = [i for i in all_idx if int(all_candidates_rows[i]["final_price"] or 0) > 0]
    nz.sort(key=lambda i: int(all_candidates_rows[i]["final_price"]))
    return nz[:5]


# --------------------------- Views ---------------------------


class CoworkerCandidatesForProductAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, product_id: int):
        include_stats = bool(int(request.query_params.get("include_stats", 0)))

        qs = PriceReviewCandidate.objects.filter(
            product_id=product_id, final_price__gt=0
        ).order_by("-created_at")

        cand_rows = list(
            qs.values(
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
                "created_at",
                "decided_by_id",
            )
        )

        if not cand_rows:
            return Response({"proposals": [], "approved_candidate": None})

        selected_indices = _order_indices_for_product(cand_rows)
        selected_cand_rows = [cand_rows[i] for i in selected_indices]

        for c in selected_cand_rows:
            source = (c["source"] or "").lower()
            if source == "coworker":
                c["source_label"] = "پیشنهاد همکار"
            elif source == "torob":
                c["source_label"] = "پیشنهاد ترب"
            elif source == "selector":
                c["source_label"] = "پیشنهاد سلکتور"
            else:
                c["source_label"] = "پیشنهاد عمومی"
            c["confidence"] = c.get("confidence", 0)
            c["is_outlier"] = c.get("is_outlier", False)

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
        return Response(payload)


class PriceReviewProductsListAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        status_filter = (request.query_params.get("status") or "").strip()
        page = int(request.query_params.get("page", 1))
        limit = int(request.query_params.get("limit", 20))

        valid_cand_subq = PriceReviewCandidate.objects.filter(
            product_id=OuterRef("pk"), final_price__gt=0
        )
        qs = Product.objects.filter(Exists(valid_cand_subq))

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
                    "is_invalid",
                    "decided_at",
                    "decided_by_id",
                )
            )

            selected_indices = _order_indices_for_product(all_cand_rows)
            selected_cand_rows = [
                _decorate_candidate(all_cand_rows[i]) for i in selected_indices
            ]

            approved = next(
                (c for c in selected_cand_rows if c["status"] == "approved"), None
            )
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
                    "candidates": selected_cand_rows,
                    "approved_candidate": approved,
                    "review_status": review_status,
                }
            )

        return Response(
            {"count": total, "page": page, "limit": limit, "results": results}
        )


class PriceReviewSitesAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from webscrape.models import Site

        sites = list(Site.objects.filter(is_active=True).values("id", "name"))
        return Response(sites)


class PriceReviewCoworkersAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        distinct = request.query_params.get("distinct")
        qs = PriceReviewCandidate.objects.select_related("decided_by")

        if distinct:
            qs = (
                qs.exclude(status="pending")
                .order_by("-created_at")
                .distinct("product_id")
            )

        owners = []
        for c in qs:
            if c.decided_by:
                owners.append(
                    {
                        "user_id": c.decided_by.id,
                        "username": c.decided_by.username,
                        "decided_at": c.decided_at,
                    }
                )
        return Response(owners)


# ============================ Partner Inventory APIs ============================


class PartnerInventoryListViewSet(viewsets.ModelViewSet):
    queryset = PartnerInventoryList.objects.all().order_by("-created_at")
    serializer_class = PartnerInventoryListSerializer
    permission_classes = [permissions.IsAuthenticated]

    @action(detail=True, methods=["get"])
    def items(self, request, pk=None):
        items = PartnerInventoryItem.objects.filter(list_id=pk)
        serializer = PartnerInventoryItemSerializer(items, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=["get", "post"], url_path="by-owner")
    def by_owner(self, request):
        user = request.user
        qs = PartnerInventoryList.objects.filter(owner=user)

        if not qs.exists():
            return Response(
                {"ok": False, "error": "لیستی برای این کاربر وجود ندارد"}, status=404
            )

        serializer = self.get_serializer(qs.first())
        return Response(serializer.data)

    @action(detail=False, methods=["get"], url_path="mine")
    def mine(self, request):
        return self.by_owner(request)


class PartnerInventoryItemViewSet(viewsets.ModelViewSet):
    queryset = PartnerInventoryItem.objects.all().order_by("-created_at")
    serializer_class = PartnerInventoryItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = super().get_queryset().filter(list__owner=self.request.user)
        q = self.request.query_params.get("q")
        if q:
            qs = qs.filter(
                Q(reference__name__icontains=q) | Q(reference__sku__icontains=q)
            )
        return qs

    def perform_create(self, serializer):
        item = serializer.save()
        self._sync_candidate(item)

    def perform_update(self, serializer):
        item = serializer.save()
        self._sync_candidate(item)

    def _sync_candidate(self, item: PartnerInventoryItem):
        """
        بعد از ثبت یا ویرایش آیتم همکار → پیشنهاد به سیستم ثبت شود
        """
        base_price = int(item.regular_price or 0)
        final_price = int(item.price or 0)
        
        reference = item.reference
        if not reference:
            return

        product = reference.main_product
        if not product:
            product = (
                reference.related_products.order_by("-updated_at").first()
                if hasattr(reference, "related_products")
                else None
            )

        if not product:
            return

        ingest_offer(
            product_id=product.id,
            source="coworker",
            source_ref=str(item.id),
            base_price=base_price,
            final_price=final_price,
            metadata={
                "partner_id": item.list.owner_id,
                "partner_name": item.list.owner.username if item.list.owner else "",
                "list_id": item.list_id,
                "list_title": item.list.title,
            },
            actor_user_id=item.list.owner_id,
        )

    @action(detail=False, methods=["get"], url_path="stats")
    def stats(self, request):
        list_id = request.query_params.get("list_id")
        if not list_id:
            return Response({"error": "list_id الزامی است"}, status=400)

        qs = PartnerInventoryItem.objects.filter(list_id=list_id).annotate(
            has_company_price=Exists(
                CompanyPrice.objects.filter(
                    product__reference=OuterRef("reference"),
                    is_available=True,
                )
            )
        )

        data = {
            "total": qs.count(),
            "available": qs.filter(is_available=True).count(),
            "with_company_price": qs.filter(has_company_price=True).count(),
            "without_company_price": qs.filter(has_company_price=False).count(),
        }
        return Response(data)


class ReferenceSearchView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        limit = int(request.query_params.get("limit", 20))

        qs = ReferenceProduct.objects.all()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(sku__icontains=q))

        results = qs.order_by("name")[:limit]
        serializer = ReferenceProductSerializer(results, many=True)
        return Response(serializer.data)


class ReferenceSearchIdsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        ids = request.data.get("ids", [])
        if not isinstance(ids, list):
            return Response({"error": "ids باید لیست باشد"}, status=400)

        qs = ReferenceProduct.objects.filter(id__in=ids).order_by("name")
        serializer = ReferenceProductSerializer(qs, many=True)
        return Response(serializer.data)
