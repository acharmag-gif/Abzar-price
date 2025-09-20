# webscrape/tasks/candidate_tasks.py
# -*- coding: utf-8 -*-
from __future__ import annotations
import logging
from celery import shared_task
from webscrape.services.candidate_service import expire_candidates

logger = logging.getLogger(__name__)


@shared_task(name="expire_old_candidates")
def expire_old_candidates_task():
    """
    اجرای روزانه برای رد سیستمی کاندیدهای منقضی شده
    """
    try:
        count = expire_candidates()
        logger.info(f"[ExpireCandidates] {count} candidates expired")
        return {"ok": True, "expired_count": count}
    except Exception as e:
        logger.error(f"[ExpireCandidates] Error: {e}", exc_info=True)
        return {"ok": False, "error": str(e)}
