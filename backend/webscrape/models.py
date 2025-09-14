# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from datetime import timedelta, datetime
from typing import Optional, Any, Dict
import hashlib

import jdatetime
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.core.cache import cache
from django.db import models, transaction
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


def _default_pending_expires() -> datetime:
    """تاریخ انقضای پیش‌فرض برای تغییرات در انتظار"""
    return timezone.now() + timedelta(days=14)


# ======================================================================
# Abstract Base Models
# ======================================================================
class TimestampedModel(models.Model):
    """مدل پایه با timestamp"""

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
        """حذف نرم"""
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(update_fields=["is_deleted", "deleted_at"])

    def restore(self):
        """بازیابی"""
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

    # تنظیمات اضافی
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
        """دریافت URL پایه API"""
        return f"{self.domain.rstrip('/')}/wp-json/wc/v3"

    def clean(self):
        """اعتبارسنجی مدل"""
        if not self.consumer_key or not self.consumer_secret:
            raise ValidationError("Consumer key and secret are required")

        if self.domain and not self.domain.startswith(("http://", "https://")):
            raise ValidationError("Domain must start with http:// or https://")

    def get_cache_key(self, suffix: str = "") -> str:
        """دریافت کلید کش"""
        return f"site:{self.id}:{suffix}" if suffix else f"site:{self.id}"


class SelectorConfig(TimestampedModel):
    """پیکربندی انتخابگرهای اسکرپ"""

    url_pattern = models.CharField(max_length=512, unique=True)
    shop_name = models.CharField(max_length=255, default="Unknown Shop", db_index=True)
    title_selector = models.TextField()
    price_selector = models.TextField()
    sale_price_selector = models.TextField(blank=True, null=True)

    # تنظیمات اضافی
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

    def clean(self):
        """اعتبارسنجی مدل"""
        if not self.title_selector or not self.price_selector:
            raise ValidationError("Title and price selectors are required")


class Category(TimestampedModel):
    """دسته‌بندی محصولات"""

    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="categories")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)
    parent = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True)

    # اطلاعات اضافی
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

    def __str__(self):
        return f"{self.site.name} - {self.name}"

    def get_full_path(self) -> str:
        """دریافت مسیر کامل دسته‌بندی"""
        if self.parent:
            return f"{self.parent.get_full_path()} > {self.name}"
        return self.name


class Brand(TimestampedModel):
    """برند محصولات"""

    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="brands")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    # اطلاعات اضافی
    description = models.TextField(blank=True)
    image_url = models.URLField(max_length=1000, blank=True, null=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_brand_site_wooid"),
        ]
        indexes = [
            Index(fields=["site", "is_active"]),
            Index(fields=["name"]),
        ]

    def __str__(self):
        return f"{self.site.name} - {self.name}"


class Tag(TimestampedModel):
    """برچسب محصولات"""

    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="tags")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_tag_site_wooid"),
        ]
        indexes = [
            Index(fields=["site", "is_active"]),
        ]

    def __str__(self):
        return f"{self.site.name} - {self.name}"


class ReferenceProduct(TimestampedModel):
    """محصول مرجع برای یکسان‌سازی"""

    sku = models.CharField(max_length=255, unique=True, db_index=True)
    name = models.CharField(max_length=255, blank=True, null=True)
    main_product = models.ForeignKey(
        "Product",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="main_reference_for",
    )

    # اطلاعات اضافی
    description = models.TextField(blank=True)
    category_hint = models.CharField(max_length=255, blank=True)
    brand_hint = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        indexes = [
            Index(fields=["sku", "is_active"]),
            Index(fields=["main_product"]),
        ]

    def __str__(self):
        return f"{self.sku} - {self.name or 'بدون عنوان'}"

    def get_related_products_count(self) -> int:
        """تعداد محصولات مرتبط"""
        return self.related_products.filter(status__in=["publish", "draft"]).count()


