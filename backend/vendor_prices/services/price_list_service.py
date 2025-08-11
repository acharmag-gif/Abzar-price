from django.db import transaction
from django.core.exceptions import PermissionDenied
from vendor_prices.models import PriceList, PriceListItem, VendorSelectedProduct
from webscrape.models import ReferenceProduct

class PriceListService:
    @staticmethod
    @transaction.atomic
    def create_pricelist(user, title, expires_at, items, target_vendor=None):
        # ادمین/سوپرادمین میتونن برای vendor دیگر بسازن
        vendor = target_vendor or user
        if user.role == "vendor" and vendor != user:
            raise PermissionDenied("اجازه ندارید برای دیگری لیست بسازید")

        pl = PriceList.objects.create(vendor=vendor, title=title or "", expires_at=expires_at)
        # فقط محصولاتی که vendor انتخاب کرده
        allowed_ids = set(VendorSelectedProduct.objects.filter(vendor=vendor)
                          .values_list("reference_product_id", flat=True))
        plis = []
        for it in items or []:
            rp_id = int(it.get("reference_product_id"))
            if rp_id not in allowed_ids:
                # رد میکنیم تا مدل هم خطا نده
                continue
            rp = ReferenceProduct.objects.get(id=rp_id)
            plis.append(PriceListItem(
                price_list=pl, reference_product=rp,
                price=it.get("price") or 0, discount_percent=it.get("discount_percent") or 0
            ))
        PriceListItem.objects.bulk_create(plis)
        return pl

    @staticmethod
    def update_pricelist(pk, user, **data):
        pl = PriceList.objects.get(pk=pk)
        if user.role == "vendor" and pl.vendor_id != user.id:
            raise PermissionDenied("دسترسی ندارید")
        for f in ("title", "expires_at", "is_active"):
            if f in data and data[f] is not None:
                setattr(pl, f, data[f])
        pl.save()
        return pl

    @staticmethod
    def delete_pricelist(pk, user):
        pl = PriceList.objects.get(pk=pk)
        if user.role == "vendor" and pl.vendor_id != user.id:
            raise PermissionDenied("دسترسی ندارید")
        pl.delete()

class PriceListItemService:
    @staticmethod
    def update_item(pk, user, price=None, discount_percent=None):
        item = PriceListItem.objects.select_related("price_list").get(pk=pk)
        pl = item.price_list
        if user.role == "vendor" and pl.vendor_id != user.id:
            raise PermissionDenied("دسترسی ندارید")
        if price is not None:
            item.price = price
        if discount_percent is not None:
            item.discount_percent = discount_percent
        item.save()
        return item

    @staticmethod
    def delete_item(pk, user):
        item = PriceListItem.objects.select_related("price_list").get(pk=pk)
        pl = item.price_list
        if user.role == "vendor" and pl.vendor_id != user.id:
            raise PermissionDenied("دسترسی ندارید")
        item.delete()
