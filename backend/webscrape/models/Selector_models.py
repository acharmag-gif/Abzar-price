from django.db import models

class SelectorConfig(models.Model):
    shop_name = models.CharField(max_length=255,)  # اضافه شد
    url_pattern = models.CharField(max_length=512)
    title_selector = models.CharField(max_length=1025)
    price_selector = models.CharField(max_length=1025)

    def __str__(self):
        return f"{self.site_name} ({self.url_pattern})"
