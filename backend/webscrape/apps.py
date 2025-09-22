from django.apps import AppConfig


class WebscrapeConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "webscrape"

    def ready(self):
        try:
            import webscrape.signals  # فقط اگر فایل وجود داشته باشه
        except ImportError:
            pass
