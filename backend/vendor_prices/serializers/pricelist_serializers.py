from rest_framework import serializers
from vendor_prices.models import PriceList, PriceListItem
from webscrape.models import ReferenceProduct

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
        read_only_fields = ("final_price", "created_at", "updated_at")

class PriceListSerializer(serializers.ModelSerializer):
    items = PriceListItemSerializer(many=True, read_only=True)
    vendor_name = serializers.SerializerMethodField()

    class Meta:
        model = PriceList
        fields = ("id", "vendor", "vendor_name", "created_at", "updated_at", "items")
        read_only_fields = ("vendor", "created_at", "updated_at")

    def get_vendor_name(self, obj):
        first = getattr(obj.vendor, "first_name", "") or ""
        last = getattr(obj.vendor, "last_name", "") or ""
        full = (first + " " + last).strip()
        return full or getattr(obj.vendor, "username", "نامشخص")
