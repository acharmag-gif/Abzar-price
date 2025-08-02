from django.db import models

class Category(models.Model):
    site = models.ForeignKey('Site', on_delete=models.CASCADE)
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Brand(models.Model):
    site = models.ForeignKey('Site', on_delete=models.CASCADE)
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Tag(models.Model):
    site = models.ForeignKey('Site', on_delete=models.CASCADE)
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Product(models.Model):
    site = models.ForeignKey('Site', on_delete=models.CASCADE)
    site_product_id = models.IntegerField()
    name = models.CharField(max_length=1000)
    permalink = models.URLField(max_length=1000, blank=True, null=True)
    type = models.CharField(max_length=100)
    sku = models.CharField(max_length=255, blank=True, null=True)
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(max_digits=20, decimal_places=2, null=True, blank=True)
    stock_quantity = models.IntegerField(default=0)
    stock_status = models.CharField(max_length=100, blank=True, null=True)
    categories = models.ManyToManyField('Category', blank=True)
    brand = models.ForeignKey('Brand', on_delete=models.SET_NULL, null=True, blank=True)
    tags = models.ManyToManyField('Tag', blank=True)
    image_url = models.URLField(max_length=1000, blank=True, null=True)
    status = models.CharField(max_length=100)

    class Meta:
        unique_together = ['site', 'site_product_id']

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class ProductPriceHistory(models.Model):
    product = models.ForeignKey('Product', on_delete=models.CASCADE, related_name="price_history")
    price = models.DecimalField(max_digits=20, decimal_places=0)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-recorded_at"]
        indexes = [models.Index(fields=["product", "recorded_at"])]

    def __str__(self):
        return f"{self.product.name} - {self.price} at {self.recorded_at}"