class Product(TimestampedModel):
    """مدل اصلی محصول"""

    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="products")
    woo_id = models.IntegerField()
    name = models.CharField(max_length=1000)
    permalink = models.URLField(max_length=1000, blank=True, null=True)
    type = models.CharField(max_length=100, default="simple")
    sku = models.CharField(max_length=255, blank=True, null=True, db_index=True)

    # قیمت‌گذاری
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
        max_digits=5,
        decimal_places=2,
        default=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="درصد تخفیف محصول",
    )

    # تنظیمات قیمت‌گذاری
    use_company_price = models.BooleanField(default=False)

    # موجودی
    stock_quantity = models.IntegerField(default=0)
    stock_status = models.CharField(
        max_length=100, blank=True, null=True, default="instock"
    )
    manage_stock = models.BooleanField(default=False)

    # جستجو
    search_vector = SearchVectorField(null=True)

    # روابط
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

    # رسانه
    image_url = models.URLField(max_length=1000, blank=True, null=True)
    gallery_urls = models.JSONField(default=list, blank=True)

    # وضعیت
    status = models.CharField(max_length=100, default="draft", db_index=True)
    featured = models.BooleanField(default=False)

    # اطلاعات اضافی
    short_description = models.TextField(blank=True)
    description = models.TextField(blank=True)
    weight = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    dimensions = models.JSONField(default=dict, blank=True)

    # متادیتا
    meta_title = models.CharField(max_length=255, blank=True)
    meta_description = models.TextField(blank=True)

    class Meta:
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_product_site_wooid"),
            CheckConstraint(check=Q(stock_quantity__gte=0), name="non_negative_stock"),
        ]
        indexes = [
            Index(fields=["status", "featured"]),
            Index(fields=["reference", "status"]),
            Index(fields=["site", "status"]),
            Index(fields=["brand", "status"]),
            Index(fields=["sku"]),
            GinIndex(fields=["search_vector"]),
        ]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

    def calculate_prices(self) -> None:
        """محاسبه قیمت‌ها بر اساس قوانین کسب‌وکار"""
        if self.use_company_price:
            latest_cp = self.company_prices.order_by("-created_at").first()
            if latest_cp:
                regular = (
                    _quantize_currency(_to_decimal(latest_cp.price)) or DECIMAL_ZERO
                )
                regular, sale, discount, final = _compute_prices(
                    regular, None, self.discount_percent
                )
            else:
                regular = sale = final = DECIMAL_ZERO
                discount = DECIMAL_ZERO
        else:
            regular, sale, discount, final = _compute_prices(
                self.regular_price, self.sale_price, self.discount_percent
            )

        self.regular_price = regular
        self.sale_price = sale
        self.discount_percent = discount
        self.price = final

    def update_search_vector(self) -> None:
        """به‌روزرسانی بردار جستجو"""
        search_text = " ".join(
            filter(
                None,
                [
                    self.name,
                    self.sku,
                    self.short_description,
                    self.brand.name if self.brand else "",
                ],
            )
        )

        self.search_vector = (
            SearchVector("name", weight="A")
            + SearchVector("sku", weight="B")
            + SearchVector("short_description", weight="C")
        )

    def save(self, *args, **kwargs):
        """ذخیره با محاسبات اضافی"""
        old_price = None
        if self.pk:
            try:
                old_instance = type(self).objects.only("price").get(pk=self.pk)
                old_price = old_instance.price
            except type(self).DoesNotExist:
                old_price = None

        # محاسبه قیمت‌ها
        self.calculate_prices()

        # به‌روزرسانی بردار جستجو
        self.update_search_vector()

        super().save(*args, **kwargs)

        # ایجاد تاریخچه قیمت
        if old_price is None or self.price != old_price:
            self._create_price_history()

    def _create_price_history(self) -> None:
        """ایجاد رکورد تاریخچه قیمت"""
        try:
            if self.price and self.price > DECIMAL_ZERO:
                ProductPriceHistory.objects.create(product=self, price=self.price)
        except Exception as e:
            logger.warning(f"Failed to create price history for product {self.pk}: {e}")

    def get_final_price(self) -> Decimal:
        """دریافت قیمت نهایی"""
        return (
            self.sale_price
            if self.sale_price and self.sale_price < self.regular_price
            else self.regular_price or DECIMAL_ZERO
        )

    def is_on_sale(self) -> bool:
        """بررسی اینکه آیا محصول در حراج است"""
        return bool(
            self.sale_price
            and self.regular_price
            and self.sale_price < self.regular_price
        )

    def get_discount_amount(self) -> Decimal:
        """مقدار تخفیف"""
        if self.is_on_sale():
            return self.regular_price - self.sale_price
        return DECIMAL_ZERO

    def clean(self):
        """اعتبارسنجی مدل"""
        if self.regular_price and self.regular_price < 0:
            raise ValidationError("Regular price cannot be negative")

        if self.sale_price and self.sale_price < 0:
            raise ValidationError("Sale price cannot be negative")

        if (
            self.sale_price
            and self.regular_price
            and self.sale_price >= self.regular_price
        ):
            raise ValidationError("Sale price must be less than regular price")


