# webscrape/models.py
# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from datetime import timedelta
from typing import Optional, Any

import jdatetime
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import UniqueConstraint, Index, Q, CheckConstraint
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVectorField
from django.core.exceptions import ValidationError

logger = logging.getLogger(__name__)

# ======================================================================
# Helpers & Constants
# ======================================================================
DECIMAL_ZERO = Decimal("0")
DECIMAL_ONE = Decimal("1")
DECIMAL_HUNDRED = Decimal("100")


def _default_pending_expires():
    return timezone.now() + timedelta(days=7)


def _to_decimal(value: Any) -> Optional[Decimal]:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _quantize_currency(value: Optional[Decimal]) -> Optional[Decimal]:
    if value is None:
        return None
    return value.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def _quantize_percent(value: Optional[Decimal]) -> Optional[Decimal]:
    if value is None:
        return None
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _clamp_percent(percent: Any) -> Decimal:
    if percent is None:
        return DECIMAL_ZERO
    try:
        p = Decimal(str(percent))
        if p < DECIMAL_ZERO:
            return DECIMAL_ZERO
        if p > DECIMAL_HUNDRED:
            return DECIMAL_HUNDRED
        return _quantize_percent(p)
    except (InvalidOperation, ValueError, TypeError):
        return DECIMAL_ZERO


def _calc_discount_from_prices(
    regular: Optional[Decimal], sale: Optional[Decimal]
) -> Decimal:
    if not regular or not sale or regular <= DECIMAL_ZERO or sale >= regular:
        return DECIMAL_ZERO
    try:
        discount = (regular - sale) / regular * DECIMAL_HUNDRED
        return _clamp_percent(discount)
    except (InvalidOperation, ZeroDivisionError):
        return DECIMAL_ZERO


def _compute_prices(
    regular_price: Any, sale_price: Any, discount_percent: Any
) -> tuple[Decimal, Optional[Decimal], Decimal, Decimal]:
    rp = _quantize_currency(_to_decimal(regular_price)) or DECIMAL_ZERO
    sp = _quantize_currency(_to_decimal(sale_price)) if sale_price is not None else None
    dp = _clamp_percent(discount_percent)

    if dp > DECIMAL_ZERO and rp > DECIMAL_ZERO:
        sp = _quantize_currency(rp * (DECIMAL_ONE - dp / DECIMAL_HUNDRED))
    else:
        dp = _calc_discount_from_prices(rp, sp)

    if not rp or rp <= DECIMAL_ZERO or (sp is not None and sp >= rp):
        sp = None
        dp = DECIMAL_ZERO

    final_price = sp if sp is not None and sp < rp else rp
    return rp, sp, dp, final_price


# ======================================================================
# Base Models
# ======================================================================
class TimestampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        abstract = True


class SoftDeleteModel(models.Model):
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        abstract = True

    def soft_delete(self):
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(update_fields=["is_deleted", "deleted_at"])

    def restore(self):
        self.is_deleted = False
        self.deleted_at = None
        self.save(update_fields=["is_deleted", "deleted_at"])


# ======================================================================
# Core Store / Reference
# ======================================================================
class Site(TimestampedModel):
    name = models.CharField(max_length=255, unique=True)
    domain = models.URLField(unique=True)
    consumer_key = models.CharField(max_length=255)
    consumer_secret = models.CharField(max_length=255)
    is_active = models.BooleanField(default=True, db_index=True)
    is_reference = models.BooleanField(default=False)
    api_timeout = models.PositiveIntegerField(default=30)
    max_retries = models.PositiveIntegerField(default=3)
    rate_limit = models.PositiveIntegerField(default=100)

    class Meta:
        indexes = [
            Index(fields=["is_active", "name"]),
            Index(fields=["is_reference"]),
        ]

    def __str__(self):
        return self.name

    def get_api_base_url(self):
        return f"{self.domain.rstrip('/')}/wp-json/wc/v3"


