# webscrape/serializers/price_review_serializers.py
# -*- coding: utf-8 -*-
from __future__ import annotations
from rest_framework import serializers
from webscrape.models import Product, PriceReviewCandidate
from webscrape.services.rule_profiles import PROFILES


# ---------------- Product ----------------
class ProductLiteSerializer(serializers.ModelSerializer):
    brand_name = serializers.SerializerMethodField()
    company_regular = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "sku",
            "brand_name",
            "price",
            "regular_price",
            "sale_price",
            "discount_percent",
            "image_url",
            "status",
            "company_regular",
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


# ---------------- Candidate ----------------
class CandidateSerializer(serializers.ModelSerializer):
    source_label = serializers.SerializerMethodField()
    extra = serializers.SerializerMethodField()

    class Meta:
        model = PriceReviewCandidate
        fields = [
            "id",
            "source",
            "source_label",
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
            "extra",
        ]

    def get_source_label(self, obj):
        src = (obj.source or "").lower()
        if src == "coworker":
            return "پیشنهاد همکار"
        elif src == "torob":
            return "پیشنهاد ترب"
        elif src == "selector":
            return "پیشنهاد سلکتور"
        return "پیشنهاد عمومی"

    def get_extra(self, obj):
        md = obj.metadata or {}
        return {
            "shop": md.get("shop") or md.get("shop_name"),
            "partner_name": md.get("partner_name"),
            "provider": md.get("provider"),
            "url": md.get("url") or obj.source_ref,
        }


# ---------------- Product with candidates ----------------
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
