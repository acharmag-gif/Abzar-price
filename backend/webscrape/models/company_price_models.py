from django.db import models
from django.utils import timezone
from ..models.product_models import Product, Brand


class CompanyPriceList(models.Model):
    brand = models.ForeignKey(
        Brand, on_delete=models.CASCADE, related_name="price_lists"
    )
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f"{self.brand.name} - {self.name} ({self.created_at.date()})"


class CompanyPriceItem(models.Model):
    price_list = models.ForeignKey(
        "CompanyPriceList", related_name="items", on_delete=models.CASCADE
    )
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    company_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    units_per_carton = models.IntegerField(null=True, blank=True)

    def __str__(self):
        return f"{self.product.name} in {self.price_list.name}"


class CompanyPriceHistory(models.Model):
    company_price_item = models.ForeignKey(
        CompanyPriceItem, on_delete=models.CASCADE, related_name="price_histories"
    )
    company_price = models.DecimalField(max_digits=12, decimal_places=0, null=True, blank=True)
    units_per_carton = models.IntegerField(null=True, blank=True)
    recorded_at = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f"{self.company_price_item.product.name} - {self.company_price} on {self.recorded_at.date()}"