# -*- coding: utf-8 -*-
from __future__ import annotations
from rest_framework import serializers
from webscrape.models import Product
from webscrape.services.rule_profiles import PROFILES

class ProductLiteSerializer(serializers.ModelSerializer):
    brand_name = serializers.SerializerMethodField()
    company_regular = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "name", "sku", "brand_name", "price", "regular_price", "sale_price",
            "discount_percent", "image_url", "status", "company_regular"
        ]

    def get_brand_name(self, obj):
        return obj.brand.name if obj.brand_id else None

    def get_company_regular(self, obj):
        cp = obj.company_prices.order_by("-created_at").first()
        return int(cp.price) if cp else None


class CandidateSerializer(serializers.Serializer):
    source = serializers.CharField()
    source_label = serializers.CharField()
    source_ref = serializers.CharField(allow_null=True, required=False)
    base_price = serializers.IntegerField()
    final_price = serializers.IntegerField()
    adjustment_percent = serializers.DecimalField(max_digits=6, decimal_places=2)
    confidence = serializers.IntegerField(required=False, allow_null=True)
    is_outlier = serializers.BooleanField(required=False)
    extra = serializers.DictField(child=serializers.CharField(), required=False)


class ProductWithCandidatesSerializer(serializers.Serializer):
    product = ProductLiteSerializer()
    candidates = CandidateSerializer(many=True)
    suggested_order = serializers.ListField(child=serializers.IntegerField())
    profiles = serializers.ListField(child=serializers.DictField())

    @staticmethod
    def profiles_payload():
        return [
            {"key": p.key, "title": p.title, "description": p.description}
            for p in PROFILES
        ]
