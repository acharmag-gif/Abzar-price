# -*- coding: utf-8 -*-
from __future__ import annotations

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from webscrape.services.product_price_service import (
    update_and_sync_product_by_id,
    update_and_sync_product,  # alias
    bulk_update_and_sync_products,
)


class ProductUpdateSyncByIdAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def put(self, request, id, *args, **kwargs):
        """
        دریافت داده محصول و همگام‌سازی بر اساس id داخلی
        """
        result = update_and_sync_product_by_id(
            product_id=id,
            data=request.data,
            actor_user_id=request.user.id,
        )
        return Response(
            result,
            status=(
                status.HTTP_200_OK if result.get("ok") else status.HTTP_400_BAD_REQUEST
            ),
        )


class ProductUpdateSyncAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def put(self, request, *args, **kwargs):
        """
        مسیر قدیمی برای سازگاری
        """
        result = update_and_sync_product(
            product_id=request.data.get("product_id"),
            data=request.data,
            actor_user_id=request.user.id,
        )
        return Response(
            result,
            status=(
                status.HTTP_200_OK if result.get("ok") else status.HTTP_400_BAD_REQUEST
            ),
        )


class BulkProductUpdateSyncAPIView(APIView):
    """
    آپدیت و سینک گروهی محصولات
    ورودی:
    {
      "product_ids": [1, 2, 3],
      "data": { "regular_price": 1000, "discount_percent": 10, ... }
    }
    """

    permission_classes = [IsAuthenticated]

    def put(self, request, *args, **kwargs):
        product_ids = request.data.get("product_ids") or []
        data = request.data.get("data") or {}

        if not product_ids or not isinstance(product_ids, list):
            return Response(
                {"ok": False, "error": "product_ids list required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        result = bulk_update_and_sync_products(
            product_ids=product_ids,
            data=data,
            actor_user_id=request.user.id,
        )
        return Response(
            result,
            status=(
                status.HTTP_200_OK if result.get("ok") else status.HTTP_400_BAD_REQUEST
            ),
        )
