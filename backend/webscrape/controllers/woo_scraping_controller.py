from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from webscrape.models import Product
from webscrape.services.woo_scraping_service import ScrapeService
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
            ScrapeService.save_offer(product, scraped_data, url)

            return Response(scraped_data, status=status.HTTP_200_OK)

        except ValueError as e:
            # این بخش به درستی خطای "No selector config found..." را مدیریت می‌کند
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f"Unexpected error in scraping: {e}")
            return Response({"error": "Unexpected error", "detail": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)