class SelectorConfig(TimestampedModel):
    url_pattern = models.CharField(max_length=512, unique=True)
    shop_name = models.CharField(max_length=255, default="Unknown Shop", db_index=True)
    title_selector = models.TextField()
    price_selector = models.TextField()
    sale_price_selector = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True, db_index=True)

    def __str__(self):
        return f"{self.shop_name} - {self.url_pattern}"


class Category(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="categories")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)
    parent = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True)

    def __str__(self):
        return f"{self.site.name} - {self.name}"


class Brand(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="brands")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    def __str__(self):
        return f"{self.site.name} - {self.name}"


class Tag(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="tags")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    def __str__(self):
        return f"{self.site.name} - {self.name}"


class ReferenceProduct(TimestampedModel):
    sku = models.CharField(max_length=255, unique=True, db_index=True)
    name = models.CharField(max_length=255, blank=True, null=True)
    main_product = models.ForeignKey(
        "Product",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="main_reference_for",
    )

    def __str__(self):
        return f"{self.sku} - {self.name or 'بدون عنوان'}"


class Product(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="products")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=1000)
    permalink = models.URLField(max_length=1000, blank=True, null=True)
    type = models.CharField(max_length=100, default="simple")
    sku = models.CharField(max_length=255, blank=True, null=True, db_index=True)
    search_vector = SearchVectorField(null=True, blank=True)
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0, null=True)
    regular_price = models.DecimalField(
        max_digits=20, decimal_places=0, default=0, null=True
    )
    sale_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, null=True
    )
    use_company_price = models.BooleanField(default=False)
    stock_quantity = models.IntegerField(default=0)
    stock_status = models.CharField(
        max_length=100, blank=True, null=True, default="instock"
    )
    categories = models.ManyToManyField(Category, blank=True)
    brand = models.ForeignKey(Brand, on_delete=models.SET_NULL, null=True, blank=True)
    tags = models.ManyToManyField(Tag, blank=True)
    reference = models.ForeignKey(
        ReferenceProduct,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="related_products",
    )

    image_url = models.URLField(max_length=1000, blank=True, null=True)
    status = models.CharField(max_length=100, default="draft", db_index=True)

    class Meta:
        indexes = [
            GinIndex(fields=["search_vector"]),
        ]

    def get_final_price(self) -> Optional[Decimal]:
        """
        محاسبه قیمت نهایی محصول بر اساس regular_price و discount_percent یا sale_price.
        """
        if self.sale_price and self.sale_price > 0:
            return self.sale_price

        if self.discount_percent and self.regular_price:
            discounted = self.regular_price * (
                Decimal("1") - self.discount_percent / Decimal("100")
            )
            return discounted.quantize(Decimal("1"), rounding=ROUND_HALF_UP)

        return self.regular_price

    def __str__(self):
        return f"{self.site.name} - {self.name}"


class ProductPriceHistory(TimestampedModel):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="price_history"
    )
    price = models.DecimalField(max_digits=20, decimal_places=0)
    recorded_at = models.DateTimeField(auto_now_add=True, db_index=True)

    def __str__(self):
        return f"{self.product.name} - {self.price} at {self.recorded_at}"


# ======================================================================
# Users & Company Price
# ======================================================================
class CustomUser(AbstractUser, TimestampedModel):
    role = models.CharField(
        max_length=20,
        choices=[
            ("admin", "Admin"),
            ("user", "User"),
            ("vendor", "Vendor"),
            ("superadmin", "Superadmin"),
            ("reviewer", "Price Reviewer"),
        ],
        default="user",
    )
    phone_number = models.CharField(max_length=15, blank=True, null=True)
    preferences = models.JSONField(default=dict, blank=True)


class CompanyPrice(TimestampedModel):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="company_prices"
    )
    price = models.DecimalField(max_digits=15, decimal_places=0)
    is_available = models.BooleanField(default=True, db_index=True)
    carton_count = models.PositiveIntegerField(default=1, help_text="تعداد در هر کارتن")
    min_order_quantity = models.PositiveIntegerField(
        default=1, help_text="حداقل تعداد سفارش"
    )
    notes = models.TextField(blank=True, null=True)

    def __str__(self):
        return f"{self.product.name} - {self.price}"


