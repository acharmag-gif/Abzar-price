from decimal import Decimal
from django.db import transaction
from ..models import Product, ProductPriceHistory
from ..serializers.product_serializers import ProductUpdateSerializer
from ..utils.woocommerce import update_woo_product
import logging

logger = logging.getLogger(__name__)

def update_and_sync_product(data):
    """
    این سرویس یک محصول را در دیتابیس لوکال به‌روزرسانی کرده و سپس آن را در ووکامرس همگام‌سازی می‌کند.
    """
    # 1. اعتبارسنجی داده‌ها (به صورت partial)
    serializer = ProductUpdateSerializer(data=data, partial=True)
    if not serializer.is_valid():
        return {"success": False, "errors": serializer.errors}

    validated_data = serializer.validated_data

    woo_id = validated_data.get("woo_id")
    site_id = validated_data.get("site_id")

    if not woo_id or not site_id:
        return {"success": False, "error": "فیلدهای site_id و woo_id الزامی هستند."}

    # 2. دریافت محصول و سایت در یک کوئری
    try:
        product = Product.objects.select_related('site').get(site_id=site_id, woo_id=woo_id)
        site = product.site
    except Product.DoesNotExist:
        logger.warning(f"محصول یافت نشد site_id={site_id}, woo_id={woo_id}")
        return {"success": False, "error": "محصول مورد نظر یافت نشد."}

    # 3. تعیین فیلدهای قابل آپدیت
    allowed_fields = [
        "name", "regular_price", "sale_price",
        "stock_status", "stock_quantity",
        "status", "type", "sku"
    ]
    updatable_fields = {k: v for k, v in validated_data.items() if k in allowed_fields}

    if not updatable_fields:
        return {"success": False, "error": "هیچ فیلد قابل به‌روزرسانی‌ای ارسال نشده است."}

    # 4. مدیریت قیمت و ثبت تاریخچه در صورت تغییر
    regular_price_val = updatable_fields.get("regular_price", product.regular_price)
    sale_price_val = updatable_fields.get("sale_price", product.sale_price)

    # اطمینان از اینکه قیمت‌ها به عدد صحیح تبدیل شوند
    regular_price_val = Decimal(str(regular_price_val)).to_integral_value() if regular_price_val is not None else None
    sale_price_val = Decimal(str(sale_price_val)).to_integral_value() if sale_price_val is not None else None

    # تنظیم price برای ووکامرس
    if sale_price_val is not None and sale_price_val < regular_price_val:
        updatable_fields["price"] = sale_price_val
    else:
        updatable_fields["price"] = regular_price_val

    # ثبت تاریخچه قیمت در صورت تغییر
    if Decimal(str(updatable_fields["price"])) != product.price:
        ProductPriceHistory.objects.create(
            product=product,
            price=updatable_fields["price"]
        )

    # 5. به‌روزرسانی در دیتابیس با transaction
    try:
        with transaction.atomic():
            Product.objects.filter(id=product.id).update(**updatable_fields)
        product.refresh_from_db()
    except Exception as e:
        logger.error(f"خطا در آپدیت دیتابیس محصول site={site_id}, woo={woo_id} - {e}")
        return {"success": False, "error": f"خطا در به‌روزرسانی محصول در دیتابیس: {str(e)}"}

    # 6. آماده‌سازی داده برای ووکامرس
    woo_data = {
        "name": product.name,
        "regular_price": str(product.regular_price),
        "sale_price": str(product.sale_price) if product.sale_price is not None else "",
        "stock_status": product.stock_status,
        "stock_quantity": product.stock_quantity,
        "status": product.status,
    }

    if product.type:
        woo_data["type"] = product.type
    if product.sku:
        woo_data["sku"] = product.sku

    # 7. ارسال به ووکامرس
    try:
        woo_response = update_woo_product(site, woo_id, data=woo_data)
        if not woo_response or "error" in woo_response:
            error_detail = woo_response.get("error", "پاسخ نامعتبر از ووکامرس.")
            logger.error(f"خطا در ووکامرس site={site_id}, woo={woo_id}: {error_detail}")
            return {
                "success": False,
                "error": f"خطا در به‌روزرسانی ووکامرس: {error_detail}",
                "woo_response": woo_response
            }

        return {
            "success": True,
            "message": "محصول با موفقیت در دیتابیس و ووکامرس به‌روزرسانی شد.",
            "product_id": product.id
        }

    except Exception as e:
        logger.error(f"استثنا در سینک با ووکامرس site={site_id}, woo={woo_id}: {e}")
        return {"success": False, "error": f"خطا در همگام‌سازی با ووکامرس: {str(e)}"}