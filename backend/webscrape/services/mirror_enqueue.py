# -*- coding: utf-8 -*-
# webscrape/services/mirror_enqueue.py
from __future__ import annotations

from django.db import transaction
from django.core.cache import caches
from webscrape.models import MirrorBinding
from webscrape.tasks.mirror_tasks import detect_changes_for_binding_task

DEBOUNCE_TTL = 5  # ثانیه
_cache = caches["default"]

def enqueue_detect_after_commit(reference_id: int):
    """
    بعد از commit تراکنش، اگر binding دارد، یک job سبک (با دیباونس) صف کن.
    """
    def _enqueue():
        bid = (MirrorBinding.objects
               .filter(reference_id=reference_id)
               .values_list("id", flat=True)
               .first())
        if not bid:
            return
        key = f"mirror:debounce:{bid}"
        if _cache.add(key, "1", timeout=DEBOUNCE_TTL):
            detect_changes_for_binding_task.delay(bid)

    transaction.on_commit(_enqueue)
