from django.db import transaction
from decimal import Decimal
from vendor_prices.models import VendorPrice
from webscrape.models import CustomUser, ReferenceProduct
import logging

logger = logging.getLogger(__name__)

def add_or_update_vendor_price(vendor, reference_product_id, price, validity_days=14):
    """
    اضافه کردن یا به‌روزرسانی قیمت همکار برای محصول رفرنس.
    """
    if not isinstance(price, (int, float, Decimal)) or price < 0:
        raise ValueError("قیمت باید یک عدد غیرمنفی باشد.")
    if not isinstance(validity_days, int) or validity_days < 1:
        validity_days = 14
        logger.info(f"Set default validity_days to 14 for vendor {vendor.id}")

    try:
        reference_product = ReferenceProduct.objects.get(id=reference_product_id)
    except ReferenceProduct.DoesNotExist:
        logger.error(f"محصول رفرنس با شناسه {reference_product_id} یافت نشد.")
        raise ValueError("محصول رفرنس یافت نشد.")

    if vendor.role != 'vendor':
        logger.error(f"کاربر {vendor.id} همکار نیست.")
        raise ValueError("فقط همکاران می‌توانند قیمت ثبت کنند.")

    with transaction.atomic():
        vendor_price, created = VendorPrice.objects.update_or_create(
            vendor=vendor,
            reference_product=reference_product,
            defaults={
                'price': Decimal(str(price)).quantize(Decimal('1')),
                'validity_days': validity_days
            }
        )
        logger.info(f"{'Created' if created else 'Updated'} VendorPrice {vendor_price.id} for vendor {vendor.id}, product {reference_product.id}")
        return vendor_price