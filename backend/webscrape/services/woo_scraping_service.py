# webscrape/services/woo_scraping_service.py
# -*- coding: utf-8 -*-
from __future__ import annotations
import logging

from webscrape.adapters.woo_scraper_adapter import WooScraperAdapter

logger = logging.getLogger(__name__)


class ScrapeService:
    """
    Service لایه میانی برای scrape کردن محصول
    از WooScraperAdapter استفاده می‌کند
    """

    @staticmethod
    def scrape_product_info(url: str) -> dict:
        try:
            data = WooScraperAdapter.fetch_product_info(url)
            if not data or "error" in data:
                logger.warning("Scrape failed for %s: %s", url, data)
                return {"error": "scrape_failed", "url": url, "detail": data}
            return data
        except Exception as e:
            logger.exception("Unexpected scrape error for %s", url)
            return {"error": str(e), "url": url}
