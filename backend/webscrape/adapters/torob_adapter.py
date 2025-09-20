# webscrape/adapters/torob_adapter.py
# -*- coding: utf-8 -*-
import logging
from playwright.async_api import async_playwright

logger = logging.getLogger(__name__)


async def scrape_with_playwright(product_id: int, url: str) -> dict:
    """
    اسکرپ مستقیم از Torob با Playwright (real-time).
    """
    logger.info("[TorobAdapter] Starting scrape for product=%s", product_id)

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu",
                "--window-size=1920,1080",
            ],
        )
        page = await browser.new_page()
        try:
            await page.goto(url, timeout=15000)
            await page.wait_for_selector(".product-sector-container", timeout=10000)

            # نمایش همه فروشگاه‌ها اگر دکمه هست
            try:
                show_more = await page.query_selector(".show-more-btn")
                if show_more and await show_more.is_enabled():
                    await show_more.click()
                    await page.wait_for_selector(".shop-card", timeout=5000)
            except Exception:
                pass

            shops = await page.query_selector_all(".shop-card")
            offers, candidate_ids = [], []

            for shop in shops:
                try:
                    name_tag = await shop.query_selector(".shop-name")
                    price_tag = await shop.query_selector(".price")
                    product_name_tag = await shop.query_selector(".product-name")

                    if name_tag and price_tag and product_name_tag:
                        shop_name = (await name_tag.inner_text()).strip()
                        price_text = (await price_tag.inner_text()).strip()
                        product_name = (await product_name_tag.inner_text()).strip()

                        offers.append(
                            {
                                "shop_name": shop_name,
                                "price": price_text,
                                "product_name": product_name,
                            }
                        )
                except Exception:
                    continue

            return {"ok": True, "offers": offers, "candidate_ids": candidate_ids}

        finally:
            await browser.close()
