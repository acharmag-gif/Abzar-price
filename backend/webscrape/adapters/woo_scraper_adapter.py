# webscrape/adapters/woo_scraper_adapter.py
# -*- coding: utf-8 -*-
import logging
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError
from bs4 import BeautifulSoup
from webscrape.models import SelectorConfig

logger = logging.getLogger(__name__)


class WooScraperAdapter:
    """
    Adapter برای scrape کردن محصول از سایت‌هایی که SelectorConfig دارن
    """

    @staticmethod
    def fetch_product_info(url: str) -> dict:
        parsed_url = urlparse(url)
        base_url = f"{parsed_url.scheme}://{parsed_url.netloc}/"

        selector_config = SelectorConfig.objects.filter(url_pattern=base_url).first()
        if not selector_config:
            raise ValueError(f"No selector config found for URL pattern: {base_url}")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            try:
                page.goto(url, timeout=60000)
                page.wait_for_timeout(3000)
                html = page.content()
            except TimeoutError:
                logger.error("Timeout loading page: %s", url)
                return {"error": "Timeout loading page"}
            except Exception as e:
                logger.error("Error loading page: %s", e)
                return {"error": str(e)}
            finally:
                browser.close()

        soup = BeautifulSoup(html, "html.parser")

        title_tag = soup.select_one(selector_config.title_selector)
        product_name = (
            title_tag.get_text(strip=True) if title_tag else "Unnamed Product"
        )

        # قیمت‌ها
        sale_price_text = None
        regular_price_text = None

        if selector_config.sale_price_selector:
            sale_price_tag = soup.select_one(selector_config.sale_price_selector)
            if sale_price_tag:
                sale_price_text = sale_price_tag.get_text(strip=True)

        price_tag = soup.select_one(selector_config.price_selector)
        if price_tag:
            regular_price_text = price_tag.get_text(strip=True)

        return {
            "product_name": product_name,
            "shop_name": getattr(selector_config, "shop_name", "Unknown"),
            "regular_price": regular_price_text or "0",
            "sale_price": sale_price_text,
            "url": url,
        }
