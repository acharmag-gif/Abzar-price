# -*- coding: utf-8 -*-
from __future__ import annotations

from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.conf import settings

from ..services.product_service import filter_products
from ..serializers.product_serializers import ProductSerializer
from ..models import Site


@api_view(["GET"])
def get_reference_products_controller(request):
    # اگر فقط داده‌های مرجع می‌خوای (بدون search)، مثل قبل چک کن
    if not (request.GET.get("search") or "").strip():
        if not Site.objects.filter(is_reference=True).exists():
            return Response({"detail": "سایت مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)

    # تبدیل کوئری‌ها به dict
    filters = request.query_params.dict()

    # اگر search داریم، پیش‌فرضِ جستجو روی کل دیتابیس باشد (مگر اینکه reference_only=1 بدهند)
    if (filters.get("search") or "").strip() and "reference_only" not in filters:
        filters["reference_only"] = "0"

    qs = filter_products(filters)

    # حالت جستجو: بدون صفحه‌بندی
    if (filters.get("search") or "").strip():
        total = qs.count()

        # محدودکنندهٔ اختیاری
        def _to_int(v, default=0):
            try:
                return int(v)
            except Exception:
                return default

        user_limit = _to_int(request.GET.get("limit", "0"), 0)
        env_cap = int(getattr(settings, "FTS_MAX_LIMIT", 0) or 0)  # ۰ یعنی بدون سقف
        effective_limit = user_limit or env_cap or 0
        if effective_limit > 0:
            qs = qs[:effective_limit]

        serializer = ProductSerializer(qs, many=True, context={"request": request})
        return Response({
            "count": total,
            "next": None,
            "previous": None,
            "results": serializer.data,
            "limited": bool(effective_limit and total > effective_limit),
        })

    # حالت بدون جستجو: صفحه‌بندی مثل قبل
    paginator = PageNumberPagination()
    try:
        page_size = int(request.GET.get("page_size", "20"))
        paginator.page_size = max(1, min(page_size, 100))
    except (TypeError, ValueError):
        paginator.page_size = 20

    page = paginator.paginate_queryset(qs, request)
    serializer = ProductSerializer(page, many=True, context={"request": request})
    return paginator.get_paginated_response(serializer.data)
