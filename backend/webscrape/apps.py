from django.apps import AppConfig
import importlib

class WebscrapeConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "webscrape"

    def ready(self):
        try:
            importlib.import_module("webscrape.signals")
        except ModuleNotFoundError:
            # اگر signals.py وجود نداشت، مشکلی نیست
            pass
