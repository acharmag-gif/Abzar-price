# -*- coding: utf-8 -*-
from __future__ import annotations

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from django.conf import settings

from ..services.product_service import filter_products, get_filtered_ids
from ..serializers.product_serializers import ProductSerializer
from ..models import Site


# -------------------- فیلتر و لیست محصولات --------------------
class FilteredProductsView(APIView):
    pagination_class = PageNumberPagination

    def get(self, request):
        site_id = request.GET.get("site_id")
        if not site_id:
            if not Site.objects.filter(is_reference=True).exists():
                return Response(
                    {"detail": "سایت مرجع یافت نشد."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        filters = request.query_params.dict()
        qs = filter_products(filters)

        # اگر جستجو داشتیم → بدون صفحه‌بندی
        search = (filters.get("search") or "").strip()
        if search:
            try:
                user_limit = int(request.GET.get("limit", "").strip() or 0)
            except Exception:
                user_limit = 0
            env_cap = int(getattr(settings, "FTS_MAX_LIMIT", 200) or 200)
            effective_limit = user_limit or env_cap

            total = qs.count()
            if effective_limit > 0:
                qs = qs[:effective_limit]

            serializer = ProductSerializer(qs, many=True, context={"request": request})
            return Response(
                {
                    "count": total,
                    "next": None,
                    "previous": None,
                    "results": serializer.data,
                    "limited": bool(effective_limit and total > effective_limit),
                }
            )

        # اگر جستجو نداشتیم → صفحه‌بندی معمولی
        paginator = self.pagination_class()
        try:
            page_size = int(request.GET.get("page_size", "20"))
            paginator.page_size = max(1, min(page_size, 100))
        except (TypeError, ValueError):
            paginator.page_size = 20

        page = paginator.paginate_queryset(qs, request)
        serializer = ProductSerializer(page, many=True, context={"request": request})
        return paginator.get_paginated_response(serializer.data)


# -------------------- فقط ID محصولات --------------------
class FilteredProductIdsView(APIView):
    def get(self, request):
        filters = request.query_params.dict()
        ids = get_filtered_ids(filters, hard_cap=200000)
        count = len(ids)
        cap = 5000
        limited_ids = ids[:cap]
        return Response(
            {
                "count": count,
                "ids": limited_ids,
                "capped": count > cap,
            }
        )


# -------------------- محصولات مرجع --------------------
class ReferenceProductsView(APIView):
    def get(self, request):
        filters = request.query_params.dict()

        # اگر search نبود، باید سایت مرجع وجود داشته باشه
        if not (filters.get("search") or "").strip():
            if not Site.objects.filter(is_reference=True).exists():
                return Response(
                    {"detail": "سایت مرجع یافت نشد."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        # اگر search هست ولی reference_only داده نشده → جستجو روی کل دیتابیس
        if (filters.get("search") or "").strip() and "reference_only" not in filters:
            filters["reference_only"] = "0"

        qs = filter_products(filters)

        # حالت جستجو → بدون صفحه‌بندی
        if (filters.get("search") or "").strip():
            total = qs.count()

            def _to_int(v, default=0):
                try:
                    return int(v)
                except Exception:
                    return default

            user_limit = _to_int(request.GET.get("limit", "0"), 0)
            env_cap = int(getattr(settings, "FTS_MAX_LIMIT", 0) or 0)
            effective_limit = user_limit or env_cap or 0
            if effective_limit > 0:
                qs = qs[:effective_limit]

            serializer = ProductSerializer(qs, many=True, context={"request": request})
            return Response(
                {
                    "count": total,
                    "next": None,
                    "previous": None,
                    "results": serializer.data,
                    "limited": bool(effective_limit and total > effective_limit),
                }
            )

        # حالت بدون جستجو → صفحه‌بندی
        paginator = PageNumberPagination()
        try:
            page_size = int(request.GET.get("page_size", "20"))
            paginator.page_size = max(1, min(page_size, 100))
        except (TypeError, ValueError):
            paginator.page_size = 20

        page = paginator.paginate_queryset(qs, request)
        serializer = ProductSerializer(page, many=True, context={"request": request})
        return paginator.get_paginated_response(serializer.data)
