# webscrape/consumers.py
import json
import logging
from channels.generic.websocket import AsyncWebsocketConsumer
from asgiref.sync import sync_to_async
from webscrape.models import Product
from webscrape.adapters.torob_adapter import scrape_with_playwright
from webscrape.services.ingestion_service import ingest_from_torob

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
                await self.send(
                    json.dumps({"ok": False, "error": "Invalid product_id"})
                )
                return

            exists = await sync_to_async(Product.objects.filter(id=product_id).exists)()
            if not exists:
                await self.send(json.dumps({"ok": False, "error": "Product not found"}))
                return

            await self.send(json.dumps({"ok": True, "message": "Scraping started"}))

            # اجرای مستقیم Playwright (async)
            data = await scrape_with_playwright(product_id, url)
            offers = data.get("offers", [])

            if not offers:
                await self.send(json.dumps({"ok": False, "error": "No offers found"}))
                return

            # پردازش و ارسال real-time هر پیشنهاد
            for offer in offers:
                try:
                    candidate_id = await sync_to_async(ingest_from_torob)(
                        product_id, [offer], url
                    )
                    await self.send(
                        json.dumps(
                            {
                                "ok": True,
                                "offer": offer,
                                "candidate_id": candidate_id,
                            }
                        )
                    )
                except Exception as e:
                    logger.exception("[TorobScrapeConsumer] Error ingesting offer")
                    await self.send(
                        json.dumps({"ok": False, "error": str(e), "offer": offer})
                    )

            # پایان کار
            await self.send(json.dumps({"ok": True, "done": True}))

        except Exception as e:
            logger.exception("[TorobScrapeConsumer] Exception during scraping")
            await self.send(json.dumps({"ok": False, "error": str(e)}))
