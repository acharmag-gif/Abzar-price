# webscrape/controllers/torob_controller.py
# -*- coding: utf-8 -*-
from __future__ import annotations
import json
import logging

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from asgiref.sync import sync_to_async

from webscrape.models import Product
from webscrape.adapters.torob_adapter import scrape_with_playwright
from webscrape.services.ingestion_service import ingest_from_torob

logger = logging.getLogger(__name__)


@csrf_exempt
async def torob_scrape_view(request):
    """
    API → Scrape Torob در لحظه و بازگرداندن نتیجه در همان پاسخ (real-time).
    """
    if request.method != "POST":
        return JsonResponse({"ok": False, "error": "Method not allowed"}, status=405)

    try:
        data = json.loads(request.body)
        url = data.get("url")
        product_id = data.get("product_id")
    except Exception:
        return JsonResponse({"ok": False, "error": "Invalid JSON"}, status=400)

    if not url or not isinstance(url, str):
        return JsonResponse({"ok": False, "error": "Invalid URL"}, status=400)

    if not product_id or not isinstance(product_id, int):
        return JsonResponse({"ok": False, "error": "Invalid product_id"}, status=400)

    try:
        product = await sync_to_async(Product.objects.get)(id=product_id)
    except Product.DoesNotExist:
        return JsonResponse({"ok": False, "error": "Product not found"}, status=404)

    try:
        # 🚀 اجرای مستقیم Playwright
        result = await scrape_with_playwright(product.id, url)

        offers = result.get("offers", [])
        candidate_ids = result.get("candidate_ids", [])

        if offers:
            user_id = getattr(request.user, "id", None) if hasattr(request, "user") else None
            await sync_to_async(ingest_from_torob)(product, offers, url, user_id)

        return JsonResponse(
            {
                "ok": True,
                "product_id": product.id,
                "offers": offers,
                "candidates": candidate_ids,
            },
            status=200,
        )

    except Exception as e:
        logger.exception("[TorobController] Exception during scraping")
        return JsonResponse({"ok": False, "error": str(e)}, status=500)
