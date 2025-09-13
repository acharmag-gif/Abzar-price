from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from ..services.update_product_service import (
    update_and_sync_product_by_id,
    update_and_sync_product,
)


class ProductUpdateSyncByIdAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def put(self, request, id, *args, **kwargs):
        """
        دریافت داده محصول و همگام‌سازی بر اساس id داخلی
        """
        result = update_and_sync_product_by_id(
            product_id=id, data=request.data, user=request.user
        )
        return Response(
            result,
            status=(
                status.HTTP_200_OK
                if result.get("success")
                else status.HTTP_400_BAD_REQUEST
            ),
        )


class ProductUpdateSyncAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def put(self, request, *args, **kwargs):
        """
        دریافت داده محصول و همگام‌سازی بر اساس site_id و woo_id (مسیر قدیمی برای سازگاری)
        """
        result = update_and_sync_product(request.data, user=request.user)
        return Response(
            result,
            status=(
                status.HTTP_200_OK
                if result.get("success")
                else status.HTTP_400_BAD_REQUEST
            ),
        )
