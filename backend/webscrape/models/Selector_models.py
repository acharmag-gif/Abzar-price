from django.db import models

class SelectorConfig(models.Model):
    site = models.ForeignKey('Site', on_delete=models.CASCADE)
    shop_name = models.CharField(max_length=255)
    url_pattern = models.CharField(max_length=512)
    title_selector = models.CharField(max_length=1025)
    price_selector = models.CharField(max_length=1025)

    def __str__(self):
        return f"{self.shop_name} ({self.url_pattern})"