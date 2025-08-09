from django.db.models.signals import post_save
from django.dispatch import receiver
from .models import CompanyPrice, Product
from .services.update_product_service import update_and_sync_product
from decimal import Decimal
import logging

logger = logging.getLogger(__name__)

@receiver(post_save, sender=CompanyPrice)
def update_product_price_on_company_price_change(sender, instance, created, **kwargs):
    try:
        # بارگذاری مجدد محصول برای اطمینان از گرفتن مقدار به‌روز تخفیف
        product = Product.objects.get(id=instance.product.id)

        discount_percent = Decimal(str(product.discount_percent or 0))
        if discount_percent < 0 or discount_percent > 100:
            logger.warning(
                f"درصد تخفیف نامعتبر {discount_percent} برای محصول {product.id}، مقدار به 0 تنظیم شد."
            )
            discount_percent = Decimal('0.0')

        regular_price = Decimal(str(instance.price))
        discount_amount = regular_price * discount_percent / 100
        sale_price = regular_price - discount_amount

        # گرد کردن قیمت‌ها به عدد صحیح
        regular_price = regular_price.to_integral_value()
        sale_price = sale_price.to_integral_value()

        # اگر sale_price صفر یا منفی باشد، آن را None کنید
        if sale_price <= 0:
            logger.warning(
                f"قیمت فروش ({sale_price}) صفر یا منفی برای محصول {product.id} است. تخفیف اعمال نمی‌شود."
            )
            sale_price = None

        # تضمین اینکه قیمت فروش از قیمت عادی بیشتر نشود
        if sale_price is not None and sale_price > regular_price:
            logger.warning(
                f"قیمت فروش ({sale_price}) بزرگ‌تر از قیمت عادی ({regular_price}) برای محصول {product.id} است. اصلاح شد."
            )
            sale_price = regular_price

        data = {
            "woo_id": product.woo_id,
            "site_id": product.site_id,
            "regular_price": regular_price,
            "sale_price": sale_price,
            "use_company_price": True,
        }

        logger.info(
            f"در حال ارسال داده به ووکامرس برای محصول {product.id}: regular_price={regular_price}, sale_price={sale_price}"
        )

        result = update_and_sync_product(data)

        if not result.get("success", False):
            logger.error(
                f"خطا در به‌روزرسانی و سینک محصول به ووکامرس پس از تغییر قیمت شرکت: {result}"
            )
        else:
            logger.info(f"محصول {product.id} با موفقیت به‌روزرسانی و سینک شد.")

    except Product.DoesNotExist:
        logger.error(f"محصول با شناسه {instance.product.id} یافت نشد.")
    except Exception as e:
        logger.error(f"خطا در به‌روزرسانی قیمت محصول {instance.product.id}: {e}")