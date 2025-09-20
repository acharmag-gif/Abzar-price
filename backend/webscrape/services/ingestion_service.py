# webscrape/services/ingestion_service.py
# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from typing import Optional, Dict, Any, List
from django.db import transaction

from webscrape.services.candidate_service import ingest_offer as _ingest
from webscrape.utils.scrap import parse_price
from webscrape.models import PriceReviewCandidate

logger = logging.getLogger(__name__)


# ------------------- Core Wrapper -------------------
def ingest_offer(
    *,
    product_id: int,
    source: str,
    source_ref: Optional[str],
    base_price: Optional[int],
    final_price: Optional[int] = None,
    metadata: Optional[Dict[str, Any]] = None,
    actor_user_id: Optional[int] = None,
) -> Optional[int]:
    """
    Wrapper اصلی برای ورودی پیشنهادها.
    همه پیشنهادها → ابتدا pending می‌شوند.
    """
    logger.info(
        "[ingest_offer] called → product_id=%s | source=%s | base_price=%s | final_price=%s",
        product_id, source, base_price, final_price,
    )

    if not product_id or not source:
        logger.warning("[ingest_offer] ❌ missing product_id/source → skip")
        return None
    if not base_price or int(base_price) <= 0:
        logger.warning("[ingest_offer] ❌ invalid base_price=%s → skip", base_price)
        return None
    if not final_price or int(final_price) <= 0:
        logger.warning("[ingest_offer] ❌ invalid final_price=%s → skip", final_price)
        return None

    cand_id = _ingest(
        product_id=product_id,
        source=source.lower(),
        source_ref=source_ref,
        base_price=int(base_price),
        final_price=int(final_price or base_price),
        metadata=metadata or {},
        auto_enter_pending=True,
        actor_user_id=actor_user_id,
    )
    logger.info("[ingest_offer] ✅ created candidate_id=%s", cand_id)
    return cand_id


# ------------------- Woo ingestion -------------------
def ingest_from_woo(product, scraped_data: dict) -> Optional[int]:
    regular_price = int(parse_price(scraped_data.get("regular_price")) or 0)
    sale_price = int(parse_price(scraped_data.get("sale_price")) or 0)
    final_price = sale_price or regular_price
    logger.debug(
        "[ingest_from_woo] product_id=%s | regular=%s | sale=%s | final=%s",
        product.id, regular_price, sale_price, final_price,
    )
    if final_price <= 0:
        logger.warning("[ingest_from_woo] ❌ final_price <= 0 → skip")
        return None

    return ingest_offer(
        product_id=product.id,
        source="selector",
        source_ref=scraped_data.get("url"),
        base_price=regular_price or final_price,
        final_price=final_price,
        metadata={
            "provider": "selector",
            "shop": scraped_data.get("shop_name") or "Unknown",
            "product_name": scraped_data.get("product_name") or "",
            "url": scraped_data.get("url"),
        },
    )


# ------------------- Torob ingestion -------------------
def ingest_from_torob(
    product, offers: List[dict], url: str, actor_user_id: Optional[int] = None
) -> List[int]:
    candidate_ids: List[int] = []
    logger.info("[ingest_from_torob] product_id=%s | offers_count=%s", product.id, len(offers))

    for offer in offers:
        raw_price = (
            offer.get("price")
            or offer.get("min_price")
            or offer.get("final_price")
            or offer.get("price_text")
        )
        price = int(parse_price(raw_price) or 0)
        logger.debug("[ingest_from_torob] offer=%s | raw_price=%s | parsed_price=%s",
                     offer, raw_price, price)

        if price <= 0:
            logger.warning("[ingest_from_torob] ❌ skipped (price=%s)", raw_price)
            continue

        cand_id = ingest_offer(
            product_id=product.id,
            source="torob",
            source_ref=url,
            base_price=price,
            final_price=price,
            metadata={
                "provider": "torob",
                "shop": offer.get("shop") or offer.get("shop_name") or "Unknown",
                "product_name": offer.get("product_name") or offer.get("title") or "",
                "url": url,
            },
            actor_user_id=actor_user_id,
        )
        if cand_id:
            candidate_ids.append(cand_id)

    logger.info("[ingest_from_torob] ✅ saved_candidates=%s", candidate_ids)
    return candidate_ids


# ------------------- Partner ingestion -------------------
def ingest_from_partner(product, partner_data: Optional[Dict[str, Any]] = None,
                        actor_user_id: Optional[int] = None) -> Optional[int]:
    partner_data = partner_data or {}
    final_price = int(parse_price(partner_data.get("final_price")) or 0)
    logger.debug("[ingest_from_partner] partner_data=%s | final_price=%s", partner_data, final_price)

    if final_price <= 0:
        logger.warning("[ingest_from_partner] ❌ final_price <= 0 → skip")
        return None

    return ingest_offer(
        product_id=product.id,
        source="coworker",
        source_ref=str(partner_data.get("partner_id") or ""),
        base_price=int(partner_data.get("base_price") or final_price),
        final_price=final_price,
        metadata={
            "provider": "partner",
            "partner_id": partner_data.get("partner_id"),
            "partner_name": partner_data.get("partner_name"),
            "note": partner_data.get("note") or "",
        },
        actor_user_id=actor_user_id,
    )


# ------------------- Bulk ingestion -------------------
def ingest_offer_bulk(offers: list[dict]) -> int:
    logger.info("[ingest_offer_bulk] count=%s", len(offers))
    candidates = [
        PriceReviewCandidate(
            product_id=o["product_id"],
            source=o["source"],
            source_ref=o.get("source_ref") or "",
            base_price=o.get("base_price") or 0,
            final_price=o.get("final_price") or 0,
            metadata=o.get("metadata") or {},
        )
        for o in offers
    ]
    with transaction.atomic():
        PriceReviewCandidate.objects.bulk_create(candidates, ignore_conflicts=True)

    logger.info("[ingest_offer_bulk] ✅ created=%s", len(candidates))
    return len(candidates)
