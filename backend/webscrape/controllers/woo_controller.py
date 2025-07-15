# views/api.py
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ..services.woo_service import process_product_data
import requests

class WooCommerceSyncAPIView(APIView):
    """
    API برای خواندن همه محصولات از ووکامرس و ذخیره آنها در دیتابیس
    """

    def get(self, request):
        url = "https://abzarfani.com/wp-json/wc/v3/products"
        params = {
            "consumer_key": "ck_47265a76b6d8aefae96bddc65254223fdb431074",
            "consumer_secret": "cs_842350296992246fe2305115e177dc69139e1651",
            "per_page": 100,
            "page": 1
        }
        headers = {
            "User-Agent": "Mozilla/5.0"
        }

        all_products = []
        try:
            while True:
                response = requests.get(url, params=params, headers=headers, timeout=30)
                if response.status_code != 200:
                    return Response({"error": f"خطا در دریافت محصولات: {response.status_code}"}, status=status.HTTP_400_BAD_REQUEST)
                products = response.json()
                if not products:
                    break
                all_products.extend(products)
                params["page"] += 1

            saved_count = 0
            for prod_data in all_products:
                product = process_product_data(prod_data, offers_data=[])
                if product:
                    saved_count += 1

            return Response({"message": f"{saved_count} محصول با موفقیت ذخیره شد."})

        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)