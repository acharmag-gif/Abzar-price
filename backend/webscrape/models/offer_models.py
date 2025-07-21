from django.db import models
from .product_models import Product

class Offer(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='offers')
    shop_name = models.CharField(max_length=255, default="Unknown")              # Shop name
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0.0)    # Price
    product_name = models.CharField(max_length=255, default="Unnamed Product")   # Product name
    url = models.URLField(max_length=500, default="https://example.com")         # Torob product URL
    created_at = models.DateTimeField(auto_now_add=True)                         # Crawl timestamp

    def __str__(self):
        return f"{self.shop_name} - {self.price} - {self.product_name} ({self.created_at})"
