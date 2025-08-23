from decimal import Decimal
from django.utils import timezone
from webscrape.models import PartnerInventoryItem

def compute_prices(regular_price, sale_price, discount_percent):
    from webscrape.models import _compute_prices  # reuse helper
    return _compute_prices(regular_price, sale_price, discount_percent)

def apply_company_price(item: PartnerInventoryItem, discount_percent: Decimal | None = None):
    """
    بروزرسانی یک آیتم بر اساس آخرین CompanyPrice محصول مرجع + تخفیف اختیاری
    """
    item.apply_company_price(discount_percent)
    item.save()
    return item

def bulk_apply_company_price(qs, discount_percent: Decimal | None = None):
    count = 0
    for item in qs:
        item.apply_company_price(discount_percent)
        item.save()
        count += 1
    return count

def is_active(item: PartnerInventoryItem):
    """
    بررسی فعال بودن آیتم با توجه به موجودی و تاریخ اعتبار
    """
    return bool(item.is_available) and (
        item.valid_until is None or item.valid_until >= timezone.localdate()
    )
