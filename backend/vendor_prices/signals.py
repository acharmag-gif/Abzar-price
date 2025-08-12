# vendor_prices/signals.py
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.core.cache import cache
from vendor_prices.models import PriceList, PriceListItem

PL_CACHE_KEY = "pl:latest:{vendor_id}"


def _invalidate_latest_cache(vendor_id: int):
    cache.delete(PL_CACHE_KEY.format(vendor_id=vendor_id))


@receiver(post_save, sender=PriceList)
@receiver(post_delete, sender=PriceList)
def _pl_changed(sender, instance: PriceList, **kwargs):
    _invalidate_latest_cache(instance.vendor_id)


@receiver(post_save, sender=PriceListItem)
@receiver(post_delete, sender=PriceListItem)
def _pli_changed(sender, instance: PriceListItem, **kwargs):
    _invalidate_latest_cache(instance.price_list.vendor_id)
