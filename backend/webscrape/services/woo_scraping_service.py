# webscrape/services/woo_scraping_service.py
# -*- coding: utf-8 -*-
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError
from bs4 import BeautifulSoup
from webscrape.models import SelectorConfig
from webscrape.utils import parse_price
from webscrape.services.offer_ingest_service import ingest_offer
import logging
from urllib.parse import urlparse

logger = logging.getLogger(__name__)


class ScrapeService:
    @staticmethod
    def scrape_product_info(url):
        # پیدا کردن دامنه اصلی از URL ورودی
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
            except PlaywrightTimeoutError:
                logger.error(f"Timeout loading page: {url}")
                raise ValueError("Timeout loading page")
            except Exception as e:
                logger.error(f"Error loading page: {e}")
                raise
            finally:
                browser.close()

        soup = BeautifulSoup(html, "html.parser")

        # استخراج نام محصول
        title_tag = soup.select_one(selector_config.title_selector)
        product_name = title_tag.get_text(strip=True) if title_tag else "Unnamed Product"

        # استخراج قیمت‌ها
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
        }

    @staticmethod
    def save_offer(product, scraped_data, url):
        """
        ذخیره پیشنهاد به صورت Candidate
        """
        regular_price = parse_price(scraped_data.get("regular_price"))
        sale_price = parse_price(scraped_data.get("sale_price")) if scraped_data.get("sale_price") else None
        final_price = sale_price or regular_price

        if final_price <= 0:
            return None

        return ingest_offer(
            product_id=product.id,
            source="woo",
            source_ref=url,
            base_price=int(regular_price or final_price),
            final_price=int(final_price),
            metadata={
                "provider": "woo",
                "shop": scraped_data.get("shop_name", "Unknown"),
                "product_name": scraped_data.get("product_name", ""),
                "url": url,
            },
            auto_enter_pending=True,
        )
