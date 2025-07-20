from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.shortcuts import get_object_or_404
from ..models.product_models import Product
from ..serializers.product_serializers import ProductUpdateSerializer
from ..services.update_product_service import update_product_and_sync_woocommerce

class ProductUpdateAndSyncAPIView(APIView):
    """
    API برای به‌روزرسانی محصول در دیتابیس محلی و سینک با ووکامرس
    """
    def put(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        serializer = ProductUpdateSerializer(data=request.data)
        if serializer.is_valid():
            result = update_product_and_sync_woocommerce(pk, serializer.validated_data)
            if result["success"]:
                return Response(
                    {
                        "message": f"محصول {pk} با موفقیت در دیتابیس و ووکامرس به‌روزرسانی شد.",
                        "updated_product": result["updated_product"],
                        "response": result["response"],
                    },
                    status=status.HTTP_200_OK,
                )
            else:
                return Response(
                    {
                        "message": "محصول در دیتابیس به‌روزرسانی شد اما خطایی در سینک با ووکامرس رخ داد.",
                        "updated_product": result["updated_product"],
                        "error": result["failed"],
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        return Response(
            {"error": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    def patch(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        serializer = ProductUpdateSerializer(data=request.data, partial=True)
        if serializer.is_valid():
            result = update_product_and_sync_woocommerce(pk, serializer.validated_data)
            if result["success"]:
                return Response(
                    {
                        "message": f"محصول {pk} با موفقیت در دیتابیس و ووکامرس به‌روزرسانی شد.",
                        "updated_product": result["updated_product"],
                        "response": result["response"],
                    },
                    status=status.HTTP_200_OK,
                )
            else:
                return Response(
                    {
                        "message": "محصول در دیتابیس به‌روزرسانی شد اما خطایی در سینک با ووکامرس رخ داد.",
                        "updated_product": result["updated_product"],
                        "error": result["failed"],
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        return Response(
            {"error": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )