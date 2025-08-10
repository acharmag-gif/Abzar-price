from django.db import models
from decimal import Decimal
from django.core.validators import MinValueValidator, MaxValueValidator
from django.contrib.auth import get_user_model

User = get_user_model()

class VendorPriceList(models.Model):
    vendor = models.OneToOneField(User, on_delete=models.CASCADE, limit_choices_to={'role': 'vendor'}, related_name='price_list')
    created_at = models.DateTimeField(auto_now_add=True)
    expiration_date = models.DateField(null=True, blank=True)
    active = models.BooleanField(default=True)

    def __str__(self):
        return f"Price List for {self.vendor.username}"

class VendorPriceItem(models.Model):
    price_list = models.ForeignKey(VendorPriceList, on_delete=models.CASCADE, related_name='items')
    reference_product = models.ForeignKey('webscrape.ReferenceProduct', on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=15, decimal_places=2)
    discount_percentage = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)]
    )

    class Meta:
        unique_together = ['price_list', 'reference_product']

    def __str__(self):
        return f"{self.reference_product.name} - Price: {self.price} - Discount: {self.discount_percentage}%"
