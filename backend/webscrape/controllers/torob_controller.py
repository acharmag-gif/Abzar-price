# webscrape/controllers/torob_controller.py
from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from webscrape.models import Product
from webscrape.services.offer_ingest_service import ingest_offer
from webscrape.services.torob_service import scrape_torob
from webscrape.utils import parse_price

@csrf_exempt
def torob_scrape_view(request):
    if request.method != "POST":
        return JsonResponse({"error": "Method not allowed, only POST"}, status=405)

    try:
        data = json.loads(request.body)
        url = data.get("url")
        product_id = data.get("product_id")
    except Exception:
        return JsonResponse({"error": "Invalid JSON"}, status=400)

    if not url or not isinstance(url, str):
        return JsonResponse({"error": "Missing or invalid URL parameter"}, status=400)

    if not product_id or not isinstance(product_id, int):
        return JsonResponse({"error": "Missing or invalid product_id"}, status=400)

    try:
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return JsonResponse({"error": "Product not found"}, status=404)

    # اجرا
    result = scrape_torob(url)

    if "offers" in result and isinstance(result["offers"], list):
        for offer_data in result["offers"]:
            price = parse_price(offer_data.get("price", "0"))
            ingest_offer(
                product=product,
                source="torob",
                source_ref=url,
                base_price=price,
                metadata={
                    "shop_name": offer_data.get("shop_name", "Unknown"),
                    "product_name": offer_data.get("product_name", "Unnamed"),
                },
            )

    return JsonResponse(result)
