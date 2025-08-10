from django.db import models
from decimal import Decimal
from django.core.validators import MinValueValidator, MaxValueValidator
from django.core.exceptions import ValidationError
from django.contrib.auth.models import AbstractUser
from django.utils.translation import gettext_lazy as _
import jdatetime
import logging

logger = logging.getLogger(__name__)

class Site(models.Model):
    name = models.CharField(max_length=255)
    domain = models.URLField(unique=True)
    consumer_key = models.CharField(max_length=255)
    consumer_secret = models.CharField(max_length=255)
    is_active = models.BooleanField(default=True)
    is_reference = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    def get_api_base_url(self):
        return f"{self.domain.rstrip('/')}/wp-json/wc/v3"

class SelectorConfig(models.Model):
    url_pattern = models.CharField(max_length=512, unique=True)
    shop_name = models.CharField(max_length=255, default="Unknown Shop")
    title_selector = models.TextField()
    price_selector = models.TextField()
    sale_price_selector = models.TextField(blank=True, null=True)

    def __str__(self):
        return f"{self.shop_name} - {self.url_pattern}"

class Category(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    class Meta:
        unique_together = ["site", "woo_id"]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Brand(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    class Meta:
        unique_together = ["site", "woo_id"]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Tag(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    class Meta:
        unique_together = ["site", "woo_id"]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Product(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=1000)
    permalink = models.URLField(max_length=1000, blank=True, null=True)
    type = models.CharField(max_length=100)
    sku = models.CharField(max_length=255, blank=True, null=True)
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)  # تغییر به decimal_places=0
    discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="درصد تخفیف محصول"
    )
    use_company_price = models.BooleanField(default=False)
    stock_quantity = models.IntegerField(default=0)
    stock_status = models.CharField(max_length=100, blank=True, null=True)
    categories = models.ManyToManyField(Category, blank=True)
    brand = models.ForeignKey(Brand, on_delete=models.SET_NULL, null=True, blank=True)
    tags = models.ManyToManyField(Tag, blank=True)
    image_url = models.URLField(max_length=1000, blank=True, null=True)
    status = models.CharField(max_length=100)
    reference = models.ForeignKey(
        "ReferenceProduct",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="related_products",
    )

    class Meta:
        unique_together = ["site", "woo_id"]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

    def calculate_prices(self):
        """محاسبه regular_price، sale_price و price بر اساس use_company_price و discount_percent"""
        if self.use_company_price:
            latest_company_price = self.company_prices.order_by('-created_at').first()
            if latest_company_price:
                # تبدیل CompanyPrice.price به عدد صحیح
                self.regular_price = Decimal(str(latest_company_price.price)).quantize(Decimal('1'))
                if self.discount_percent > 0:
                    discount_amount = (self.discount_percent / 100) * self.regular_price
                    self.sale_price = (self.regular_price - discount_amount).quantize(Decimal('1'))
                    self.sale_price = max(Decimal('0'), self.sale_price)
                else:
                    self.sale_price = None
                logger.info(f"محصول {self.id}: regular_price={self.regular_price}, sale_price={self.sale_price}, discount_percent={self.discount_percent}")
            else:
                self.regular_price = Decimal('0')
                self.sale_price = None
                logger.warning(f"هیچ CompanyPrice برای محصول {self.id} یافت نشد.")
        else:
            if self.regular_price and self.sale_price is not None:
                try:
                    discount = ((self.regular_price - self.sale_price) / self.regular_price) * 100
                    self.discount_percent = round(Decimal(str(discount)), 2)
                except ZeroDivisionError:
                    self.discount_percent = Decimal('0')
            else:
                self.discount_percent = Decimal('0')
                self.sale_price = None
            logger.info(f"محصول {self.id}: use_company_price=False, regular_price={self.regular_price}, sale_price={self.sale_price}")

        # تنظیم price برای ووکامرس
        self.price = self.sale_price if self.sale_price is not None and self.sale_price < self.regular_price else self.regular_price
        logger.info(f"محصول {self.id}: price نهایی={self.price}")

    def save(self, *args, **kwargs):
        self.calculate_prices()
        super().save(*args, **kwargs)

class ProductPriceHistory(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="price_history")
    price = models.DecimalField(max_digits=20, decimal_places=0)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-recorded_at"]
        indexes = [models.Index(fields=["product", "recorded_at"])]

    def __str__(self):
        return f"{self.product.name} - {self.price} at {self.recorded_at}"

class Offer(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="offers")
    shop_name = models.CharField(max_length=255, default="Unknown")
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0.0)
    regular_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    sale_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    product_name = models.CharField(max_length=255, default="Unnamed Product")
    url = models.URLField(max_length=500, default="https://example.com")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "webscrape_offer"
        indexes = [models.Index(fields=["product", "created_at"])]

    def __str__(self):
        return f"{self.shop_name} - {self.price} - {self.product_name} ({self.created_at})"

    def get_jalali_date(self):
        from datetime import datetime
        return jdatetime.datetime.fromgregorian(datetime=self.created_at).strftime("%Y/%m/%d %H:%M")

class CustomUser(AbstractUser):
    role = models.CharField(
        max_length=20,
        choices=[
            ("admin", "Admin"),
            ("user", "User"),
            ("vendor", "Vendor"),
        ],
        default="user",
        verbose_name=_("Role"),
        help_text=_("User role in the system (e.g., Admin, User, Vendor)"),
    )
    phone_number = models.CharField(
        max_length=15,
        blank=True,
        null=True,
        verbose_name=_("Phone Number"),
        help_text=_("User phone number for contact"),
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name=_("Created At"),
        help_text=_("Date and time when the user was created"),
    )
    updated_at = models.DateTimeField(
        auto_now=True,
        verbose_name=_("Updated At"),
        help_text=_("Date and time when the user was last updated"),
    )

    class Meta:
        verbose_name = _("User")
        verbose_name_plural = _("Users")

    def __str__(self):
        return self.username

class CompanyPrice(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="company_prices")
    price = models.DecimalField(max_digits=15, decimal_places=2)
    carton_count = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.product.name} - {self.price} - {self.created_at}"

class ReferenceProduct(models.Model):
    sku = models.CharField(max_length=255, unique=True)
    name = models.CharField(max_length=255, blank=True, null=True)
    main_product = models.ForeignKey(
        Product,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="main_reference_for",
    )

    def __str__(self):
        return f"{self.sku} - {self.name or 'بدون عنوان'}"