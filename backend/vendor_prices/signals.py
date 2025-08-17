from django.db import transaction
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.core.cache import cache

from vendor_prices.models import PriceList, PriceListItem, VendorSelectedProduct
from webscrape.models import ReferenceProduct
from core.redis_client import rds

PL_CACHE_KEY = "pl:latest:{vendor_id}"

def _invalidate_latest_cache(vendor_id: int):
    try:
        cache.delete(PL_CACHE_KEY.format(vendor_id=vendor_id))
    except Exception:
        pass

@receiver(post_save, sender=PriceList)
@receiver(post_delete, sender=PriceList)
def _pl_changed(sender, instance: PriceList, **kwargs):
    _invalidate_latest_cache(instance.vendor_id)

@receiver(post_save, sender=PriceListItem)
@receiver(post_delete, sender=PriceListItem)
def _pli_changed(sender, instance: PriceListItem, **kwargs):
    _invalidate_latest_cache(instance.price_list.vendor_id)

@receiver(post_delete, sender=VendorSelectedProduct)
def _vsp_deleted_remove_pricelist_item(sender, instance: VendorSelectedProduct, **kwargs):
    def _do():
        try:
            PriceListItem.objects.filter(
                price_list__vendor_id=instance.vendor_id,
                reference_product_id=instance.reference_product_id,
            ).delete()
        finally:
            _invalidate_latest_cache(instance.vendor_id)

    try:
        transaction.on_commit(_do)
    except Exception:
        _do()

@receiver(post_save, sender=ReferenceProduct)
def rp_saved_invalidate(sender, instance: ReferenceProduct, **kwargs):
    try:
        rds().delete(f"rp:exists:{instance.id}")
    except Exception:
        pass

@receiver(post_delete, sender=ReferenceProduct)
def rp_deleted_invalidate(sender, instance: ReferenceProduct, **kwargs):
    try:
        rds().delete(f"rp:exists:{instance.id}")
    except Exception:
        pass
