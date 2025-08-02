from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ..models import Site
from ..services.woo_service import process_product_data
import requests

class WooCommerceSyncAPIView(APIView):
    """
    API برای خواندن همه محصولات از ووکامرس سایت مشخص شده توسط site_id و ذخیره آنها در دیتابیس
    """
    def get(self, request):
        site_id = request.query_params.get("site_id")
        if not site_id:
            return Response({"error": "پارامتر site_id الزامی است."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            site = Site.objects.get(id=site_id)
        except Site.DoesNotExist:
            return Response({"error": "سایت با این شناسه یافت نشد."}, status=status.HTTP_404_NOT_FOUND)

        total_saved = 0
        errors = []

        url = f"{site.get_api_base_url()}/products"
        params = {
            "consumer_key": site.consumer_key,
            "consumer_secret": site.consumer_secret,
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
                    errors.append(f"خطا در دریافت محصولات از سایت {site.name}: {response.status_code}")
                    break

                products = response.json()
                if not products:
                    break

                all_products.extend(products)
                params["page"] += 1

            saved_count = 0
            for prod_data in all_products:
                product = process_product_data(prod_data, offers_data=[], site=site)
                if product:
                    saved_count += 1

            total_saved += saved_count

        except Exception as e:
            errors.append(f"خطا در پردازش سایت {site.name}: {str(e)}")

        response_data = {
            "message": f"مجموعاً {total_saved} محصول از سایت {site.name} ذخیره شد."
        }
        if errors:
            response_data["errors"] = errors

        return Response(response_data)