class ProductPriceHistory(TimestampedModel):
    """تاریخچه قیمت محصولات"""

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="price_history"
    )
    price = models.DecimalField(max_digits=20, decimal_places=0)
    recorded_at = models.DateTimeField(auto_now_add=True, db_index=True)

    # اطلاعات اضافی
    source = models.CharField(max_length=50, default="system")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-recorded_at"]
        indexes = [
            Index(fields=["product", "recorded_at"]),
            Index(fields=["recorded_at"]),
        ]

    def __str__(self):
        return f"{self.product.name} - {self.price} at {self.recorded_at}"

    def get_jalali_date(self) -> str:
        """تاریخ جلالی"""
        dt = timezone.localtime(self.recorded_at)
        return jdatetime.datetime.fromgregorian(datetime=dt).strftime("%Y/%m/%d %H:%M")


class Offer(TimestampedModel):
    """پیشنهادات قیمت از اسکرپرها"""

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="offers"
    )
    shop_name = models.CharField(max_length=255, default="Unknown", db_index=True)
    price = models.DecimalField(max_digits=12, decimal_places=0, default=0)
    regular_price = models.DecimalField(
        max_digits=12, decimal_places=0, null=True, blank=True
    )
    sale_price = models.DecimalField(
        max_digits=12, decimal_places=0, null=True, blank=True
    )
    product_name = models.CharField(max_length=255, default="Unnamed Product")
    url = models.URLField(max_length=500, default="https://example.com")

    # اطلاعات کیفیت
    confidence_score = models.DecimalField(
        max_digits=3,
        decimal_places=2,
        default=Decimal("0.5"),
        validators=[MinValueValidator(0), MaxValueValidator(1)],
    )
    is_verified = models.BooleanField(default=False)

    # متادیتا
    scraper_version = models.CharField(max_length=50, blank=True)
    raw_data = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "webscrape_offer"
        indexes = [
            Index(fields=["product", "created_at"]),
            Index(fields=["shop_name", "created_at"]),
            Index(fields=["confidence_score"]),
            Index(fields=["is_verified"]),
        ]

    def __str__(self):
        return (
            f"{self.shop_name} - {self.price} - {self.product_name} ({self.created_at})"
        )

    def get_jalali_date(self) -> str:
        """تاریخ جلالی"""
        dt = timezone.localtime(self.created_at)
        return jdatetime.datetime.fromgregorian(datetime=dt).strftime("%Y/%m/%d %H:%M")

    def get_final_price(self) -> Decimal:
        """قیمت نهایی"""
        return self.sale_price or self.price or DECIMAL_ZERO

    def is_reliable(self) -> bool:
        """بررسی قابلیت اعتماد"""
        return self.confidence_score >= Decimal("0.7") or self.is_verified


# ======================================================================
# Users & Company Price
# ======================================================================
class CustomUser(AbstractUser, TimestampedModel):
    """کاربر سفارشی"""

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
        verbose_name=_("Role"),
        help_text=_("User role in the system"),
    )
    phone_number = models.CharField(
        max_length=15, blank=True, null=True, verbose_name=_("Phone Number")
    )

    # تنظیمات کاربر
    preferences = models.JSONField(default=dict, blank=True)
    timezone = models.CharField(max_length=50, default="Asia/Tehran")
    language = models.CharField(max_length=10, default="fa")

    # آمار
    reviews_count = models.PositiveIntegerField(default=0)
    last_activity = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = _("User")
        verbose_name_plural = _("Users")
        indexes = [
            Index(fields=["role", "is_active"]),
            Index(fields=["last_activity"]),
        ]

    def __str__(self):
        return self.username

    def update_last_activity(self):
        """به‌روزرسانی آخرین فعالیت"""
        self.last_activity = timezone.now()
        self.save(update_fields=["last_activity"])

    def can_review_prices(self) -> bool:
        """بررسی مجوز بررسی قیمت"""
        return self.role in ["admin", "superadmin", "reviewer"] and self.is_active


