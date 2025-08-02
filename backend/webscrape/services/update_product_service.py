from ..models import Product
from ..models import Site
from ..utils.woocommerce import get_authenticated_woocommerce_client
from django.core.exceptions import ObjectDoesNotExist

def update_product_and_sync_woocommerce(product_id, validated_data):
    try:
        product = Product.objects.get(pk=product_id)
        site_id = validated_data.get("site_id") or product.site_id

        if not site_id:
            return {"success": False, "updated_product": None, "failed": "شناسه سایت مشخص نیست."}

        try:
            site = Site.objects.get(id=site_id, is_active=True)
        except ObjectDoesNotExist:
            return {"success": False, "updated_product": None, "failed": "سایت معتبر یافت نشد."}

        # به‌روزرسانی دیتابیس
        for attr, value in validated_data.items():
            if attr != "site_id":
                setattr(product, attr, value)
        product.site = site
        product.save()

        # آماده‌سازی اطلاعات برای ووکامرس
        woo_id = product.woo_id
        if not woo_id:
            return {"success": False, "updated_product": product, "failed": "شناسه ووکامرس (woo_id) موجود نیست."}

        # کلاینت احراز شده ووکامرس
        wcapi = get_authenticated_woocommerce_client(site)

        # داده‌های ارسالی به ووکامرس
        data = {
            "name": product.name,
            "regular_price": str(product.regular_price or "0"),
            "sale_price": str(product.sale_price or ""),
            "stock_quantity": product.stock_quantity,
            "stock_status": product.stock_status,
            "status": product.status,
            "images": [{"src": product.image_url}] if product.image_url else [],
        }

        response = wcapi.put(f"products/{woo_id}", data).json()

        # بررسی پاسخ ووکامرس
        if "id" in response:
            return {"success": True, "updated_product": product, "response": response}
        else:
            return {"success": False, "updated_product": product, "failed": response}

    except Exception as e:
        return {"success": False, "updated_product": None, "failed": str(e)}
