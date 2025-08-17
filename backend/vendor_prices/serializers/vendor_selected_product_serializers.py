from rest_framework import serializers
from webscrape.models import ReferenceProduct
from vendor_prices.models import VendorSelectedProduct

class ReferenceProductMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ("id", "name")

class VendorSelectedProductSerializer(serializers.ModelSerializer):
    reference_product = ReferenceProductMiniSerializer(read_only=True)

    class Meta:
        model = VendorSelectedProduct
        fields = ("id", "reference_product", "created_at")

class BulkIdsSerializer(serializers.Serializer):
    reference_product_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), allow_empty=False,
    )
    vendor_id = serializers.IntegerField(min_value=1, required=False)

class SyncRefSerializer(serializers.Serializer):
    desired_reference_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=True, allow_empty=True
    )
    vendor_id = serializers.IntegerField(min_value=1, required=False)

class SyncProductSerializer(serializers.Serializer):
    desired_product_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=True, allow_empty=True
    )
    vendor_id = serializers.IntegerField(min_value=1, required=False)
