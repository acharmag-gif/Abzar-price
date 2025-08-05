# webscrape/controllers/product_controller.py
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from ..services.update_product_service import update_and_sync_product

class ProductUpdateSyncAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def put(self, request, *args, **kwargs):
        """
        دریافت داده‌های محصول، ذخیره در دیتابیس و به‌روزرسانی در ووکامرس.
        """
        data = request.data
        result = update_and_sync_product(data)
        
        if result["success"]:
            return Response(result, status=status.HTTP_200_OK)
        else:
            return Response(result, status=status.HTTP_400_BAD_REQUEST)