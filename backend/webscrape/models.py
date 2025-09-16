# webscrape/models.py
# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from datetime import timedelta, datetime
from typing import Optional, Any, Dict

import jdatetime
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import UniqueConstraint, Index, Q, CheckConstraint
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVectorField, SearchVector
from django.core.exceptions import ValidationError

logger = logging.getLogger(__name__)

# ======================================================================
# Helpers and Constants
# ======================================================================
DECIMAL_ZERO = Decimal("0")
DECIMAL_ONE = Decimal("1")
DECIMAL_HUNDRED = Decimal("100")


def _default_pending_expires():
    return timezone.now() + timedelta(days=7)

def _to_decimal(value: Any) -> Optional[Decimal]:
    """تبدیل ایمن به Decimal"""
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _quantize_currency(value: Optional[Decimal]) -> Optional[Decimal]:
    """کوانتایز کردن مقادیر ارزی"""
    if value is None:
        return None
    return value.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def _quantize_percent(value: Optional[Decimal]) -> Optional[Decimal]:
    """کوانتایز کردن درصدها"""
    if value is None:
        return None
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _clamp_percent(percent: Any) -> Decimal:
    """محدود کردن درصد بین 0 تا 100"""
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
    """محاسبه درصد تخفیف از قیمت‌ها"""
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
    """
    محاسبه کامل قیمت‌ها

    Returns:
        (regular_price, sale_price, discount_percent, final_price)
    """
    rp = _quantize_currency(_to_decimal(regular_price)) or DECIMAL_ZERO
    sp = _quantize_currency(_to_decimal(sale_price)) if sale_price is not None else None
    dp = _clamp_percent(discount_percent)

    # محاسبه قیمت فروش از درصد تخفیف
    if dp > DECIMAL_ZERO and rp > DECIMAL_ZERO:
        calculated_sale = rp * (DECIMAL_ONE - dp / DECIMAL_HUNDRED)
        sp = _quantize_currency(calculated_sale)
    else:
        # محاسبه درصد تخفیف از قیمت‌ها
        dp = _calc_discount_from_prices(rp, sp)

    # اعتبارسنجی نهایی
    if not rp or rp <= DECIMAL_ZERO or (sp is not None and sp >= rp):
        sp = None
        dp = DECIMAL_ZERO

    # قیمت نهایی
    final_price = sp if sp is not None and sp < rp else rp

    return rp, sp, dp, final_price


# ======================================================================
# Abstract Base Models
# ======================================================================
class TimestampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        abstract = True


class SoftDeleteModel(models.Model):
    """مدل پایه با قابلیت soft delete"""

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
# Core Store/Reference Models
# ======================================================================
class Site(TimestampedModel):
    """مدل سایت/فروشگاه"""

    name = models.CharField(max_length=255, unique=True)
    domain = models.URLField(unique=True)
    consumer_key = models.CharField(max_length=255)
    consumer_secret = models.CharField(max_length=255)
    is_active = models.BooleanField(default=True, db_index=True)
    is_reference = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)
    api_timeout = models.PositiveIntegerField(
        default=30, help_text="API timeout in seconds"
    )
    max_retries = models.PositiveIntegerField(default=3)
    rate_limit = models.PositiveIntegerField(default=100, help_text="Requests per hour")

    class Meta:
        indexes = [
            Index(fields=["is_active", "name"]),
            Index(fields=["is_reference"]),
        ]
        constraints = [
            CheckConstraint(
                check=Q(api_timeout__gte=1) & Q(api_timeout__lte=300),
                name="valid_api_timeout",
            ),
        ]

    def __str__(self):
        return self.name

    def get_api_base_url(self) -> str:
        return f"{self.domain.rstrip('/')}/wp-json/wc/v3"

    def clean(self):
        if not self.consumer_key or not self.consumer_secret:
            raise ValidationError("Consumer key and secret are required")
        if self.domain and not self.domain.startswith(("http://", "https://")):
            raise ValidationError("Domain must start with http:// or https://")


