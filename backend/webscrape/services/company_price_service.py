from django.utils import timezone
from ..models.company_price_models import CompanyPriceList, CompanyPriceItem, CompanyPriceHistory

def create_company_price_list(brand, name, items_data):
    price_list = CompanyPriceList.objects.create(brand=brand, name=name)
    
    items = []
    histories = []
    
    for item in items_data:
        product = item.get('product')
        company_price = item.get('company_price')
        units_per_carton = item.get('units_per_carton', None)
        
        if product is not None and company_price is not None:
            price_item = CompanyPriceItem(
                price_list=price_list,
                product=product,
            )
            items.append(price_item)
    
    CompanyPriceItem.objects.bulk_create(items)
    
    # برای هر آیتم ایجاد شده، یک رکورد تاریخچه قیمت اضافه می‌کنیم
    for price_item, item in zip(items, items_data):
        company_price = item.get('company_price')
        units_per_carton = item.get('units_per_carton', None)
        
        histories.append(CompanyPriceHistory(
            company_price_item=price_item,
            company_price=company_price,
            units_per_carton=units_per_carton,
            recorded_at=timezone.now()
        ))
    
    CompanyPriceHistory.objects.bulk_create(histories)
    
    return price_list
