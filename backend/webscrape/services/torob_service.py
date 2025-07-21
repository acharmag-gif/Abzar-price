import time
import chromedriver_autoinstaller
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from decimal import Decimal
from webscrape.models.offer_models import Offer

def scrape_torob(url, product):
    # نصب خودکار chromedriver
    chromedriver_autoinstaller.install()

    options = Options()
    options.add_argument('--headless')
    options.add_argument('--no-sandbox')
    options.add_argument('--disable-dev-shm-usage')
    options.add_argument('--disable-gpu')
    options.add_argument('--window-size=1920,1080')

    driver = webdriver.Chrome(options=options)
    try:
        driver.get(url)

        WebDriverWait(driver, 10).until(
            EC.presence_of_element_located((By.CLASS_NAME, 'product-sector-container'))
        )

        # فقط یک بار دکمه نمایش بیشتر رو کلیک کن اگر موجود بود
        try:
            show_more = WebDriverWait(driver, 3).until(
                EC.element_to_be_clickable((By.CLASS_NAME, 'show-more-btn'))
            )
            show_more.click()
            WebDriverWait(driver, 3).until(
                EC.presence_of_all_elements_located((By.CLASS_NAME, 'shop-card'))
            )
        except Exception:
            pass

        shops = driver.find_elements(By.CLASS_NAME, 'shop-card')
        results = []

        for shop in shops:
            try:
                name_tag = shop.find_element(By.CLASS_NAME, 'shop-name').text.strip()
                price_tag = shop.find_element(By.CLASS_NAME, 'price').text.strip()
                product_name_tag = shop.find_element(By.CLASS_NAME, 'product-name').text.strip()

                # تبدیل قیمت به فرمت اعشاری
                price_cleaned = ''.join(filter(str.isdigit, price_tag))  # فقط اعداد
                price = Decimal(price_cleaned) / 100  # تبدیل به تومان (فرض: قیمت به ریال)

                # ذخیره در دیتابیس
                offer = Offer.objects.create(
                    product=product,
                    shop_name=name_tag,
                    price=price,
                    product_name=product_name_tag,
                    url=url
                )

                results.append({
                    'shop_name': name_tag,
                    'price': str(price),
                    'product_name': product_name_tag,
                    'url': url,
                    'created_at': offer.created_at.isoformat()
                })
            except Exception:
                continue

        return {'offers': results or 'اطلاعاتی یافت نشد'}

    except Exception as e:
        return {'error': str(e)}

    finally:
        driver.quit()