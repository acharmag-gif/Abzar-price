# webscrape/serializers/partner_inventory_serializer.py
# -*- coding: utf-8 -*-
from rest_framework import serializers

from webscrape.models import (
    PartnerInventoryList,
    PartnerInventoryItem,
    ReferenceProduct,
)

# ---- Mini Serializers ----
class ReferenceMinimalSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name"]


# ---- Item Serializer ----
class PartnerInventoryItemSerializer(serializers.ModelSerializer):
    reference = ReferenceMinimalSerializer(read_only=True)
    reference_id = serializers.PrimaryKeyRelatedField(
        queryset=ReferenceProduct.objects.all(), source="reference", write_only=True
    )
    list_id = serializers.PrimaryKeyRelatedField(
        queryset=PartnerInventoryList.objects.all(),
        source="list",
        write_only=True,
        required=False,
    )

    # این دو تا صرفاً خواندنی‌اند؛ اگر متدی روی مدل نباشه، صفر/False برمی‌گرده
    company_regular = serializers.SerializerMethodField(read_only=True)
    has_company_price = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = PartnerInventoryItem
        read_only_fields = ["price", "is_active", "created_at", "updated_at"]
        fields = [
            "id",
            "reference", "reference_id", "list_id",
            "regular_price", "discount_percent", "sale_price", "price",
            "is_available", "is_active",
            "company_regular", "has_company_price",
            "created_at", "updated_at",
        ]

    def get_company_regular(self, obj):
        v = getattr(obj, "company_regular", None)
        if v is None and hasattr(obj, "get_company_regular"):
            try:
                v = obj.get_company_regular()
            except Exception:
                v = None
        return int(v) if v is not None else 0

    def get_has_company_price(self, obj):
        cr = self.get_company_regular(obj)
        return bool(cr and cr > 0)


class PartnerInventoryListSerializer(serializers.ModelSerializer):
    items = PartnerInventoryItemSerializer(many=True, read_only=True)

    class Meta:
        model = PartnerInventoryList
        fields = [
            "id",
            "title",
            "is_active",
            "created_at",
            "updated_at",
            "items",
        ]


__all__ = [
    "ReferenceMinimalSerializer",
    "PartnerInventoryItemSerializer",
    "PartnerInventoryListSerializer",
]
