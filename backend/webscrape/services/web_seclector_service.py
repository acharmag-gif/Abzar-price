# webscrape/services.py
# -*- coding: utf-8 -*-

import logging
from django.core.cache import cache

# اگر پروژه‌ات ساختار پکیج دارد، ایمپورت مطلق امن‌تر است
from webscrape.models import SelectorConfig

logger = logging.getLogger(__name__)

# باید با کلیدِ استفاده‌شده در price_review_service یکی باشد
ALLOWED_HOSTS_CACHE_KEY = "price_review:allowed_hosts"


def invalidate_allowed_hosts_cache():
    """
    کش دامنه‌های مجاز (Site/SelectorConfig) را پاک می‌کند تا
    سرویس price_review_service دوباره از DB بارگذاری کند.
    """
    cache.delete(ALLOWED_HOSTS_CACHE_KEY)
    logger.info("Invalidated cache key %s", ALLOWED_HOSTS_CACHE_KEY)


class SelectorConfigService:

    @staticmethod
    def list_all():
        return SelectorConfig.objects.all()

    @staticmethod
    def create(data):
        obj = SelectorConfig.objects.create(**data)
        invalidate_allowed_hosts_cache()
        return obj

    @staticmethod
    def get_by_id(pk):
        try:
            return SelectorConfig.objects.get(pk=pk)
        except SelectorConfig.DoesNotExist:
            return None

    @staticmethod
    def update(pk, data):
        obj = SelectorConfigService.get_by_id(pk)
        if not obj:
            return None
        for attr, value in data.items():
            setattr(obj, attr, value)
        obj.save()
        invalidate_allowed_hosts_cache()
        return obj

    @staticmethod
    def delete(pk):
        obj = SelectorConfigService.get_by_id(pk)
        if not obj:
            return False
        obj.delete()
        invalidate_allowed_hosts_cache()
        return True
