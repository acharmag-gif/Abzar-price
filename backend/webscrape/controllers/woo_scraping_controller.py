# webscrape/controllers/woo_scraping_controller.py
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from webscrape.models import Product
from webscrape.services.woo_scraping_service import ScrapeService
from webscrape.services.ingestion_service import ingest_offer
from webscrape.utils.scrap import parse_price
import logging

logger = logging.getLogger(__name__)

class ProductScrapeAPIView(APIView):
    def post(self, request):
        url = request.data.get("url")
        product_id = request.data.get("product_id")

        if not url:
            return Response({"error": "URL is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not product_id:
            return Response({"error": "product_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            product = Product.objects.get(id=product_id)
        except Product.DoesNotExist:
            return Response({"error": "Product not found."}, status=status.HTTP_404_NOT_FOUND)

        try:
            scraped_data = ScrapeService.scrape_product_info(url)
            final_price = parse_price(scraped_data.get("sale_price")) or parse_price(scraped_data.get("regular_price"))

            if final_price and final_price > 0:
                ingest_offer(
                    product_id=product.id,
                    source="selector",
                    source_ref=url,
                    base_price=final_price,
                    final_price=final_price,
                    metadata=scraped_data,
                )

            return Response(scraped_data, status=status.HTTP_200_OK)

        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f"Unexpected error in scraping: {e}")
            return Response({"error": "Unexpected error", "detail": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
