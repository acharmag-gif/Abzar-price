from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from webscrape.models import ReferenceProduct
from .utils.cache_utils import cache, get_ref_products_cache_key

# Invalidate cached reference products when they change
@receiver(post_save, sender=ReferenceProduct)
def on_reference_product_save(sender, instance, **kwargs):
    try:
        cache.delete(get_ref_products_cache_key())
    except Exception:
        pass

@receiver(post_delete, sender=ReferenceProduct)
def on_reference_product_delete(sender, instance, **kwargs):
    try:
        cache.delete(get_ref_products_cache_key())
    except Exception:
        pass
