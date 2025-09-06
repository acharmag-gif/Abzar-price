# -*- coding: utf-8 -*-
from __future__ import annotations

from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import status
from django.conf import settings

from ..services.product_service import filter_products, get_filtered_ids
from ..serializers.product_serializers import ProductSerializer
from ..models import Site


class get_filtered_products_controller(APIView):
    pagination_class = PageNumberPagination

    def get(self, request):
        site_id = request.GET.get("site_id")
        if not site_id:
            if not Site.objects.filter(is_reference=True).exists():
                return Response({"detail": "سایت مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)

        filters = request.query_params.dict()
        qs = filter_products(filters)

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
            return Response({
                "count": total, "next": None, "previous": None,
                "results": serializer.data,
                "limited": bool(effective_limit and total > effective_limit),
            })

        paginator = self.pagination_class()
        try:
            page_size = int(request.GET.get("page_size", "20"))
            paginator.page_size = max(1, min(page_size, 100))
        except (TypeError, ValueError):
            paginator.page_size = 20

        page = paginator.paginate_queryset(qs, request)
        serializer = ProductSerializer(page, many=True, context={"request": request})
        return paginator.get_paginated_response(serializer.data)


class get_filtered_product_ids_controller(APIView):
    def get(self, request):
        filters = request.query_params.dict()
        ids = get_filtered_ids(filters, hard_cap=200000)
        count = len(ids)
        cap = 5000
        limited_ids = ids[:cap]
        return Response({
            "count": count,
            "ids": limited_ids,
            "capped": count > cap,
        })
