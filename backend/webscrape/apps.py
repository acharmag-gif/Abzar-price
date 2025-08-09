from django.apps import AppConfig

class WebscrapeConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'webscrape'

    def ready(self):
        import webscrape.signals  # این خط برای فعال کردن سیگنال‌ها ضروری است
