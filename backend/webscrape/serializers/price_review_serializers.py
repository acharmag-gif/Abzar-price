# -*- coding: utf-8 -*-
from __future__ import annotations
from rest_framework import serializers
from webscrape.models import Product
from webscrape.services.rule_profiles import PROFILES
from webscrape.models import PriceReviewCandidate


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
        try:
            return obj.brand.name if obj.brand_id else None
        except Exception:
            return None

    def get_company_regular(self, obj):
        try:
            cp = obj.company_prices.order_by("-created_at").only("price").first()
            return int(cp.price) if cp and cp.price is not None else None
        except Exception:
            return None


class CandidateSerializer(serializers.Serializer):
    source = serializers.CharField()
    source_label = serializers.CharField(required=False, default="پیشنهاد عمومی")  # فیکس: اختیاری با default
    source_ref = serializers.CharField(allow_null=True, required=False)
    base_price = serializers.IntegerField()
    final_price = serializers.IntegerField()
    confidence = serializers.IntegerField(required=False, allow_null=True)
    is_outlier = serializers.BooleanField(required=False)
    extra = serializers.JSONField(required=False)
    decided_by = serializers.StringRelatedField(read_only=True)
    class Meta:
        model = PriceReviewCandidate
        fields = [
            "id",
            "source",
            "source_ref",
            "base_price",
            "final_price",
            "status",
            "created_at",
            "decided_at",
            "expires_at",
            "is_invalid",
            "metadata",
            "decided_by",
        ]
    # بهبود: override برای derive source_label از source اگر موجود نباشه
    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not data.get('source_label'):  # اگر source_label خالی باشه، derive کن
            source = data.get('source', '').lower()
            if source == 'coworker':
                data['source_label'] = 'پیشنهاد همکار'
            elif source == 'torob':
                data['source_label'] = 'پیشنهاد ترب'
            elif source == 'selector':
                data['source_label'] = 'پیشنهاد سلکتور'
            else:
                data['source_label'] = 'پیشنهاد عمومی'
        return data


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