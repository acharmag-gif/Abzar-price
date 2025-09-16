# services/ingestion_service.py
# -*- coding: utf-8 -*-
from __future__ import annotations
from typing import Optional, Dict, Any
from webscrape.services.price_review_service import create_candidate_if_valid

def ingest_offer(
    *,
    product_id: int,
    source: str,
    source_ref: Optional[str],
    base_price: Optional[int],
    final_price: Optional[int],
    metadata: Optional[Dict[str, Any]] = None,
    auto_enter_pending: bool = True,
    actor_user_id: Optional[int] = None,
) -> Optional[int]:
    """
    ورودی واحد برای همه پیشنهادها (torob, coworker, scraper, woo).
    """
    return create_candidate_if_valid(
        product_id=product_id,
        source=source,
        source_ref=source_ref,
        base_price=base_price,
        final_price=final_price,
        metadata=metadata or {},
        auto_enter_pending=auto_enter_pending,
        actor_user_id=actor_user_id,
    )
