from django.db.models.signals import post_save
from django.dispatch import receiver
from decimal import Decimal
import logging
from .models import CompanyPrice, Product
from .services.update_product_service import update_and_sync_product

logger = logging.getLogger(__name__)

@receiver(post_save, sender=CompanyPrice)
def update_product_on_company_price_change(sender, instance, created, **kwargs):
    """
    وقتی یک CompanyPrice ذخیره می‌شود، اگر محصول use_company_price=True داشته باشد،
    قیمت محصول به‌روزرسانی شده و با ووکامرس همگام‌سازی می‌شود، مشابه کنترلر.
    """
    try:
        product = Product.objects.select_related('site').get(id=instance.product.id)

        # فقط اگر محصول از قیمت شرکت استفاده کند و این آخرین CompanyPrice باشد
        if not product.use_company_price:
            logger.info(f"محصول {product.id} از قیمت شرکت استفاده نمی‌کند، به‌روزرسانی انجام نشد.")
            return

        latest_company_price = product.company_prices.order_by('-created_at').first()
        if not latest_company_price:
            logger.warning(f"هیچ CompanyPrice برای محصول {product.id} یافت نشد.")
            return
        if latest_company_price.id != instance.id:
            logger.info(f"رکورد CompanyPrice {instance.id} آخرین قیمت برای محصول {product.id} نیست، رد شد.")
            return

        # آماده‌سازی داده برای سرویس update_and_sync_product
        data = {
            "woo_id": product.woo_id,
            "site_id": product.site_id,
            "regular_price": Decimal(str(latest_company_price.price)).quantize(Decimal('1')),
            "use_company_price": True,
            "discount_percent": product.discount_percent,
        }

        logger.info(f"داده‌های ارسالی به سرویس update_and_sync_product برای محصول {product.id}: {data}")

        # فراخوانی سرویس برای به‌روزرسانی و همگام‌سازی
        result = update_and_sync_product(data)

        if not result.get("success", False):
            logger.error(f"خطا در به‌روزرسانی محصول {product.id}: {result.get('error')}")
        else:
            logger.info(f"محصول {product.id} با موفقیت به‌روزرسانی و با ووکامرس همگام‌سازی شد.")

    except Product.DoesNotExist:
        logger.error(f"محصول با شناسه {instance.product.id} یافت نشد.")
    except Exception as e:
        logger.error(f"خطا در به‌روزرسانی محصول {instance.product.id}: {e}")