from django.core.cache import cache
from django.conf import settings
import time
import contextlib

DEFAULT_REF_TTL = 60 * 30  # 30 minutes
DEFAULT_ACTIVE_TTL = 60 * 15  # 15 minutes

def get_ref_products_cache_key():
    return 'vendor:reference_products'

def get_active_pricelist_cache_key(vendor_id):
    return f'vendor:active_pricelist:{vendor_id}'

# Simple lock using cache.add (atomic)
@contextlib.contextmanager
def redis_lock(key, ttl=10):
    token = str(time.time())
    added = cache.add(key, token, ttl)
    try:
        if not added:
            yield False
        else:
            yield True
    finally:
        if added:
            try:
                cache.delete(key)
            except Exception:
                pass