from rest_framework import serializers
from webscrape.models import PartnerInventoryList, PartnerInventoryItem, ReferenceProduct

class ReferenceMinimalSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name"]

class PartnerInventoryItemSerializer(serializers.ModelSerializer):
    reference = ReferenceMinimalSerializer(read_only=True)
    reference_id = serializers.PrimaryKeyRelatedField(
        queryset=ReferenceProduct.objects.all(), source="reference", write_only=True
    )

    class Meta:
        model = PartnerInventoryItem
        read_only_fields = ["price", "is_active", "created_at", "updated_at"]
        fields = [
            "id", "reference", "reference_id",
            "regular_price", "discount_percent", "sale_price", "price",
            "is_available", "is_active", "valid_until", "note",
            "created_at", "updated_at",
        ]

class PartnerInventoryListSerializer(serializers.ModelSerializer):
    items = PartnerInventoryItemSerializer(many=True, read_only=True)

    class Meta:
        model = PartnerInventoryList
        fields = ["id", "title", "description", "is_active", "created_at", "updated_at", "items"]
