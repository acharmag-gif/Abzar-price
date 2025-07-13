import requests
from bs4 import BeautifulSoup
from urllib.parse import urlparse
from webscrape.models.domin import SiteSelector

def find_matching_selector(url: str):
    parsed_domain = urlparse(url).netloc.lower().replace('www.', '')
    selectors = SiteSelector.objects.all()
    for selector in selectors:
        if parsed_domain == selector.domain or parsed_domain.endswith('.' + selector.domain):
            return selector
    return None

def scrape_url_with_selector(url: str, selector: SiteSelector):
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, 'html.parser')

        title_tag = soup.select_one(selector.title_selector)
        price_tag = soup.select_one(selector.price_selector)

        title = title_tag.get_text(strip=True) if title_tag else 'نام محصول پیدا نشد'
        price = price_tag.get_text(strip=True) if price_tag else 'قیمت پیدا نشد'

        return {
            'source': selector.domain,
            'title': title,
            'price': price,
        }
    except Exception as e:
        return {'error': str(e)}

def scrape_wordpress(url: str):
    selector = find_matching_selector(url)
    if not selector:
        return {'error': 'هیچ سلکتوری برای این دامنه پیدا نشد'}
    return scrape_url_with_selector(url, selector)