class CompanyPrice(TimestampedModel):
    """قیمت‌های شرکت"""

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="company_prices"
    )
    price = models.DecimalField(max_digits=15, decimal_places=0)
    carton_count = models.PositiveIntegerField(default=1)
    is_available = models.BooleanField(default=True, db_index=True)

    # اطلاعات اضافی
    supplier = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)
    valid_until = models.DateField(null=True, blank=True)

    # کاربر ثبت‌کننده
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="company_prices",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            Index(fields=["product", "-created_at"]),
            Index(fields=["is_available"]),
            Index(fields=["valid_until"]),
        ]

    def __str__(self):
        return f"{self.product.name} - {self.price} - {self.created_at}"

    def is_valid(self) -> bool:
        """بررسی اعتبار قیمت"""
        if not self.is_available:
            return False
        if self.valid_until and self.valid_until < timezone.now().date():
            return False
        return True


# ======================================================================
# Partner Inventory
# ======================================================================
class PartnerInventoryList(TimestampedModel):
    """لیست موجودی همکاران"""

    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="partner_inventory_list",
    )
    title = models.CharField(max_length=255, default="لیست همکار")
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True, db_index=True)

    # تنظیمات
    auto_sync = models.BooleanField(default=False)
    sync_frequency = models.PositiveIntegerField(default=24, help_text="Hours")
    last_sync = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            Index(fields=["is_active", "owner"]),
            Index(fields=["updated_at"]),
            Index(fields=["last_sync"]),
        ]

    def __str__(self):
        return f"{self.owner.username} - {self.title}"

    def get_items_count(self) -> int:
        """تعداد آیتم‌های فعال"""
        return self.items.filter(is_active=True).count()

    def needs_sync(self) -> bool:
        """بررسی نیاز به همگام‌سازی"""
        if not self.auto_sync or not self.last_sync:
            return False

        next_sync = self.last_sync + timedelta(hours=self.sync_frequency)
        return timezone.now() >= next_sync


class PartnerInventoryItem(TimestampedModel):
    """آیتم موجودی همکار"""

    list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.CASCADE, related_name="items"
    )
    reference = models.ForeignKey(
        ReferenceProduct, on_delete=models.CASCADE, related_name="partner_items"
    )

    # قیمت‌گذاری
    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)

    # وضعیت
    is_available = models.BooleanField(default=True)
    enabled = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True, db_index=True)

    # اعتبار
    valid_until = models.DateField(null=True, blank=True)
    note = models.CharField(max_length=500, blank=True, null=True)

    # موجودی
    stock_quantity = models.PositiveIntegerField(default=0)
    min_order_quantity = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [
            UniqueConstraint(
                fields=["list", "reference"], name="uniq_partneritem_list_reference"
            ),
        ]
        indexes = [
            Index(fields=["list", "is_active"]),
            Index(fields=["reference", "is_active"]),
            Index(fields=["is_available", "enabled"]),
            Index(fields=["valid_until"]),
            Index(fields=["updated_at"]),
        ]

    def __str__(self):
        return f"{self.list.owner.username} – {self.reference.sku}"

    def get_company_regular(self) -> Decimal:
        """دریافت قیمت اصلی شرکت"""
        main_product = getattr(self.reference, "main_product", None)
        if not main_product:
            return DECIMAL_ZERO

        latest_cp = (
            main_product.company_prices.filter(is_available=True)
            .order_by("-created_at")
            .first()
        )

        if latest_cp and latest_cp.is_valid():
            return _quantize_currency(_to_decimal(latest_cp.price)) or DECIMAL_ZERO

        return DECIMAL_ZERO

    def apply_company_price(self, discount_percent: Optional[Decimal] = None) -> None:
        """اعمال قیمت شرکت"""
        company_price = self.get_company_regular()
        if discount_percent is None:
            discount_percent = self.discount_percent

        regular, sale, discount, final = _compute_prices(
            company_price, None, discount_percent
        )

        self.regular_price = regular
        self.sale_price = sale
        self.discount_percent = discount
        self.price = final

    def recalc(self) -> None:
        """محاسبه مجدد قیمت‌ها و وضعیت"""
        # محاسبه قیمت‌ها
        regular, sale, discount, final = _compute_prices(
            self.regular_price, self.sale_price, self.discount_percent
        )

        self.regular_price = regular
        self.sale_price = sale
        self.discount_percent = discount
        self.price = final

        # محاسبه وضعیت فعال
        date_valid = (
            self.valid_until is None or self.valid_until >= timezone.now().date()
        )
        auto_active = self.is_available and date_valid
        self.is_active = self.enabled and auto_active

    def save(self, *args, **kwargs):
        """ذخیره با محاسبات"""
        self.recalc()
        super().save(*args, **kwargs)

    def is_expired(self) -> bool:
        """بررسی انقضا"""
        return self.valid_until is not None and self.valid_until < timezone.now().date()


