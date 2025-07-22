from django.db import models
import jdatetime


class Offer(models.Model):
    product = models.ForeignKey(
        "webscrape.Product", on_delete=models.CASCADE, related_name="offers"
    )
    shop_name = models.CharField(max_length=255, default="Unknown")
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0.0)
    product_name = models.CharField(max_length=255, default="Unnamed Product")
    url = models.URLField(max_length=500, default="https://example.com")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["product", "created_at"])]

    def __str__(self):
        return (
            f"{self.shop_name} - {self.price} - {self.product_name} ({self.created_at})"
        )

    def get_jalali_date(self):
        return jdatetime.datetime.fromgregorian(datetime=self.created_at).strftime(
            "%Y/%m/%d %H:%M"
        )
