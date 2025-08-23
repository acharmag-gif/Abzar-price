from django.db import models
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from django.core.validators import MinValueValidator, MaxValueValidator
from django.core.exceptions import ValidationError
from django.contrib.auth.models import AbstractUser
from django.utils.translation import gettext_lazy as _
import jdatetime
import logging
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)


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


def _calc_discount_from_prices(
    regular: Decimal | None, sale: Decimal | None
) -> Decimal:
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
    rp = _q0(_D(regular_price) or Decimal("0"))
    sp = _q0(_D(sale_price)) if sale_price is not None else None
    dp = _clamp_percent(_D(discount_percent))

    if dp > 0:
        sp_calc = rp * (Decimal("1") - dp / Decimal("100"))
        sp = _q0(sp_calc)
    else:
        dp = _calc_discount_from_prices(rp, sp)

    if not rp or rp <= 0 or (sp is not None and sp >= rp):
        sp = None
        dp = Decimal("0")

    final_price = sp if sp is not None and (rp and sp < rp) else rp or Decimal("0")
    return rp or Decimal("0"), sp, _q2(dp), _q0(final_price)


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

    def __str__(self):
        return f"{self.owner.username} - {self.title}"


class PartnerInventoryItem(models.Model):
    list = models.ForeignKey(
        PartnerInventoryList, on_delete=models.CASCADE, related_name="items"
    )
    reference = models.ForeignKey(
        "ReferenceProduct", on_delete=models.CASCADE, related_name="partner_items"
    )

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

    is_available = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)

    valid_until = models.DateField(null=True, blank=True)
    note = models.CharField(max_length=500, blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("list", "reference")

    def __str__(self):
        return f"{self.list.owner.username} – {self.reference.sku}"

    def get_company_regular(self) -> Decimal:
        prod = getattr(self.reference, "main_product", None)
        if not prod:
            return Decimal("0")
        latest_cp = prod.company_prices.order_by("-created_at").first()
        if latest_cp:
            return _q0(_D(latest_cp.price) or Decimal("0")) or Decimal("0")
        return Decimal("0")

    def apply_company_price(self, discount_percent: Decimal | None = None):
        rp = self.get_company_regular()
        rp, sp, dp, fp = _compute_prices(rp, None, discount_percent)
        self.regular_price = rp
        self.sale_price = sp
        self.discount_percent = dp
        self.price = fp

    def recalc(self):
        rp, sp, dp, fp = _compute_prices(
            self.regular_price, self.sale_price, self.discount_percent
        )
        self.regular_price, self.sale_price, self.discount_percent, self.price = (
            rp,
            sp,
            dp,
            fp,
        )
        self.is_active = bool(self.is_available) and (
            self.valid_until is None or self.valid_until >= timezone.localdate()
        )

    def save(self, *args, **kwargs):
        self.recalc()
        super().save(*args, **kwargs)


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


class ReferenceProduct(models.Model):
    sku = models.CharField(max_length=255, unique=True)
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


class Product(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE)
    woo_id = models.IntegerField()
    name = models.CharField(max_length=1000)
    permalink = models.URLField(max_length=1000, blank=True, null=True)
    type = models.CharField(max_length=100)
    sku = models.CharField(max_length=255, blank=True, null=True)

    price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    regular_price = models.DecimalField(max_digits=20, decimal_places=0, default=0)
    sale_price = models.DecimalField(
        max_digits=20, decimal_places=0, null=True, blank=True
    )

    discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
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
        ReferenceProduct,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="related_products",
    )

    class Meta:
        unique_together = ["site", "woo_id"]

    def __str__(self):
        return f"{self.site.name} - {self.name}"

    @staticmethod
    def _to_decimal(val):
        if val is None:
            return None
        try:
            return Decimal(str(val))
        except (InvalidOperation, ValueError, TypeError):
            return None

    @staticmethod
    def _q0(val: Decimal | None) -> Decimal | None:
        if val is None:
            return None
        return val.quantize(Decimal("1"), rounding=ROUND_HALF_UP)

    @staticmethod
    def _q2(val: Decimal | None) -> Decimal | None:
        if val is None:
            return None
        return val.quantize(Decimal("1.00"), rounding=ROUND_HALF_UP)

    @staticmethod
    def _clamp_percent(p: Decimal | None) -> Decimal:
        if p is None:
            return Decimal("0")
        if p < 0:
            return Decimal("0")
        if p > Decimal("100"):
            return Decimal("100")
        return Product._q2(p)

    def _recompute_discount_from_prices(
        self, regular: Decimal | None, sale: Decimal | None
    ) -> Decimal:
        if regular is None or sale is None:
            return Decimal("0")
        if regular <= 0:
            return Decimal("0")
        if sale >= regular:
            return Decimal("0")
        try:
            p = (regular - sale) / regular * Decimal("100")
            return self._clamp_percent(p)
        except Exception:
            return Decimal("0")

    def calculate_prices(self):
        rp = self._to_decimal(self.regular_price)
        sp = self._to_decimal(self.sale_price)
        dp = self._to_decimal(self.discount_percent)

        if self.use_company_price:
            latest_cp = self.company_prices.order_by("-created_at").first()
            if latest_cp:
                rp = self._q0(self._to_decimal(latest_cp.price)) or Decimal("0")
                dp = self._clamp_percent(dp)
                if dp > 0:
                    sp_calc = rp * (Decimal("1") - dp / Decimal("100"))
                    sp = self._q0(sp_calc)
                else:
                    sp = None
            else:
                rp = Decimal("0")
                dp = Decimal("0")
                sp = None
        else:
            dp = self._recompute_discount_from_prices(rp, sp)

        if sp is None or rp is None or rp <= 0 or sp >= rp:
            sp = None
            dp = Decimal("0")

        self.regular_price = self._q0(rp or Decimal("0"))
        self.sale_price = self._q0(sp) if sp is not None else None
        self.discount_percent = self._q2(dp)

        if self.sale_price is not None and self.sale_price < self.regular_price:
            self.price = self.sale_price
        else:
            self.price = self.regular_price or Decimal("0")

        logger.info(
            f"Product {self.id}: regular={self.regular_price}, sale={self.sale_price}, "
            f"discount%={self.discount_percent}, price={self.price}, ucp={self.use_company_price}"
        )

    def save(self, *args, **kwargs):
        self.calculate_prices()
        super().save(*args, **kwargs)


