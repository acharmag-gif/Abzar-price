from ..models.company_price_models import CompanyPrice

def add_or_update_company_price(product, price, carton_count):
    # گرفتن قیمت‌ها مرتب بر اساس تاریخ ایجاد صعودی (قدیمی‌ترین اول)
    prices = CompanyPrice.objects.filter(product=product).order_by('created_at')

    if prices.count() >= 2:
        # حذف قدیمی‌ترین (اولین)
        prices.first().delete()

    # ایجاد رکورد جدید
    return CompanyPrice.objects.create(
        product=product,
        price=price,
        carton_count=carton_count
    )