class SelectorConfig(TimestampedModel):
    """پیکربندی انتخابگرهای اسکرپ"""

    url_pattern = models.CharField(max_length=512, unique=True)
    shop_name = models.CharField(max_length=255, default="Unknown Shop", db_index=True)
    title_selector = models.TextField()
    price_selector = models.TextField()
    sale_price_selector = models.TextField(blank=True, null=True)

    is_active = models.BooleanField(default=True, db_index=True)
    confidence_score = models.DecimalField(
        max_digits=3,
        decimal_places=2,
        default=Decimal("0.8"),
        validators=[MinValueValidator(0), MaxValueValidator(1)],
    )

    class Meta:
        indexes = [
            Index(fields=["shop_name", "is_active"]),
            Index(fields=["confidence_score"]),
        ]

    def __str__(self):
        return f"{self.shop_name} - {self.url_pattern}"


class Category(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="categories")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)
    parent = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True)

    description = models.TextField(blank=True)
    image_url = models.URLField(max_length=1000, blank=True, null=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        verbose_name_plural = "Categories"
        constraints = [
            UniqueConstraint(
                fields=["site", "woo_id"], name="uniq_category_site_wooid"
            ),
        ]
        indexes = [
            Index(fields=["site", "is_active"]),
            Index(fields=["parent"]),
        ]


class Brand(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="brands")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)
    description = models.TextField(blank=True)
    image_url = models.URLField(max_length=1000, blank=True, null=True)
    is_active = models.BooleanField(default=True, db_index=True)


class Tag(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="tags")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)
    is_active = models.BooleanField(default=True, db_index=True)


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
    description = models.TextField(blank=True)
    category_hint = models.CharField(max_length=255, blank=True)
    brand_hint = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)


class Product(TimestampedModel):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="products")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=1000)
    permalink = models.URLField(max_length=1000, blank=True, null=True)
    type = models.CharField(max_length=100, default="simple")
    sku = models.CharField(max_length=255, blank=True, null=True, db_index=True)

    price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True, default=0
    )
    regular_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, default=0, blank=True
    )
    sale_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, null=True, blank=True
    )

    use_company_price = models.BooleanField(default=False)
    stock_quantity = models.IntegerField(default=0)
    stock_status = models.CharField(
        max_length=100, blank=True, null=True, default="instock"
    )
    manage_stock = models.BooleanField(default=False)

    search_vector = SearchVectorField(null=True)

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
    gallery_urls = models.JSONField(default=list, blank=True)

    status = models.CharField(max_length=100, default="draft", db_index=True)
    featured = models.BooleanField(default=False)

    short_description = models.TextField(blank=True)
    description = models.TextField(blank=True)

    class Meta:
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_product_site_wooid"),
        ]


class ProductPriceHistory(TimestampedModel):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="price_history"
    )
    price = models.DecimalField(max_digits=20, decimal_places=0)
    recorded_at = models.DateTimeField(auto_now_add=True, db_index=True)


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


class PartnerInventoryItem(TimestampedModel):
    list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.CASCADE, related_name="items"
    )
    reference = models.ForeignKey(
        ReferenceProduct, on_delete=models.CASCADE, related_name="partner_items"
    )

    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)

    is_available = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True, db_index=True)


# ======================================================================
# Price Review System
# ======================================================================
class PriceReviewLog(TimestampedModel):
    product = models.ForeignKey(
        "Product", on_delete=models.CASCADE, related_name="price_review_logs"
    )
    action = models.CharField(max_length=32)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )



class PriceReviewCandidate(TimestampedModel):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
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

    # 🔹 اضافه شده
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="decided_candidates",
        help_text="کاربری که وضعیت کاندید را تایید یا رد کرده",
    )

    decided_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="زمانی که تصمیم‌گیری روی این کاندید انجام شد",
    )

    expires_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="تاریخ انقضای این پیشنهاد",
    )

    is_invalid = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.product} - {self.source} ({self.final_price})"
