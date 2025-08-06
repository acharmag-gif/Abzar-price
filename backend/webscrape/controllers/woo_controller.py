# your_project/your_app/views/woocommerce_sync.py

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.db import transaction # اضافه کردن import
from ..models import Site, ReferenceProduct
from ..services.woo_service import process_product_data
import requests


class WooCommerceSyncAPIView(APIView):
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

            saved_products = []

            # استفاده از transaction برای اطمینان از یکپارچگی کل عملیات
            with transaction.atomic():
                for prod_data in all_products:
                    product = process_product_data(prod_data, offers_data=[], site=site)
                    if product:
                        saved_products.append(product)

            total_saved = len(saved_products)

            # اگر سایت مرجع است: پاک‌سازی و ایجاد ReferenceProduct جدید
            # توجه: این بخش تنها برای سایت‌های مرجع است و تغییر نمی‌کند.
            if site.is_reference:
                # حذف ReferenceProductهایی که sku آن‌ها در محصولات ذخیره شده وجود دارد
                skus = [p.sku for p in saved_products if p.sku]
                # ابتدا ReferenceProduct هایی که دیگر در سایت مرجع نیستند را حذف می‌کنیم
                ReferenceProduct.objects.filter(main_product__site=site).exclude(sku__in=skus).delete()
                
                # سپس ReferenceProduct های جدید را ایجاد یا به‌روزرسانی می‌کنیم
                new_refs = []
                seen_skus = set()
                for product in saved_products:
                    if not product.sku or product.sku in seen_skus:
                        continue
                    seen_skus.add(product.sku)
                    
                    # اگر ReferenceProduct با این sku وجود دارد، آن را به‌روزرسانی می‌کنیم
                    # اگر نه، یک مورد جدید می‌سازیم.
                    ref_prod, created = ReferenceProduct.objects.update_or_create(
                        sku=product.sku,
                        defaults={
                            'name': product.name,
                            'main_product': product
                        }
                    )


        except Exception as e:
            errors.append(f"خطا در پردازش سایت {site.name}: {str(e)}")

        response_data = {
            "message": f"مجموعاً {total_saved} محصول از سایت {site.name} ذخیره شد."
        }
        if errors:
            response_data["errors"] = errors

        return Response(response_data)