# ======================================================================
# Partner Inventory
# ======================================================================
class PartnerInventoryList(TimestampedModel):
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="partner_inventory_list",
    )
    title = models.CharField(max_length=255, default="لیست همکار")
    is_active = models.BooleanField(default=True, db_index=True)

    def __str__(self):
        return f"{self.owner.username} - {self.title}"


from decimal import Decimal, ROUND_HALF_UP
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from django.db.models import Index



class PartnerInventoryItem(TimestampedModel):
    list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.CASCADE, related_name="items"
    )
    reference = models.ForeignKey(
        ReferenceProduct, on_delete=models.CASCADE, related_name="partner_items"
    )

    # قیمت‌ها
    regular_price = models.DecimalField(  # 🔑 قیمت اصلی
        max_digits=20,
        decimal_places=0,
        null=True,
        blank=True,
        help_text="قیمت اصلی (بدون تخفیف)",
    )
    sale_price = models.DecimalField(  # 🔑 قیمت فروش بعد از تخفیف
        max_digits=20,
        decimal_places=0,
        null=True,
        blank=True,
        help_text="قیمت فروش بعد از تخفیف (اختیاری)",
    )
    discount_percent = models.DecimalField(  # 🔑 اگر sale_price خالی بود → محاسبه
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="درصد تخفیف (اگر sale_price داده نشود)",
    )
    price = models.DecimalField(  # 🔑 فیلد نهایی
        max_digits=20,
        decimal_places=0,
        null=True,
        blank=True,
        help_text="قیمت نهایی برای نمایش/ذخیره",
    )

    # وضعیت
    is_available = models.BooleanField(default=True, help_text="موجودی فعال/غیرفعال")
    is_active = models.BooleanField(default=True, db_index=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        unique_together = ("list", "reference")
        indexes = [
            Index(fields=["is_active", "is_available"]),
        ]

    def __str__(self):
        return f"{self.list.owner.username} – {self.reference.sku}"

    def save(self, *args, **kwargs):
        """
        محاسبه price (بر اساس regular_price و sale_price یا discount_percent)
        """
        if self.regular_price:
            if not self.sale_price and self.discount_percent:
                try:
                    self.sale_price = (
                        Decimal(self.regular_price)
                        * (Decimal("100") - Decimal(self.discount_percent))
                        / Decimal("100")
                    ).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
                except Exception:
                    self.sale_price = None

            # 🔑 قیمت نهایی
            self.price = (
                self.sale_price
                if self.sale_price and self.sale_price > 0
                else self.regular_price
            )
        else:
            self.price = None

        super().save(*args, **kwargs)

    @property
    def has_company_price(self) -> bool:
        return CompanyPrice.objects.filter(
            product__reference=self.reference, is_available=True
        ).exists()


# ======================================================================
# Price Review
# ======================================================================


class PriceReviewCandidate(TimestampedModel):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("expired", "Expired"),
    ]

    product = models.ForeignKey(
        "Product", on_delete=models.CASCADE, related_name="candidates"
    )
    source = models.CharField(max_length=32, db_index=True)
    source_ref = models.TextField(blank=True, null=True)
    base_price = models.DecimalField(max_digits=20, decimal_places=0)
    final_price = models.DecimalField(max_digits=20, decimal_places=0)
    status = models.CharField(
        max_length=16, choices=STATUS_CHOICES, default="pending", db_index=True
    )
    metadata = models.JSONField(default=dict, blank=True)

    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="decided_candidates",
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    is_invalid = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.product} - {self.source} ({self.final_price})"


class PriceReviewLog(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    candidate = models.ForeignKey(
        PriceReviewCandidate, on_delete=models.CASCADE, null=True
    )
    action = models.CharField(max_length=50)
    source = models.CharField(max_length=50, null=True, blank=True)
    source_ref = models.TextField(null=True, blank=True)  # لینک‌های بلند Torob
    final_price = models.DecimalField(
        max_digits=12, decimal_places=0, null=True, blank=True
    )
    note = models.TextField(blank=True, null=True)
    actor_user_id = models.IntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
