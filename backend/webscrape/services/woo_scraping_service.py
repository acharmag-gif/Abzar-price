from playwright.sync_api import sync_playwright
from bs4 import BeautifulSoup
from webscrape.models.Selector_models import SelectorConfig

def scrape_product_info(url):
    selector_config = None
    for config in SelectorConfig.objects.all():
        if config.url_pattern in url:
            selector_config = config
            break

    if not selector_config:
        raise ValueError("No selector config found for this URL")

    shop_name = selector_config.shop_name  # اینجا می‌گیری

    # باقی کد همون قبلی
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        page.goto(url, timeout=60000)
        page.wait_for_timeout(3000)  # انتظار برای لود کامل

        html = page.content()
        browser.close()

        soup = BeautifulSoup(html, 'html.parser')

        title_tag = soup.select_one(selector_config.title_selector)
        price_tag = soup.select_one(selector_config.price_selector)

        product_name = title_tag.get_text(strip=True) if title_tag else "Unnamed Product"
        price_text = price_tag.get_text(strip=True) if price_tag else "0"
        price = ''.join(filter(lambda x: x.isdigit() or x == '.', price_text))

        return {
            "product_name": product_name,
            "price": price,
            "shop_name": shop_name
        }
