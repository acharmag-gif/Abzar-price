from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.db import transaction
from ..models import Site, ReferenceProduct
from ..services.woo_service import process_product_data
import requests


class WooCommerceSyncAPIView(APIView):
    def get(self, request):
        site_id = request.query_params.get("site_id")
        if not site_id:
            return Response(
                {"error": "پارامتر site_id الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            site = Site.objects.get(id=site_id)
        except Site.DoesNotExist:
            return Response(
                {"error": "سایت با این شناسه یافت نشد."},
                status=status.HTTP_404_NOT_FOUND,
            )

        total_saved = 0
        errors = []

        url = f"{site.get_api_base_url()}/products"
        params = {
            "consumer_key": site.consumer_key,
            "consumer_secret": site.consumer_secret,
            "per_page": 100,
            "page": 1,
        }

        headers = {"User-Agent": "Mozilla/5.0"}

        all_products = []

        try:
            # دریافت همه محصولات از WooCommerce
            while True:
                response = requests.get(url, params=params, headers=headers, timeout=30)
                if response.status_code != 200:
                    errors.append(
                        f"خطا در دریافت محصولات از سایت {site.name}: {response.status_code}"
                    )
                    break

                products = response.json()
                if not products:
                    break

                all_products.extend(products)
                params["page"] += 1

            saved_products = []

            # استفاده از transaction برای اطمینان از یکپارچگی عملیات
            with transaction.atomic():
                for prod_data in all_products:
                    product = process_product_data(prod_data, offers_data=[], site=site)
                    if product:
                        # اینجا save میکنیم تا calculate_prices اجرا بشه و درصد تخفیف ذخیره بشه
                        product.save()
                        saved_products.append(product)

            total_saved = len(saved_products)

            # اگر سایت مرجع است، ReferenceProduct ها را هم بروزرسانی کن
            if site.is_reference:
                skus = [p.sku for p in saved_products if p.sku]

                # پاک‌سازی ReferenceProductهایی که دیگر وجود ندارند
                ReferenceProduct.objects.filter(main_product__site=site).exclude(
                    sku__in=skus
                ).delete()

                seen_skus = set()
                for product in saved_products:
                    if not product.sku or product.sku in seen_skus:
                        continue
                    seen_skus.add(product.sku)

                    ReferenceProduct.objects.update_or_create(
                        sku=product.sku,
                        defaults={
                            "name": product.name,
                            "main_product": product,
                        },
                    )

        except Exception as e:
            errors.append(f"خطا در پردازش سایت {site.name}: {str(e)}")

        response_data = {
            "message": f"مجموعاً {total_saved} محصول از سایت {site.name} ذخیره شد."
        }
        if errors:
            response_data["errors"] = errors

        return Response(response_data)
