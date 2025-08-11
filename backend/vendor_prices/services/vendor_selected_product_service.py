from django.db import transaction
from vendor_prices.models import VendorSelectedProduct
from webscrape.models import ReferenceProduct

class VendorSelectedProductService:
    @staticmethod
    def list_for_user(user):
        return VendorSelectedProduct.objects.select_related("reference_product").filter(vendor=user).order_by("-id")

    @staticmethod
    @transaction.atomic
    def add_products(user, reference_product_ids):
        ids = list({int(i) for i in reference_product_ids if i})
        refs = ReferenceProduct.objects.filter(id__in=ids)
        existing = set(VendorSelectedProduct.objects.filter(vendor=user, reference_product_id__in=ids)
                       .values_list("reference_product_id", flat=True))
        to_create = [VendorSelectedProduct(vendor=user, reference_product=rp) for rp in refs if rp.id not in existing]
        VendorSelectedProduct.objects.bulk_create(to_create, ignore_conflicts=True)
        return VendorSelectedProductService.list_for_user(user)

    @staticmethod
    @transaction.atomic
    def remove_products(user, reference_product_ids):
        ids = list({int(i) for i in reference_product_ids if i})
        VendorSelectedProduct.objects.filter(vendor=user, reference_product_id__in=ids).delete()
        return VendorSelectedProductService.list_for_user(user)
