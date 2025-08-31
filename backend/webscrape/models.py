# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from decimal import Decimal, ROUND_HALF_UP
from datetime import timedelta

import jdatetime
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.db.models import UniqueConstraint
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

logger = logging.getLogger(__name__)

# ======================================================================
# Helpers (پایدار و یکجا)
# ======================================================================
_D = lambda x: Decimal(str(x)) if x is not None else None

def _q0(v: Decimal | None) -> Decimal | None:
    if v is None:
        return None
    return v.quantize(Decimal("1"), rounding=ROUND_HALF_UP)

def _q2(v: Decimal | None) -> Decimal | None:
    if v is None:
        return None
    return v.quantize(Decimal("1.00"), rounding=ROUND_HALF_UP)

def _clamp_percent(p: Decimal | None) -> Decimal:
    if p is None:
        return Decimal("0")
    if p < 0:
        return Decimal("0")
    if p > Decimal("100"):
        return Decimal("100")
    return _q2(p)

def _calc_discount_from_prices(regular: Decimal | None, sale: Decimal | None) -> Decimal:
    if regular is None or sale is None:
        return Decimal("0")
    if regular <= 0 or sale >= regular:
        return Decimal("0")
    try:
        p = (regular - sale) / regular * Decimal("100")
        return _clamp_percent(p)
    except Exception:
        return Decimal("0")

def _compute_prices(regular_price, sale_price, discount_percent):
    """
    ورودی‌ها می‌توانند عدد/رشته/Decimal باشند.
    خروجی: (regular, sale, discount%, final_price) همگی کوانتایز‌شده.
    """
    rp = _q0(_D(regular_price) or Decimal("0"))
    sp = _q0(_D(sale_price)) if sale_price is not None else None
    dp = _clamp_percent(_D(discount_percent))

    # اگر درصد داده شده باشد، sale را از آن بساز؛ وگرنه درصد را از regular/sale محاسبه کن
    if dp > 0:
        sp_calc = rp * (Decimal("1") - dp / Decimal("100"))
        sp = _q0(sp_calc)
    else:
        dp = _calc_discount_from_prices(rp, sp)

    # اعتبارسنجی نهایی
    if not rp or rp <= 0 or (sp is not None and sp >= rp):
        sp = None
        dp = Decimal("0")

    final_price = sp if sp is not None and (rp and sp < rp) else (rp or Decimal("0"))
    return rp or Decimal("0"), sp, _q2(dp), _q0(final_price)

# ======================================================================
# هسته‌ی فروشگاه/مرجع
# ======================================================================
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
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_category_site_wooid"),
        ]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Brand(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    class Meta:
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_brand_site_wooid"),
        ]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class Tag(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=300)
    slug = models.SlugField(max_length=300)

    class Meta:
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_tag_site_wooid"),
        ]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

class ReferenceProduct(models.Model):
    sku = models.CharField(max_length=255, unique=True)
    name = models.CharField(max_length=255, blank=True, null=True)
    main_product = models.ForeignKey(
        "Product",
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name="main_reference_for",
    )

    def __str__(self):
        return f"{self.sku} - {self.name or 'بدون عنوان'}"

class Product(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=1000)
    permalink = models.URLField(max_length=1000, blank=True, null=True)
    type = models.CharField(max_length=100)
    sku = models.CharField(max_length=255, blank=True, null=True)

    # صفر اعشار = واحد پولی پایه (مثلاً تومان)
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="درصد تخفیف محصول",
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
        ReferenceProduct, on_delete=models.SET_NULL,
        null=True, blank=True, related_name="related_products",
    )

    class Meta:
        constraints = [
            UniqueConstraint(fields=["site", "woo_id"], name="uniq_product_site_wooid"),
        ]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["reference"]),
        ]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

    def calculate_prices(self):
        """منطق یکدست محاسبه‌ی قیمت/تخفیف"""
        if self.use_company_price:
            latest_cp = self.company_prices.order_by("-created_at").first()
            if latest_cp:
                rp = _q0(_D(latest_cp.price)) or Decimal("0")
                rp, sp, dp, fp = _compute_prices(rp, None, self.discount_percent)
            else:
                rp, sp, dp, fp = Decimal("0"), None, Decimal("0"), Decimal("0")
        else:
            rp, sp, dp, fp = _compute_prices(self.regular_price, self.sale_price, self.discount_percent)

        self.regular_price = rp
        self.sale_price = sp
        self.discount_percent = dp
        self.price = fp

    def save(self, *args, **kwargs):
        """
        بدون سیگنال: اگر قیمت عوض شده بود، تاریخچه ثبت می‌کنیم.
        """
        old_price = None
        if self.pk:
            try:
                old_price = type(self).objects.only("price").get(pk=self.pk).price
            except type(self).DoesNotExist:
                old_price = None

        self.calculate_prices()
        super().save(*args, **kwargs)

        # تاریخچهٔ قیمت بعد از ذخیره (id لازم است)
        if old_price is None or self.price != old_price:
            try:
                ProductPriceHistory.objects.create(product=self, price=self.price)
            except Exception as e:
                logger.warning(f"ProductPriceHistory create failed for {self.pk}: {e}")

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
    price = models.DecimalField(max_digits=12, decimal_places=0, default=0)
    regular_price = models.DecimalField(max_digits=12, decimal_places=0, null=True, blank=True)
    sale_price = models.DecimalField(max_digits=12, decimal_places=0, null=True, blank=True)
    product_name = models.CharField(max_length=255, default="Unnamed Product")
    url = models.URLField(max_length=500, default="https://example.com")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "webscrape_offer"
        indexes = [models.Index(fields=["product", "created_at"])]

    def __str__(self):
        return f"{self.shop_name} - {self.price} - {self.product_name} ({self.created_at})"

    def get_jalali_date(self):
        dt = timezone.localtime(self.created_at)
        return jdatetime.datetime.fromgregorian(datetime=dt).strftime("%Y/%m/%d %H:%M")

