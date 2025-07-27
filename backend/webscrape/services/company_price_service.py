from ..models.company_price_models import CompanyPriceList, CompanyPriceItem

def create_company_price_list(brand, name, items_data):
    price_list = CompanyPriceList.objects.create(brand=brand, name=name)
    for item in items_data:
        CompanyPriceItem.objects.create(
            price_list=price_list,
            product=item['product'],
            company_price=item['company_price'],
            units_per_carton=item.get('units_per_carton', None)
        )
    return price_list
