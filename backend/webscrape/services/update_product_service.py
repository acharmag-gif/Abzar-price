from decimal import Decimal
from django.db import transaction
from ..models import Product, ProductPriceHistory
from ..serializers.product_serializers import ProductUpdateSerializer, ProductSerializer
from ..utils.woocommerce import update_woo_product
import logging

logger = logging.getLogger(__name__)

def update_and_sync_product(data):
    """
    به‌روزرسانی محصول در دیتابیس لوکال و همگام‌سازی با ووکامرس.
    """
    # تبدیل regular_price به عدد صحیح در صورت وجود
    if "regular_price" in data and data["regular_price"] is not None:
        data["regular_price"] = Decimal(str(data["regular_price"])).quantize(Decimal('1'))

    # اعتبارسنجی داده‌ها با سریالایزر
    serializer = ProductUpdateSerializer(data=data, partial=True)
    if not serializer.is_valid():
        logger.error(f"خطای اعتبارسنجی: {serializer.errors}")
        return {"success": False, "errors": serializer.errors}

    validated_data = serializer.validated_data
    woo_id = validated_data.get("woo_id")
    site_id = validated_data.get("site_id")

    if not woo_id or not site_id:
        return {"success": False, "error": "فیلدهای site_id و woo_id الزامی هستند."}

    # دریافت محصول و سایت
    try:
        product = Product.objects.select_related('site').get(site_id=site_id, woo_id=woo_id)
        site = product.site
    except Product.DoesNotExist:
        logger.warning(f"محصول یافت نشد: site_id={site_id}, woo_id={woo_id}")
        return {"success": False, "error": "محصول مورد نظر یافت نشد."}

    # بررسی فعال بودن سایت
    if not site.is_active:
        logger.warning(f"سایت {site_id} غیرفعال است، همگام‌سازی با ووکامرس انجام نشد.")
        return {"success": False, "error": "سایت غیرفعال است."}

    # ثبت تاریخچه قیمت در صورت تغییر
    new_price = validated_data.get("regular_price", product.regular_price)
    if new_price != product.regular_price:
        ProductPriceHistory.objects.create(
            product=product,
            price=Decimal(str(new_price))
        )

    # به‌روزرسانی محصول با سریالایزر
    try:
        with transaction.atomic():
            serializer = ProductUpdateSerializer(instance=product, data=data, partial=True)
            if serializer.is_valid():
                updated_product = serializer.save()  # این متد calculate_prices و save مدل Product رو فراخوانی می‌کنه
            else:
                logger.error(f"خطای اعتبارسنجی در به‌روزرسانی: {serializer.errors}")
                return {"success": False, "errors": serializer.errors}
    except Exception as e:
        logger.error(f"خطا در به‌روزرسانی محصول در دیتابیس: site={site_id}, woo={woo_id}, error={e}")
        return {"success": False, "error": f"خطا در به‌روزرسانی محصول: {str(e)}"}

    # آماده‌سازی داده برای ووکامرس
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

    # لاگ اطلاعات ارسالی به ووکامرس
    logger.info(f"داده‌های ارسالی به ووکامرس برای محصول {product.id}: {woo_data}")

    # ارسال به ووکامرس
    try:
        woo_response = update_woo_product(site, woo_id, data=woo_data)
        if not woo_response or "error" in woo_response:
            error_detail = woo_response.get("error", "پاسخ نامعتبر از ووکامرس")
            logger.error(f"خطا در همگام‌سازی با ووکامرس: site={site_id}, woo={woo_id}, error={error_detail}")
            return {
                "success": False,
                "error": f"خطا در همگام‌سازی با ووکامرس: {error_detail}",
                "woo_response": woo_response
            }

        # سریالایز کردن محصول به‌روز شده برای پاسخ
        product.refresh_from_db()
        product_serializer = ProductSerializer(product)
        return {
            "success": True,
            "message": "محصول با موفقیت در دیتابیس و ووکامرس به‌روزرسانی شد.",
            "product_id": product.id,
            "product": product_serializer.data
        }

    except Exception as e:
        logger.error(f"استثنا در همگام‌سازی با ووکامرس: site={site_id}, woo={woo_id}, error={e}")
        return {"success": False, "error": f"خطا در همگام‌سازی با ووکامرس: {str(e)}"}