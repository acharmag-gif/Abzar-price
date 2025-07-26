from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from decimal import Decimal
import re

from webscrape.services.woo_scraping_service import scrape_product_info
from webscrape.models.product_models import Product
from webscrape.models.offer_models import Offer


def parse_price(price_str):
    """تبدیل قیمت از رشته به Decimal بدون کاراکتر غیر عددی"""
    try:
        clean = re.sub(r'[^\d.]', '', price_str)
        return Decimal(clean)
    except Exception:
        return Decimal('0.0')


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
            data = scrape_product_info(url)

            # اینجا shop_name از خود scrape میاد
            shop_name = data.get("shop_name", "Unknown")

            Offer.objects.create(
                product=product,
                shop_name=shop_name,
                price=parse_price(data.get("price", "0")),
                product_name=data.get("product_name", "Unnamed Product"),
                url=url,
            )

            return Response(data, status=status.HTTP_200_OK)

        except Product.DoesNotExist:
            return Response({"error": "Product not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            return Response({"error": "Unexpected error", "detail": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
