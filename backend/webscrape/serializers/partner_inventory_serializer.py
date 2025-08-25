# webscrape/serializers/partner_inventory_serializer.py
from rest_framework import serializers
from webscrape.models import PartnerInventoryList, PartnerInventoryItem, ReferenceProduct
from datetime import date
import jdatetime

class ReferenceMinimalSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name"]

class PartnerInventoryItemSerializer(serializers.ModelSerializer):
    reference = ReferenceMinimalSerializer(read_only=True)
    reference_id = serializers.PrimaryKeyRelatedField(
        queryset=ReferenceProduct.objects.all(), source="reference", write_only=True
    )

    company_regular    = serializers.SerializerMethodField(read_only=True)
    has_company_price  = serializers.SerializerMethodField(read_only=True)
    valid_until_jalali = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = PartnerInventoryItem
        read_only_fields = ["price", "is_active", "created_at", "updated_at"]
        fields = [
            "id", "reference", "reference_id",
            "regular_price", "discount_percent", "sale_price", "price",
            "is_available", "enabled", "is_active",
            "valid_until", "valid_until_jalali", "note",
            "company_regular", "has_company_price",
            "created_at", "updated_at",
        ]

    def get_company_regular(self, obj):
        v = getattr(obj, "company_regular", None)
        if v is None:
            v = obj.get_company_regular()
        return int(v) if v is not None else 0

    def get_has_company_price(self, obj):
        cr = self.get_company_regular(obj)
        return bool(cr and cr > 0)

    def get_valid_until_jalali(self, obj):
        if not obj.valid_until:
            return None
        g = obj.valid_until
        j = jdatetime.date.fromgregorian(date=date(g.year, g.month, g.day))
        return j.strftime("%Y-%m-%d")

    def to_internal_value(self, data):
        iv = super().to_internal_value(data)
        vj = data.get("valid_until_jalali")
        if vj:
            try:
                y, m, d = [int(x) for x in str(vj).split("-")]
                jd = jdatetime.date(y, m, d)
                gd = jd.togregorian()
                iv["valid_until"] = gd
            except Exception:
                raise serializers.ValidationError({"valid_until_jalali": "تاریخ جلالی نامعتبر است. فرمت صحیح: YYYY-MM-DD"})
        return iv

class PartnerInventoryListSerializer(serializers.ModelSerializer):
    items = PartnerInventoryItemSerializer(many=True, read_only=True)
    class Meta:
        model = PartnerInventoryList
        fields = ["id", "title", "description", "is_active", "created_at", "updated_at", "items"]
