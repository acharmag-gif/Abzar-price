# -*- coding: utf-8 -*-
from __future__ import annotations
from django.db import transaction
from django.core.cache import caches
from webscrape.models import MirrorBinding
from webscrape.tasks.partner_inventory_tasks import detect_changes_for_binding_task

DEBOUNCE_TTL = 5
_cache = caches["default"]

def enqueue_detect_after_commit(reference_id: int):
    def _enqueue():
        bid = (
            MirrorBinding.objects
            .filter(reference_id=reference_id)
            .values_list("id", flat=True)
            .first()
        )
        if not bid:
            return
        key = f"mirror:debounce:{bid}"
        # جلوگیری از هجوم درخواست‌ها
        if _cache.add(key, "1", timeout=DEBOUNCE_TTL):
            detect_changes_for_binding_task.delay(bid)
    transaction.on_commit(_enqueue)
