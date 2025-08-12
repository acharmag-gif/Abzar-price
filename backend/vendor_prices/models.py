# vendor_prices/models.py
from django.db import models
from django.conf import settings
from django.utils import timezone
from decimal import Decimal, ROUND_HALF_UP
from django.core.validators import MinValueValidator, MaxValueValidator
from django.core.exceptions import ValidationError

from webscrape.models import ReferenceProduct


class VendorSelectedProduct(models.Model):
    vendor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="selected_products",
    )
    reference_product = models.ForeignKey(
        ReferenceProduct,
        on_delete=models.PROTECT,
        related_name="selected_by_vendors",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["vendor", "reference_product"], name="uq_vendor_refproduct"
            )
        ]
        indexes = [
            models.Index(fields=["vendor"]),
            models.Index(fields=["reference_product"]),
        ]

    def __str__(self):
        return f"{self.vendor_id} -> {self.reference_product_id}"


class PriceList(models.Model):
    vendor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="price_lists",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            # دقیقا یک لیست برای هر همکار
            models.UniqueConstraint(
                fields=["vendor"],
                name="uq_single_pricelist_per_vendor",
            )
        ]

    def __str__(self):
        return f"PriceList #{self.id} - {self.vendor_id}"


class PriceListItem(models.Model):
    price_list = models.ForeignKey(
        PriceList,
        on_delete=models.CASCADE,
        related_name="items",
    )
    reference_product = models.ForeignKey(
        ReferenceProduct,
        on_delete=models.PROTECT,
        related_name="price_list_items",
    )

    price = models.DecimalField(
        max_digits=15,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[
            MinValueValidator(Decimal("0")),
            MaxValueValidator(Decimal("100")),
        ],
        default=Decimal("0.00"),
    )

    # قابل ویرایش توسط کاربر؛ اگر خالی باشد از price/discount محاسبه میشه
    final_price = models.DecimalField(
        max_digits=15,
        decimal_places=2,
        null=True,
        blank=True,
    )

    # کنترل وضعیت و انقضا در سطح آیتم
    is_active = models.BooleanField(default=True, db_index=True)
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["price_list", "reference_product"], name="uq_item_per_list_ref"
            ),
            models.CheckConstraint(
                check=models.Q(price__gte=Decimal("0.00")),
                name="ck_pricelistitem_price_nonnegative",
            ),
            models.CheckConstraint(
                check=(
                    models.Q(discount_percent__gte=Decimal("0.00"))
                    & models.Q(discount_percent__lte=Decimal("100.00"))
                ),
                name="ck_pricelistitem_discount_between_0_100",
            ),
            models.CheckConstraint(
                check=models.Q(final_price__isnull=True) | models.Q(final_price__gte=Decimal("0.00")),
                name="ck_pricelistitem_final_price_nonnegative_or_null",
            ),
        ]
        indexes = [
            models.Index(fields=["price_list"]),
            models.Index(fields=["reference_product"]),
            models.Index(fields=["is_active"]),
            models.Index(fields=["expires_at"]),
        ]

    def __str__(self):
        return f"{self.reference_product_id} in list {self.price_list_id} -> {self.final_price}"

    def calculate_final(self) -> Decimal:
        base = Decimal(self.price or 0)
        pct = Decimal(self.discount_percent or 0)
        discount_amount = (pct / Decimal("100")) * base
        final = base - discount_amount
        if final < 0:
            final = Decimal("0.00")
        return final.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def clean(self):
        # vendor فقط روی محصولات انتخاب شده خودش اجازه آیتم دارد
        if self.price_list_id and self.reference_product_id:
            vendor_id = self.price_list.vendor_id
            exists = VendorSelectedProduct.objects.filter(
                vendor_id=vendor_id, reference_product_id=self.reference_product_id
            ).exists()
            if not exists:
                raise ValidationError(
                    {"reference_product": "این محصول در لیست محصولات انتخاب شده این همکار نیست"}
                )

    def save(self, *args, **kwargs):
        # اگر final_price داده نشده بود، محاسبه کن
        if self.final_price is None:
            self.final_price = self.calculate_final()

        # اگر تاریخ انقضا گذشته باشد، آیتم را غیرفعال کن
        if self.expires_at and timezone.now() >= self.expires_at:
            self.is_active = False

        self.full_clean()
        super().save(*args, **kwargs)