class ProductPriceHistory(models.Model):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="price_history"
    )
    price = models.DecimalField(max_digits=20, decimal_places=0)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-recorded_at"]
        indexes = [models.Index(fields=["product", "recorded_at"])]

    def __str__(self):
        return f"{self.product.name} - {self.price} at {self.recorded_at}"


class Offer(models.Model):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="offers"
    )
    shop_name = models.CharField(max_length=255, default="Unknown")
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0.0)
    regular_price = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    sale_price = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    product_name = models.CharField(max_length=255, default="Unnamed Product")
    url = models.URLField(max_length=500, default="https://example.com")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "webscrape_offer"
        indexes = [models.Index(fields=["product", "created_at"])]

    def __str__(self):
        return (
            f"{self.shop_name} - {self.price} - {self.product_name} ({self.created_at})"
        )

    def get_jalali_date(self):
        from datetime import datetime

        return jdatetime.datetime.fromgregorian(datetime=self.created_at).strftime(
            "%Y/%m/%d %H:%M"
        )


class CustomUser(AbstractUser):
    role = models.CharField(
        max_length=20,
        choices=[
            ("admin", "Admin"),
            ("user", "User"),
            ("vendor", "Vendor"),
            ("superadmin", "Superadmin"),
        ],
        default="user",
        verbose_name=_("Role"),
        help_text=_("User role in the system (e.g., Admin, User, Vendor, Superadmin)"),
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
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="company_prices"
    )
    price = models.DecimalField(max_digits=15, decimal_places=2)
    carton_count = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.product.name} - {self.price} - {self.created_at}"
