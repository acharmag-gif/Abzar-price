from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ..services.woo_sync_by_id_service import sync_single_product_to_woocommerce


class WooCommerceExportAPIView(APIView):
    """
    API برای سینک یک محصول خاص از دیتابیس به ووکامرس با متد PUT
    """

    def put(self, request, product_id):
        try:
            result = sync_single_product_to_woocommerce(product_id)
            if result["success"]:
                return Response(
                    {
                        "message": f"محصول {product_id} با موفقیت به ووکامرس ارسال شد.",
                        "response": result["response"]
                    },
                    status=status.HTTP_200_OK,
                )
            else:
                return Response(
                    {
                        "error": "خطا در ارسال محصول به ووکامرس.",
                        "details": result.get("failed"),
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except Exception as e:
            return Response(
                {"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )