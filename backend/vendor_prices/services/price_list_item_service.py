from vendor_prices.models import PriceListItem, PriceList
from webscrape.models import ReferenceProduct

class PriceListItemService:
    @staticmethod
    def add_item(pricelist_id, request_user, reference_product_id, price, discount_percent=0):
        pl = PriceList.objects.select_related("vendor").get(id=pricelist_id)
        if request_user.role == "vendor" and pl.vendor_id != request_user.id:
            raise PermissionError("اجازه افزودن ندارید")
        rp = ReferenceProduct.objects.get(id=reference_product_id)
        return PriceListItem.objects.create(
            price_list=pl, reference_product=rp, price=price, discount_percent=discount_percent
        )

    @staticmethod
    def update_item(item_id, request_user, **data):
        item = PriceListItem.objects.select_related("price_list", "price_list__vendor").get(id=item_id)
        if request_user.role == "vendor" and item.price_list.vendor_id != request_user.id:
            raise PermissionError("اجازه ویرایش ندارید")
        if "price" in data and data["price"] is not None:
            item.price = data["price"]
        if "discount_percent" in data and data["discount_percent"] is not None:
            item.discount_percent = data["discount_percent"]
        item.save()
        return item

    @staticmethod
    def delete_item(item_id, request_user):
        item = PriceListItem.objects.select_related("price_list", "price_list__vendor").get(id=item_id)
        if request_user.role == "vendor" and item.price_list.vendor_id != request_user.id:
            raise PermissionError("اجازه حذف ندارید")
        item.delete()