# ======================================================================
# Mirror System
# ======================================================================
class MirrorBinding(TimestampedModel):
    """اتصال آینه‌ای برای همگام‌سازی خودکار"""

    reference = models.OneToOneField(
        ReferenceProduct, on_delete=models.CASCADE, related_name="mirror_binding"
    )
    source_list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.PROTECT, related_name="mirror_bindings"
    )
    enabled = models.BooleanField(default=True, db_index=True)
    paused = models.BooleanField(default=False)

    # آخرین وضعیت مشاهده شده
    last_seen_regular = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    last_seen_sale = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    last_seen_discount = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True
    )
    last_seen_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    last_seen_available = models.BooleanField(null=True, blank=True)
    last_seen_hash = models.CharField(
        max_length=64, blank=True, null=True, db_index=True
    )
    last_sync_at = models.DateTimeField(null=True, blank=True)

    # اطلاعات ایجاد
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    class Meta:
        indexes = [
            Index(fields=["source_list", "enabled"]),
            Index(fields=["enabled", "paused"]),
            Index(fields=["last_sync_at"]),
        ]

    def __str__(self):
        return f"MirrorBinding<{self.reference_id} -> list {self.source_list_id}>"

    def calculate_hash(self, item: PartnerInventoryItem) -> str:
        """محاسبه hash برای تشخیص تغییرات"""
        data = f"{item.regular_price}:{item.sale_price}:{item.discount_percent}:{item.is_available}"
        return hashlib.md5(data.encode()).hexdigest()

    def has_changes(self, item: PartnerInventoryItem) -> bool:
        """بررسی وجود تغییرات"""
        current_hash = self.calculate_hash(item)
        return current_hash != self.last_seen_hash

    def update_last_seen(self, item: PartnerInventoryItem) -> None:
        """به‌روزرسانی آخرین وضعیت مشاهده شده"""
        self.last_seen_regular = item.regular_price
        self.last_seen_sale = item.sale_price
        self.last_seen_discount = item.discount_percent
        self.last_seen_price = item.price
        self.last_seen_available = item.is_available
        self.last_seen_hash = self.calculate_hash(item)
        self.last_sync_at = timezone.now()


class MirrorPendingChange(TimestampedModel):
    """تغییرات در انتظار تایید آینه"""

    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("expired", "Expired"),
        ("auto_applied", "Auto Applied"),
    ]

    reference = models.OneToOneField(
        ReferenceProduct, on_delete=models.CASCADE, related_name="mirror_pending"
    )
    source_list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.PROTECT, related_name="+"
    )

    # قیمت‌های جدید
    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    is_available = models.BooleanField(default=True)

    # وضعیت
    detected_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(default=_default_pending_expires)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="pending")
    applied_at = models.DateTimeField(null=True, blank=True)

    # تصمیم‌گیرنده
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    decided_note = models.CharField(max_length=500, blank=True, null=True)

    class Meta:
        indexes = [
            Index(fields=["status", "expires_at"]),
            Index(fields=["detected_at"]),
        ]

    def __str__(self):
        return f"MirrorPending<{self.reference_id} {self.status}>"

    def is_expired(self) -> bool:
        """بررسی انقضا"""
        return timezone.now() > self.expires_at

    def can_auto_apply(self) -> bool:
        """بررسی امکان اعمال خودکار"""
        # منطق پیچیده‌تر برای تصمیم‌گیری خودکار
        return False  # فعلاً غیرفعال


