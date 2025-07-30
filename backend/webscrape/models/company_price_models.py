# models/company_price_models.py

from django.db import models
from .product_models import Product  # فرض بر این است که مدل Product در فایل product.py است

class CompanyPrice(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="company_prices")
    price = models.DecimalField(max_digits=15, decimal_places=2)
    carton_count = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

