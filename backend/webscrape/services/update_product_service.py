# webscrape/services/product_update_service.py

from decimal import Decimal
from django.db import transaction
from django.db.models import F
from ..models import Product, Site, ProductPriceHistory
from ..serializers.product_serializers import ProductUpdateSerializer
from ..utils.woocommerce import update_woo_product
import logging

logger = logging.getLogger(__name__)

def update_and_sync_product(data):
    """
    این سرویس یک محصول را در دیتابیس لوکال به‌روزرسانی کرده و سپس آن را در ووکامرس همگام‌سازی می‌کند.
    :param data: داده‌های JSON شامل جزئیات محصول و site_id
    :return: یک دیکشنری حاوی وضعیت عملیات
    """
    # 1. اعتبارسنجی داده‌ها
    serializer = ProductUpdateSerializer(data=data)
    if not serializer.is_valid():
        return {"success": False, "errors": serializer.errors}

    validated_data = serializer.validated_data
    woo_id = validated_data.get("woo_id")
    site_id = validated_data.get("site_id")

    # 2. دریافت محصول و سایت در یک کوئری
    try:
        product = Product.objects.select_related('site').get(
            site_id=site_id, woo_id=woo_id
        )
        site = product.site
    except Product.DoesNotExist:
        return {"success": False, "error": "محصول مورد نظر یافت نشد."}

    # 3. به‌روزرسانی محصول در دیتابیس لوکال (به صورت بهینه)
    # با استفاده از .update() از کوئری‌های اضافی جلوگیری می‌کنیم
    try:
        updatable_fields = validated_data.copy()
        updatable_fields.pop("woo_id", None)
        updatable_fields.pop("site_id", None)

        if not updatable_fields:
            return {"success": False, "error": "داده‌ای برای به‌روزرسانی وجود ندارد."}

        # مدیریت قیمت‌های regular و sale
        # اگر هر دو فیلد در داده‌ها باشند، قیمت اصلی را محاسبه می‌کنیم
        if "regular_price" in updatable_fields or "sale_price" in updatable_fields:
            
            # برای جلوگیری از خطاهای احتمالی، از F() expressions استفاده می‌کنیم
            regular_price_val = updatable_fields.get("regular_price", product.regular_price)
            sale_price_val = updatable_fields.get("sale_price", product.sale_price)

            if sale_price_val is not None:
                 updatable_fields["price"] = sale_price_val
            else:
                 updatable_fields["price"] = regular_price_val
                 
            # اگر قیمت تغییر کرده باشد، سابقه قیمت را اضافه می‌کنیم
            if Decimal(str(updatable_fields["price"])) != product.price:
                ProductPriceHistory.objects.create(
                    product=product, price=updatable_fields["price"]
                )
        
        # استفاده از transaction.atomic برای اطمینان از یکپارچگی عملیات
        with transaction.atomic():
            Product.objects.filter(id=product.id).update(**updatable_fields)
            
        # رفرش کردن آبجکت product برای اطمینان از اینکه آخرین مقادیر را دارد
        product.refresh_from_db()
        

    except Exception as e:
        logger.error(f"Failed to update local product {woo_id} on site {site_id}: {e}")
        return {"success": False, "error": f"خطا در به‌روزرسانی محصول در دیتابیس: {str(e)}"}

    # 4. آماده‌سازی داده‌ها برای ارسال به ووکامرس
    woo_data = {
        "name": product.name,
        "regular_price": str(product.regular_price),
        "sale_price": str(product.sale_price) if product.sale_price is not None else None,
        "stock_status": product.stock_status,
        "stock_quantity": product.stock_quantity,
        "status": product.status,
    }
    
    # فیلدهای type و sku ممکن است در محصول شما وجود نداشته باشند یا تغییر نکنند
    # بهتر است فقط فیلدهای موجود را ارسال کنید
    if product.type:
        woo_data["type"] = product.type
    if product.sku:
        woo_data["sku"] = product.sku

    # 5. ارسال درخواست به‌روزرسانی به ووکامرس
    try:
        woo_response = update_woo_product(site, woo_id, data=woo_data)
        if "error" in woo_response:
            logger.error(f"WooCommerce API returned an error: {woo_response['error']}")
            return {"success": False, "error": f"خطا در به‌روزرسانی ووکامرس: {woo_response['error']}", "woo_response": woo_response}
        
        return {"success": True, "message": "محصول با موفقیت در دیتابیس و ووکامرس به‌روزرسانی شد.", "product_id": product.id}

    except Exception as e:
        logger.error(f"Failed to sync product {woo_id} with WooCommerce: {e}")
        return {"success": False, "error": f"خطا در همگام‌سازی با ووکامرس: {str(e)}"}