# ======================================================================
# کاربر سفارشی و قیمت شرکتی
# ======================================================================
class CustomUser(AbstractUser):
    role = models.CharField(
        max_length=20,
        choices=[("admin","Admin"),("user","User"),("vendor","Vendor"),("superadmin","Superadmin")],
        default="user", verbose_name=_("Role"),
        help_text=_("User role in the system (e.g., Admin, User, Vendor, Superadmin)"),
    )
    phone_number = models.CharField(max_length=15, blank=True, null=True, verbose_name=_("Phone Number"))
    created_at = models.DateTimeField(auto_now_add=True, verbose_name=_("Created At"))
    updated_at = models.DateTimeField(auto_now=True, verbose_name=_("Updated At"))

    class Meta:
        verbose_name = _("User")
        verbose_name_plural = _("Users")

    def __str__(self):
        return self.username

class CompanyPrice(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="company_prices")
    price = models.DecimalField(max_digits=15, decimal_places=0)
    carton_count = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["product", "-created_at"])]

    def __str__(self):
        return f"{self.product.name} - {self.price} - {self.created_at}"

# ======================================================================
# لیست همکار و آیتم‌هایش
# ======================================================================
class PartnerInventoryList(models.Model):
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="partner_inventory_list",
    )
    title = models.CharField(max_length=255, default="لیست همکار")
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["is_active"]),
            models.Index(fields=["updated_at"]),
        ]

    def __str__(self):
        return f"{self.owner.username} - {self.title}"

class PartnerInventoryItem(models.Model):
    list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.CASCADE, related_name="items"
    )
    reference = models.ForeignKey(
        ReferenceProduct, on_delete=models.CASCADE, related_name="partner_items"
    )

    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)

    is_available = models.BooleanField(default=True)
    enabled      = models.BooleanField(default=True)   # کنترل دستی کاربر
    is_active    = models.BooleanField(default=True)   # نتیجهٔ enabled & تاریخ & موجودی

    valid_until = models.DateField(null=True, blank=True)
    note = models.CharField(max_length=500, blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            UniqueConstraint(fields=["list", "reference"], name="uniq_partneritem_list_reference"),
        ]
        indexes = [
            models.Index(fields=["list"]),
            models.Index(fields=["reference"]),
            models.Index(fields=["is_active"]),
            models.Index(fields=["enabled"]),
            models.Index(fields=["is_available"]),
            models.Index(fields=["valid_until"]),
            models.Index(fields=["updated_at"]),
        ]

    def __str__(self):
        return f"{self.list.owner.username} – {self.reference.sku}"

    # --- قیمت شرکتی از محصول مرجع ---
    def get_company_regular(self) -> Decimal:
        prod = getattr(self.reference, "main_product", None)
        if not prod:
            return Decimal("0")
        latest_cp = prod.company_prices.order_by("-created_at").first()
        if latest_cp:
            return _q0(_D(latest_cp.price) or Decimal("0")) or Decimal("0")
        return Decimal("0")

    # --- اعمال قیمت شرکتی با درصد فعلی یا ورودی ---
    def apply_company_price(self, discount_percent: Decimal | None = None):
        rp = self.get_company_regular()
        if discount_percent is None:
            discount_percent = self.discount_percent
        rp, sp, dp, fp = _compute_prices(rp, None, discount_percent)
        self.regular_price = rp
        self.sale_price = sp
        self.discount_percent = dp
        self.price = fp

    # --- باز‌محاسبه‌ی داخلی ---
    def recalc(self):
        rp, sp, dp, fp = _compute_prices(self.regular_price, self.sale_price, self.discount_percent)
        self.regular_price, self.sale_price, self.discount_percent, self.price = (rp, sp, dp, fp)
        date_ok = (self.valid_until is None) or (self.valid_until >= timezone.localdate())
        auto_ok = bool(self.is_available) and date_ok
        self.is_active = bool(self.enabled) and auto_ok

    def save(self, *args, **kwargs):
        self.recalc()
        super().save(*args, **kwargs)

