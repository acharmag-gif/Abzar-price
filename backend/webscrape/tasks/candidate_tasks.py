# webscrape/tasks/candidate_tasks.py
from celery import shared_task
from django.utils import timezone
from webscrape.models import Product
from webscrape.services.offer_ingest_service import ingest_offer
from webscrape.services.woo_scraping_service import ScrapeService
from webscrape.utils import parse_price

@shared_task
def scrape_and_ingest_offer(product_id: int, url: str, source: str = "selector"):
    """اسکرپ محصول و ذخیره به عنوان کاندید"""
    try:
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return {"error": f"Product {product_id} not found"}

    scraped = ScrapeService.scrape_product_info(url)
    final_price = parse_price(scraped.get("sale_price")) or parse_price(scraped.get("regular_price"))

    candidate = ingest_offer(
        product=product,
        source=source,
        source_ref=url,
        base_price=final_price,
        metadata=scraped,
    )

    return {"candidate_id": candidate.id, "final_price": str(candidate.final_price)}
