from django.db import models
from .product_models import Brand, Product


class CompanyPriceList(models.Model):
    brand = models.ForeignKey(Brand, on_delete=models.CASCADE, related_name="price_lists")
    name = models.CharField(max_length=300)  # نام لیست قیمت (مثلاً "لیست قیمت تیر ۱۴۰۴")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.brand.name} - {self.name}"


class CompanyPriceItem(models.Model):
    price_list = models.ForeignKey(CompanyPriceList, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="company_price_items")
    company_price = models.DecimalField(max_digits=20, decimal_places=0)
    units_per_carton = models.PositiveIntegerField(null=True, blank=True)  # تعداد در کارتن، اختیاری

    class Meta:
        unique_together = ("price_list", "product")

    def __str__(self):
        return f"{self.product.name} - {self.company_price} ({self.price_list.name})"
