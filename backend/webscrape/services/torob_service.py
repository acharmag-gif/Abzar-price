from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError

def scrape_torob(url):
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True,
                                    args=[
                                        '--no-sandbox',
                                        '--disable-dev-shm-usage',
                                        '--disable-gpu',
                                        '--window-size=1920,1080',
                                    ])
        page = browser.new_page()
        try:
            page.goto(url, timeout=15000)  # 15 ثانیه برای بارگذاری صفحه

            # صبر کن المنت اصلی بارگذاری بشه
            page.wait_for_selector('.product-sector-container', timeout=10000)

            # تلاش برای کلیک دکمه نمایش بیشتر یکبار اگر وجود داشت و قابل کلیک بود
            try:
                show_more = page.wait_for_selector('.show-more-btn', timeout=3000)
                if show_more.is_enabled():
                    show_more.click()
                    # صبر کن تا کارت‌های فروشگاه‌ها بارگذاری بشن
                    page.wait_for_selector('.shop-card', timeout=5000)
            except PlaywrightTimeoutError:
                pass  # اگر دکمه نبود یا نشد کلیک کرد، ادامه بده

            shops = page.query_selector_all('.shop-card')
            results = []

            for shop in shops:
                try:
                    name_tag = shop.query_selector('.shop-name')
                    price_tag = shop.query_selector('.price')
                    product_name_tag = shop.query_selector('.product-name')

                    if name_tag and price_tag and product_name_tag:
                        results.append({
                            'shop_name': name_tag.inner_text().strip(),
                            'price': price_tag.inner_text().strip(),
                            'product_name': product_name_tag.inner_text().strip()
                        })
                except Exception:
                    continue

            return {'offers': results or 'اطلاعاتی یافت نشد'}

        except Exception as e:
            return {'error': str(e)}

        finally:
            browser.close()
