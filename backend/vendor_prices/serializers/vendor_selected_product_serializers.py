# vendor_prices/serializers/vendor_selected_product_serializers.py
from rest_framework import serializers
from django.utils import timezone
from vendor_prices.models import VendorSelectedProduct, PriceList, PriceListItem
from webscrape.models import ReferenceProduct


# --- Slim: ReferenceProduct (با image_url امن)
class ReferenceProductSlimSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ReferenceProduct
        fields = ("id", "sku", "name", "image_url")

    def get_image_url(self, obj):
        # هرچی در مدل‌تون هست امتحان می‌کنیم تا یه URL به‌دست بیاد
        val = getattr(obj, "image_url", None) or getattr(obj, "image", None)
        if val:
            return str(val)

        # اگر related-name ای مثل images دارید:
        images = getattr(obj, "images", None)
        try:
            if images and hasattr(images, "first"):
                im = images.first()
                if im:
                    url = getattr(im, "image_url", None) or getattr(im, "image", None)
                    if url:
                        return str(url)
        except Exception:
            pass
        return None


# --- VendorSelectedProduct ---
class VendorSelectedProductSerializer(serializers.ModelSerializer):
    reference_product = ReferenceProductSlimSerializer(read_only=True)
    reference_product_id = serializers.PrimaryKeyRelatedField(
        queryset=ReferenceProduct.objects.all(),
        source="reference_product",
        write_only=True,
        required=False,
    )

    class Meta:
        model = VendorSelectedProduct
        fields = ("id", "vendor", "reference_product", "reference_product_id", "created_at")
        read_only_fields = ("vendor", "created_at")


# --- PriceListItem ---
class PriceListItemSerializer(serializers.ModelSerializer):
    reference_product = ReferenceProductSlimSerializer(read_only=True)
    reference_product_id = serializers.PrimaryKeyRelatedField(
        queryset=ReferenceProduct.objects.all(),
        source="reference_product",
        write_only=True,
    )

    class Meta:
        model = PriceListItem
        fields = (
            "id",
            "price_list",
            "reference_product",
            "reference_product_id",
            "price",
            "discount_percent",
            "final_price",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("final_price", "created_at", "updated_at")


# --- PriceList ---
class PriceListSerializer(serializers.ModelSerializer):
    items = PriceListItemSerializer(many=True, read_only=True)
    vendor_name = serializers.SerializerMethodField()

    class Meta:
        model = PriceList
        fields = (
            "id",
            "vendor",
            "vendor_name",
            "title",
            "created_at",
            "expires_at",
            "is_active",
            "items",
        )
        read_only_fields = ("vendor", "created_at", "is_active")

    def get_vendor_name(self, obj):
        first = (getattr(obj.vendor, "first_name", "") or "").strip()
        last = (getattr(obj.vendor, "last_name", "") or "").strip()
        full = (first + " " + last).strip()
        return full or getattr(obj.vendor, "username", "نامشخص")

    def validate_expires_at(self, value):
        # اطمینان از آینده‌بودن تاریخ
        if value and value <= timezone.now():
            raise serializers.ValidationError("تاریخ انقضا باید در آینده باشد")
        return value
