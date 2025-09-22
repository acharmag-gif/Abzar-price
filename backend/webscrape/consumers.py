# webscrape/consumers.py
import json
import logging
from channels.generic.websocket import AsyncWebsocketConsumer
from asgiref.sync import sync_to_async
from django.apps import apps
from webscrape.adapters.torob_adapter import scrape_with_playwright
from webscrape.services.ingestion_service import ingest_offer  # 👈 مستقیم استفاده می‌کنیم

logger = logging.getLogger(__name__)


class TorobScrapeConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        await self.accept()
        await self.send(json.dumps({"ok": True, "message": "Connected to scraper"}))

    async def disconnect(self, close_code):
        logger.info(f"WebSocket disconnected: {close_code}")

    async def receive(self, text_data):
        try:
            payload = json.loads(text_data)
            url = payload.get("url")
            product_id = payload.get("product_id")

            if not url or not isinstance(url, str):
                await self.send(json.dumps({"ok": False, "error": "Invalid URL"}))
                return

            if not product_id or not isinstance(product_id, int):
                await self.send(json.dumps({"ok": False, "error": "Invalid product_id"}))
                return

            Product = apps.get_model("webscrape", "Product")
            try:
                product = await sync_to_async(Product.objects.get)(id=product_id)
            except Product.DoesNotExist:
                await self.send(json.dumps({"ok": False, "error": "Product not found"}))
                return

            await self.send(json.dumps({"ok": True, "message": "Scraping started"}))

            # 🕷️ scrape
            data = await scrape_with_playwright(product_id, url)
            offers = data.get("offers", [])

            if not offers:
                await self.send(json.dumps({"ok": False, "error": "No offers found"}))
                return

            PriceReviewCandidate = apps.get_model("webscrape", "PriceReviewCandidate")

            # 🚀 دونه‌دونه پردازش و ارسال
            from webscrape.utils.scrap import parse_price

            # 🚀 دونه‌دونه پردازش و ارسال
            for offer in offers:
                raw_price = offer.get("price") or offer.get("price_text")
                price = int(parse_price(raw_price) or 0)
                if price <= 0:
                    continue

                cand_id = await sync_to_async(ingest_offer)(
                    product_id=product.id,
                    source="torob",
                    source_ref=url,
                    base_price=price,
                    final_price=price,
                    metadata={
                        "shop": offer.get("shop_name"),
                        "product_name": offer.get("product_name"),
                    },
                    auto_enter_pending=True,
                )
                if cand_id:
                    cand = await sync_to_async(PriceReviewCandidate.objects.get)(id=cand_id)
                    await self.send(json.dumps({
                        "ok": True,
                        "offer": {
                            "id": cand.id,
                            "price": str(cand.final_price),
                            "created_at": cand.created_at.isoformat(),
                            "source": cand.source,
                            "shop_name": cand.metadata.get("shop") if cand.metadata else None,
                            "url": cand.source_ref,
                        }
                    }))


            # ✅ پایان
            await self.send(json.dumps({"ok": True, "done": True}))

        except Exception as e:
            logger.exception("[TorobScrapeConsumer] Exception during scraping")
            await self.send(json.dumps({"ok": False, "error": str(e)}))
