from django.db import transaction
from django.core.cache import cache

from vendor_prices.models import VendorSelectedProduct, PriceListItem
from webscrape.models import ReferenceProduct

PL_CACHE_KEY = "pl:latest:{vendor_id}"

class VendorSelectedProductService:
    @staticmethod
    @transaction.atomic
    def set_products(vendor, reference_ids):
        ids = {int(x) for x in reference_ids if x is not None}

        valid_ids = set(
            ReferenceProduct.objects.filter(id__in=ids)
            .values_list("id", flat=True)
        )
        current_ids = set(
            VendorSelectedProduct.objects.filter(vendor=vendor)
            .values_list("reference_product_id", flat=True)
        )

        to_add = valid_ids - current_ids
        to_remove = current_ids - valid_ids

        if to_remove:
            VendorSelectedProduct.objects.filter(
                vendor=vendor, reference_product_id__in=to_remove
            ).delete()
            PriceListItem.objects.filter(
                price_list__vendor_id=vendor.id,
                reference_product_id__in=to_remove
            ).delete()

        if to_add:
            objs = [
                VendorSelectedProduct(
                    vendor=vendor, reference_product_id=rid
                ) for rid in to_add
            ]
            VendorSelectedProduct.objects.bulk_create(objs, ignore_conflicts=True)

        cache.delete(PL_CACHE_KEY.format(vendor_id=vendor.id))

        return VendorSelectedProduct.objects.filter(vendor=vendor)\
            .select_related("reference_product")\
            .order_by("-created_at")