# ======================================================================
# Mirror / تغییرات خودکار-نظارتی (بدون سیگنال)
# ======================================================================
class MirrorBinding(models.Model):
    """
    برای هر ReferenceProduct دقیقاً یک منبع لیست همکار انتخاب می‌شود (انحصاری).
    فقط ادمین/سوپرادمین می‌توانند ایجاد/تغییر دهند.
    """
    reference = models.OneToOneField(
        ReferenceProduct, on_delete=models.CASCADE, related_name="mirror_binding"
    )
    source_list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.PROTECT, related_name="mirror_bindings"
    )
    enabled = models.BooleanField(default=True)
    paused = models.BooleanField(default=False)

    # آخرین اسنپ‌شات دیده‌شده برای تشخیص تغییر
    last_seen_regular = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    last_seen_sale = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    last_seen_discount = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    last_seen_price = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    last_seen_available = models.BooleanField(null=True, blank=True)
    last_seen_hash = models.CharField(max_length=64, blank=True, null=True, db_index=True)
    last_sync_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["source_list"]),
            models.Index(fields=["enabled"]),
            models.Index(fields=["paused"]),
            models.Index(fields=["updated_at"]),
        ]

    def __str__(self):
        return f"MirrorBinding<{self.reference_id} -> list {self.source_list_id}>"

def _default_pending_expires():
    # مطابق نیاز: یک هفته
    return timezone.now() + timedelta(days=7)

class MirrorPendingChange(models.Model):
    """
    فقط یک Pending باز به‌ازای هر reference (OneToOne).
    """
    STATUS = (
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("expired", "Expired"),
        ("auto_applied", "Auto Applied"),
    )
    reference = models.OneToOneField(
        ReferenceProduct, on_delete=models.CASCADE, related_name="mirror_pending"
    )
    source_list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.PROTECT, related_name="+"
    )

    # اسنپ‌شات از آیتم همکار (مقادیر «to»)
    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    is_available = models.BooleanField(default=True)

    detected_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(default=_default_pending_expires)
    status = models.CharField(max_length=16, choices=STATUS, default="pending")
    applied_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    decided_note = models.CharField(max_length=500, blank=True, null=True)

    class Meta:
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["expires_at"]),
            models.Index(fields=["detected_at"]),
        ]

    def __str__(self):
        return f"MirrorPending<{self.reference_id} {self.status}>"

    # ---------- سازگاری: diff به‌شکل property ----------
    def _last_seen_map(self):
        """
        from-values را (اگر Binding موجود بود) از last_seen_* می‌خواند.
        نبود هم اشکال ندارد.
        """
        try:
            b = self.reference.mirror_binding
        except Exception:
            b = None
        return {
            "regular_price": getattr(b, "last_seen_regular", None),
            "sale_price": getattr(b, "last_seen_sale", None),
            "discount_percent": getattr(b, "last_seen_discount", None),
            "price": getattr(b, "last_seen_price", None),
            "is_available": getattr(b, "last_seen_available", None),
        }

    @property
    def diff(self) -> dict:
        """
        خروجی به فرم:
        {"regular_price": {"from": X, "to": Y}, ...}
        «to» از فیلدهای خود پندینگ خوانده می‌شود.
        """
        frm = self._last_seen_map()
        out = {}
        for k in ("regular_price", "sale_price", "discount_percent", "price", "is_available"):
            if hasattr(self, k):
                to_val = getattr(self, k)
                # اگر مقدار to تعیین نشده، داخل diff نیاور
                if to_val is not None:
                    out[k] = {"from": frm.get(k), "to": to_val}
        return out

    @diff.setter
    def diff(self, value):
        """
        ست‌کردن dict روی .diff باعث می‌شود «to» روی فیلدهای پندینگ بنشیند.
        """
        if not isinstance(value, dict):
            return
        for k in ("regular_price", "sale_price", "discount_percent", "price", "is_available"):
            if k in value:
                v = value[k]
                if isinstance(v, dict):
                    v = v.get("to", None)
                setattr(self, k, v)

class MirrorChangeLog(models.Model):
    """
    تاریخچهٔ عملیات میرور (detect/approve/reject/expire/auto_apply/switch/pause/resume/force_apply)
    """
    ACTION = (
        ("detect", "Detect"),
        ("approve", "Approve"),
        ("reject", "Reject"),
        ("expire", "Expire"),
        ("auto_apply", "Auto Apply"),
        ("switch_source", "Switch Source"),
        ("pause", "Pause"),
        ("resume", "Resume"),
        ("force_apply", "Force Apply"),
    )
    reference = models.ForeignKey(ReferenceProduct, on_delete=models.CASCADE, related_name="mirror_logs")
    source_list = models.ForeignKey(PartnerInventoryList, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    action = models.CharField(max_length=32, choices=ACTION)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    # مقادیر قبل/بعد (اختیاری)
    before_regular = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    before_sale = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    before_discount = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    before_price = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    before_available = models.BooleanField(null=True, blank=True)

    after_regular = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    after_sale = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    after_discount = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    after_price = models.DecimalField(max_digits=20, decimal_places=0, null=True, blank=True)
    after_available = models.BooleanField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["reference", "created_at"])]

    def __str__(self):
        return f"MirrorLog<{self.reference_id} {self.action}>"
