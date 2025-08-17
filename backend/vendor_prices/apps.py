from django.apps import AppConfig


class VendorPricesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "vendor_prices"

    def ready(self):
        # رجیستر سیگنال‌ها
        from . import signals