class MirrorChangeLog(TimestampedModel):
    """لاگ تغییرات آینه"""

    ACTION_CHOICES = [
        ("detect", "Detect"),
        ("approve", "Approve"),
        ("reject", "Reject"),
        ("expire", "Expire"),
        ("auto_apply", "Auto Apply"),
        ("switch_source", "Switch Source"),
        ("pause", "Pause"),
        ("resume", "Resume"),
        ("force_apply", "Force Apply"),
    ]

    reference = models.ForeignKey(
        ReferenceProduct, on_delete=models.CASCADE, related_name="mirror_logs"
    )
    source_list = models.ForeignKey(
        PartnerInventoryList,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    action = models.CharField(max_length=32, choices=ACTION_CHOICES)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    # قیمت‌های قبل
    before_regular = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    before_sale = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    before_discount = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True
    )
    before_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    before_available = models.BooleanField(null=True, blank=True)

    # قیمت‌های بعد
    after_regular = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    after_sale = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    after_discount = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True
    )
    after_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    after_available = models.BooleanField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            Index(fields=["reference", "created_at"]),
            Index(fields=["action", "created_at"]),
        ]

    def __str__(self):
        return f"MirrorLog<{self.reference_id} {self.action}>"


# ======================================================================
# Price Review System
# ======================================================================
class PriceReviewLog(TimestampedModel):
    """لاگ بررسی قیمت"""

    ACTIONS = [
        ("approve", "Approve"),
        ("reject", "Reject"),
        ("sync_start", "Sync Start"),
        ("sync_success", "Sync Success"),
        ("sync_failed", "Sync Failed"),
        ("auto_rejected", "Auto Rejected"),
        ("auto_rejected_nullified", "Auto Rejected Nullified"),
    ]

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="price_review_logs"
    )
    action = models.CharField(max_length=32, choices=ACTIONS, db_index=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="price_review_logs",
    )

    # منبع
    source = models.CharField(max_length=32, blank=True, null=True)
    source_ref = models.CharField(max_length=128, blank=True, null=True)

    # قیمت‌ها
    base_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )
    adjustment_percent = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True
    )
    final_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )

    # تسک
    task_id = models.CharField(max_length=64, blank=True, null=True, db_index=True)

    # اطلاعات اضافی
    notes = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            Index(fields=["product", "created_at"]),
            Index(fields=["action", "created_at"]),
            Index(fields=["actor", "created_at"]),
            Index(fields=["task_id"]),
        ]

    def __str__(self):
        return f"PriceReviewLog<{self.product_id} {self.action}>"

    def get_jalali_date(self) -> str:
        """تاریخ جلالی"""
        dt = timezone.localtime(self.created_at)
        return jdatetime.datetime.fromgregorian(datetime=dt).strftime("%Y/%m/%d %H:%M")


class PriceReviewCandidate(TimestampedModel):
    """کاندیدای بررسی قیمت"""

    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
    ]

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="candidates"
    )
    source = models.CharField(max_length=32, db_index=True)
    source_ref = models.CharField(max_length=512, blank=True, null=True)

    # قیمت‌ها
    base_price = models.DecimalField(max_digits=12, decimal_places=2)
    final_price = models.DecimalField(max_digits=12, decimal_places=2)
    adjustment_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)

    # وضعیت
    status = models.CharField(
        max_length=20, choices=STATUS_CHOICES, default="pending", db_index=True
    )

    # تصمیم‌گیری
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="decided_candidates",
    )
    decided_at = models.DateTimeField(null=True, blank=True)

    # اطلاعات اضافی
    confidence_score = models.DecimalField(
        max_digits=3,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(1)],
    )
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        indexes = [
            Index(fields=["product", "source", "source_ref"]),
            Index(fields=["status", "created_at"]),
            Index(fields=["decided_by", "decided_at"]),
        ]
        constraints = [
            CheckConstraint(
                check=Q(base_price__gte=0) & Q(final_price__gte=0),
                name="non_negative_prices",
            ),
        ]

    def __str__(self):
        return f"PriceReviewCandidate<{self.product_id} {self.source} {self.status}>"

    def is_pending(self) -> bool:
        """بررسی وضعیت در انتظار"""
        return self.status == "pending"

    def get_age_days(self) -> int:
        """سن کاندید به روز"""
        return (timezone.now() - self.created_at).days

    def is_expired(self, expiry_days: int = 14) -> bool:
        """بررسی انقضا"""
        return self.get_age_days() > expiry_days
