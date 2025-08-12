# vendor_prices/services/price_list_item_service.py
from decimal import Decimal
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone
from vendor_prices.models import PriceListItem, PriceList
from webscrape.models import ReferenceProduct

class PriceListItemService:
    @staticmethod
    @transaction.atomic
    def add_item(pricelist_id, request_user, reference_product_id, price, discount_percent=0, final_price=None, is_active=True, expires_at=None):
        pl = PriceList.objects.select_related("vendor").get(id=pricelist_id)
        if getattr(request_user, "role", None) == "vendor" and pl.vendor_id != request_user.id:
            raise PermissionDenied("اجازه افزودن ندارید")

        rp = ReferenceProduct.objects.get(id=reference_product_id)
        item = PriceListItem(
            price_list=pl,
            reference_product=rp,
            price=Decimal(str(price)),
            discount_percent=Decimal(str(discount_percent or 0)),
            final_price=(Decimal(str(final_price)) if final_price is not None else None),
            is_active=bool(is_active),
            expires_at=expires_at,
        )
        item.save()
        return item

    @staticmethod
    @transaction.atomic
    def update_item(item_id, request_user, **data):
        item = PriceListItem.objects.select_related("price_list", "price_list__vendor").get(id=item_id)
        if getattr(request_user, "role", None) == "vendor" and item.price_list.vendor_id != request_user.id:
            raise PermissionDenied("اجازه ویرایش ندارید")

        # آپدیت فیلدها
        if "price" in data and data["price"] is not None:
            item.price = Decimal(str(data["price"]))
        if "discount_percent" in data and data["discount_percent"] is not None:
            item.discount_percent = Decimal(str(data["discount_percent"]))
        if "final_price" in data:
            fp = data["final_price"]
            item.final_price = (Decimal(str(fp)) if fp is not None else None)
        if "is_active" in data:
            item.is_active = bool(data["is_active"])
        if "expires_at" in data:
            item.expires_at = data["expires_at"]

        # اگر final_price ندادن ولی قیمت/تخفیف عوض شد، بذار None تا مدل خودش محاسبه کند
        if item.final_price is None and ( "price" in data or "discount_percent" in data ):
            # save() خودش final_price رو محاسبه میکند
            pass

        item.save()
        return item

    @staticmethod
    @transaction.atomic
    def delete_item(item_id, request_user):
        item = PriceListItem.objects.select_related("price_list", "price_list__vendor").get(id=item_id)
        if getattr(request_user, "role", None) == "vendor" and item.price_list.vendor_id != request_user.id:
            raise PermissionDenied("اجازه حذف ندارید")
        item.delete()
