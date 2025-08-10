from django.db import transaction
from decimal import Decimal
from ..models import CompanyPrice, Product

def add_or_update_company_price(product, price, carton_count):
    """
    اضافه کردن یا به‌روزرسانی یک رکورد CompanyPrice برای محصول.
    """
    if not isinstance(price, (int, float, Decimal)) or price < 0:
        raise ValueError("قیمت باید یک عدد غیرمنفی باشد.")
    if not isinstance(carton_count, int) or carton_count < 0:
        raise ValueError("تعداد کارتن باید یک عدد غیرمنفی باشد.")

    with transaction.atomic():
        record = CompanyPrice.objects.create(
            product=product,
            price=Decimal(str(price)),
            carton_count=carton_count
        )
        return record