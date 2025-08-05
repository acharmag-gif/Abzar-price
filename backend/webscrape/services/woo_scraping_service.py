# webscrape/services/woo_scraping_service.py

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError
from bs4 import BeautifulSoup
from webscrape.models import SelectorConfig
from webscrape.utils import parse_price
import logging
from urllib.parse import urlparse

logger = logging.getLogger(__name__)

class ScrapeService:
    @staticmethod
    def scrape_product_info(url):
        # پیدا کردن دامنه اصلی از URL ورودی
        parsed_url = urlparse(url)
        base_url = f"{parsed_url.scheme}://{parsed_url.netloc}/"

        # پیدا کردن کانفیگ سلکتور بر اساس دامنه اصلی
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

        soup = BeautifulSoup(html, 'html.parser')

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
            # استفاده از shop_name از کانفیگ سلکتور
            "shop_name": selector_config.shop_name if hasattr(selector_config, 'shop_name') else "Unknown",
            "regular_price": regular_price_text or "0",
            "sale_price": sale_price_text,
        }

    @staticmethod
    def save_offer(product, scraped_data, url):
        from webscrape.models import Offer
        
        # منطق جدید برای ذخیره قیمت: اگر قیمت تخفیف وجود داشت، آن را ذخیره کن، در غیر این صورت قیمت اصلی را ذخیره کن
        final_price = parse_price(scraped_data.get("sale_price")) if scraped_data.get("sale_price") else parse_price(scraped_data.get("regular_price"))

        Offer.objects.create(
            product=product,
            shop_name=scraped_data.get("shop_name", "Unknown"),
            price=final_price,
            regular_price=parse_price(scraped_data.get("regular_price")),
            sale_price=parse_price(scraped_data.get("sale_price")),
            product_name=scraped_data.get("product_name", "Unnamed Product"),
            url=url,
        )