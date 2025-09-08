# -*- coding: utf-8 -*-
from __future__ import annotations
from datetime import timedelta
from django.utils import timezone
from celery import shared_task
from webscrape.models import PriceReviewLog

@shared_task
def purge_price_review_logs():
    cutoff = timezone.now() - timedelta(days=60)
    deleted, _ = PriceReviewLog.objects.filter(created_at__lt=cutoff).delete()
    return {"deleted": deleted}
