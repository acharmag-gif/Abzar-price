# webscrape/apps.py
from django.apps import AppConfig
import logging

logger = logging.getLogger(__name__)

class WebscrapeConfig(AppConfig):
    name = "webscrape"
    verbose_name = "Webscrape"

    def ready(self):
        # تضمین اینکه ماژول تسک‌ها هنگام load اپ ایمپورت بشه
        try:
            # import صریح ماژول تسک‌ها تا worker موقع startup آن را register کند
            import webscrape.tasks.price_review_tasks  # noqa: F401
        except Exception as e:
            # نباید اپ بالا نیاد؛ اما خطا ثبت میشه برای دیباگ
            logger.exception("Failed to import webscrape.tasks.price_review_tasks in ready(): %s", e)
