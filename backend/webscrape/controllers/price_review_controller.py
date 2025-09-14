# -*- coding: utf-8 -*-
from __future__ import annotations
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from webscrape.models import PriceReviewCandidate, Product
from webscrape.services.price_review_service import (
    approve_candidate,
    clear_approval,
    enter_pending,
)


class ApproveCandidateAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, candidate_id: int):
        res = approve_candidate(candidate_id, actor_user_id=request.user.id)
        if not res.get("ok"):
            return Response(res, status=status.HTTP_400_BAD_REQUEST)
        return Response(res)


class PriceReviewProductsListAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        q = request.query_params.get("q")
        status_filter = request.query_params.get("status")
        page = int(request.query_params.get("page", 1))
        limit = int(request.query_params.get("limit", 20))

        qs = Product.objects.all().select_related("site").prefetch_related("candidates")

        if status_filter == "approved":
            qs = qs.filter(candidates__status="approved")
        elif status_filter == "pending":
            qs = qs.exclude(candidates__status="approved")
        # "rejected" و "all" رو فعلاً میشه ساده نگه داشت

        total = qs.count()
        start = (page - 1) * limit
        items = []
        for p in qs[start : start + limit]:
            candidates = list(p.candidates.all().values())
            approved = next((c for c in candidates if c["status"] == "approved"), None)
            items.append(
                {
                    "product": {
                        "id": p.id,
                        "name": p.name,
                        "price": p.price,
                        "site_id": p.site_id,
                        "site_name": p.site.name if p.site else None,
                        "image_url": p.image_url,
                    },
                    "candidates": candidates,
                    "approved_candidate": approved,
                    "review_status": approved and "approved" or "pending",
                }
            )

        return Response(
            {"count": total, "page": page, "limit": limit, "results": items}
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
            qs = qs.exclude(decided_by=None).distinct("decided_by")
        owners = []
        for c in qs:
            if c.decided_by:
                owners.append(
                    {"user_id": c.decided_by.id, "username": c.decided_by.username}
                )
        return Response(owners)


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
