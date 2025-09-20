# -*- coding: utf-8 -*-
from __future__ import annotations
from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from webscrape.models import PriceReviewCandidate, PriceReviewLog
from webscrape.services.candidate_service import expire_candidates


@shared_task(name="price_review.expire_candidates_daily", ignore_result=True)
def expire_candidates_daily() -> None:
    """
    هر روز: کاندیدهای pending که expires_at < now → expired شوند
    و یک لاگ سیستمی (distinct per product) ثبت شود.
    """
    n = expire_candidates()
    if n > 0:
        today = timezone.now().date()
        pids = (
            PriceReviewCandidate.objects.filter(
                status="expired", decided_at__date=today
            )
            .values_list("product_id", flat=True)
            .distinct()
        )
        PriceReviewLog.objects.bulk_create(
            [PriceReviewLog(product_id=pid, action="auto_expired", source="system") for pid in pids]
        )


@shared_task(name="price_review.cleanup_rejected_candidates", ignore_result=True)
def cleanup_rejected_candidates() -> None:
    """
    پاک‌سازی دوره‌ای: حذف کاندیدهای خیلی قدیمی (expired/rejected) بعد از 60 روز
    """
    cutoff = timezone.now() - timedelta(days=60)
    PriceReviewCandidate.objects.filter(
        status__in=["expired", "rejected"], decided_at__lt=cutoff
    ).delete()
