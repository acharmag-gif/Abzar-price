# -*- coding: utf-8 -*-
from __future__ import annotations

from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import status
from django.conf import settings

from ..services.product_service import filter_products
from ..serializers.product_serializers import ProductSerializer
from ..models import Site


class get_filtered_products_controller(APIView):
    pagination_class = PageNumberPagination

    def get(self, request):
        # وجود سایت مرجع
        if not Site.objects.filter(is_reference=True).exists():
            return Response({"detail": "سایت مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)

        filters = request.query_params.dict()
        qs = filter_products(filters)

        # اگر سرچ داریم: بدون صفحه‌بندی برگردون (با limit اختیاری)
        search = (filters.get("search") or "").strip()
        if search:
            total = qs.count()

            # ?limit=…  (اگر ندی، از FTS_MAX_LIMIT در settings استفاده می‌شه؛ 0 یعنی بدون سقف)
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
            return Response({
                "count": total,
                "next": None,
                "previous": None,
                "results": serializer.data,
                "limited": bool(effective_limit and total > effective_limit),
            })

        # اگر سرچ نداریم: نمایش معمولی با صفحه‌بندی
        paginator = self.pagination_class()
        try:
            page_size = int(request.GET.get("page_size", "20"))
            paginator.page_size = max(1, min(page_size, 100))  # سقف 100
        except (TypeError, ValueError):
            paginator.page_size = 20

        page = paginator.paginate_queryset(qs, request)
        serializer = ProductSerializer(page, many=True, context={"request": request})
        return paginator.get_paginated_response(serializer.data)
