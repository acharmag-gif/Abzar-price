# vendor_prices/services/price_list_service.py
from decimal import Decimal, ROUND_HALF_UP
from django.db import transaction
from django.core.exceptions import PermissionDenied
from vendor_prices.models import PriceList, PriceListItem, VendorSelectedProduct
from webscrape.models import ReferenceProduct

class PriceListService:
    @staticmethod
    @transaction.atomic
    def upsert_pricelist(user, items, target_vendor=None):
        vendor = target_vendor or user
        if getattr(user, "role", None) == "vendor" and vendor != user:
            raise PermissionDenied("اجازه ندارید")

        # یک رکورد ثابت برای هر وندور
        pl, _created = PriceList.objects.get_or_create(vendor=vendor)

        allowed_ids = set(
            VendorSelectedProduct.objects.filter(vendor=vendor).values_list("reference_product_id", flat=True)
        )

        new_objects = []
        update_batch = []
        for it in items or []:
            rp_id = int(it.get("reference_product_id"))
            if rp_id not in allowed_ids:
                continue

            price = Decimal(str(it.get("price")))
            disc = Decimal(str(it.get("discount_percent") or 0))
            fp = it.get("final_price")
            fp = Decimal(str(fp)) if fp is not None else None
            is_active = bool(it.get("is_active", True))
            expires_at = it.get("expires_at")

            obj, created = PriceListItem.objects.get_or_create(
                price_list=pl,
                reference_product=ReferenceProduct(id=rp_id),
                defaults={
                    "price": price,
                    "discount_percent": disc,
                    "final_price": fp,
                    "is_active": is_active,
                    "expires_at": expires_at,
                },
            )
            if not created:
                obj.price = price
                obj.discount_percent = disc
                obj.final_price = fp  # ممکن است None باشد و داخل save محاسبه شود
                obj.is_active = is_active
                obj.expires_at = expires_at
                update_batch.append(obj)
            else:
                new_objects.append(obj)

        if new_objects:
            PriceListItem.objects.bulk_create(new_objects, ignore_conflicts=True)

        for obj in update_batch:
            obj.save()

        return pl
