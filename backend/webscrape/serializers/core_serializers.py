# -*- coding: utf-8 -*-
from rest_framework import serializers
from webscrape.models import Product, PartnerInventoryItem, ReferenceProduct

class ProductMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "name", "price", "regular_price", "sale_price", "discount_percent", "status"]

class PartnerInventoryItemSerializer(serializers.ModelSerializer):
    reference = serializers.PrimaryKeyRelatedField(queryset=ReferenceProduct.objects.all())
    class Meta:
        model = PartnerInventoryItem
        fields = [
            "id", "list", "reference",
            "regular_price", "sale_price", "discount_percent", "price",
            "is_available", "enabled", "is_active",
            "valid_until", "note",
            "created_at", "updated_at",
        ]
        read_only_fields = ["is_active", "created_at", "updated_at"]
