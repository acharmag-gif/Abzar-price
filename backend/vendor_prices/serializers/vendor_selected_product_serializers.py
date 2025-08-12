# vendor_prices/serializers/vendor_selected_product_serializers.py
from rest_framework import serializers
from django.utils import timezone
from webscrape.models import ReferenceProduct
from vendor_prices.models import VendorSelectedProduct, PriceList, PriceListItem

class ReferenceProductMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ("id", "name")

class VendorSelectedProductSerializer(serializers.ModelSerializer):
    reference_product = ReferenceProductMiniSerializer(read_only=True)

    class Meta:
        model = VendorSelectedProduct
        fields = ("id", "reference_product", "created_at")


class ReferenceProductSlimSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ("id", "sku", "name")

class PriceListItemSerializer(serializers.ModelSerializer):
    reference_product = ReferenceProductSlimSerializer(read_only=True)
    reference_product_id = serializers.PrimaryKeyRelatedField(
        queryset=ReferenceProduct.objects.all(),
        source="reference_product",
        write_only=True,
        required=False,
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
            "is_active",
            "expires_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

    def validate(self, attrs):
        price = attrs.get("price")
        disc = attrs.get("discount_percent")
        fp = attrs.get("final_price")
        if price is not None and price < 0:
            raise serializers.ValidationError({"price": "قیمت منفی مجاز نیست"})
        if disc is not None and (disc < 0 or disc > 100):
            raise serializers.ValidationError({"discount_percent": "بین 0 تا 100"})
        if fp is not None and fp < 0:
            raise serializers.ValidationError({"final_price": "کمتر از 0 مجاز نیست"})
        return attrs


class PriceListSerializer(serializers.ModelSerializer):
    items = PriceListItemSerializer(many=True, read_only=True)
    vendor_name = serializers.SerializerMethodField()

    class Meta:
        model = PriceList
        fields = (
            "id",
            "vendor",
            "vendor_name",
            "created_at",
            "updated_at",
            "items",
        )
        read_only_fields = ("vendor", "created_at", "updated_at")

    def get_vendor_name(self, obj):
        first = getattr(obj.vendor, "first_name", "") or ""
        last = getattr(obj.vendor, "last_name", "") or ""
        full = (first + " " + last).strip()
        return full or getattr(obj.vendor, "username", "نامشخص")
