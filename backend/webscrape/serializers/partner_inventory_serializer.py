# -*- coding: utf-8 -*-
from rest_framework import serializers
from datetime import date
import jdatetime

from webscrape.models import (
    PartnerInventoryList,
    PartnerInventoryItem,
    ReferenceProduct,
    MirrorBinding,
    MirrorPendingChange,
)

# ---- Mini Serializers ----
class ReferenceMinimalSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name"]

class MirrorBindingMiniSerializer(serializers.ModelSerializer):
    source_list_title = serializers.SerializerMethodField(read_only=True)
    source_owner_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = MirrorBinding
        fields = ["id", "source_list_id", "enabled", "paused",
                  "source_list_title", "source_owner_name"]

    def get_source_list_title(self, obj):
        lst = getattr(obj, "source_list", None)
        if lst and getattr(lst, "title", None):
            return lst.title
        try:
            if obj.source_list_id:
                lst = PartnerInventoryList.objects.only("title").get(id=obj.source_list_id)
                return lst.title
        except Exception:
            pass
        return None

    def get_source_owner_name(self, obj):
        lst = getattr(obj, "source_list", None)
        owner = getattr(lst, "owner", None) if lst else None
        if owner:
            full = getattr(owner, "get_full_name", lambda: "")() or ""
            return full or getattr(owner, "username", None) or getattr(owner, "email", None)
        return None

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

    company_regular    = serializers.SerializerMethodField(read_only=True)
    has_company_price  = serializers.SerializerMethodField(read_only=True)
    valid_until_jalali = serializers.SerializerMethodField(read_only=True)

    # Mirror fields for UI
    mirror_binding   = serializers.SerializerMethodField(read_only=True)
    mirror_status    = serializers.SerializerMethodField(read_only=True)
    mirror_status_at = serializers.SerializerMethodField(read_only=True)
    mirror_note      = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = PartnerInventoryItem
        read_only_fields = ["price", "is_active", "created_at", "updated_at"]
        fields = [
            "id",
            "reference", "reference_id", "list_id",
            "regular_price", "discount_percent", "sale_price", "price",
            "is_available", "enabled", "is_active",
            "valid_until", "valid_until_jalali", "note",
            "company_regular", "has_company_price",
            "mirror_binding",
            "mirror_status", "mirror_status_at", "mirror_note",
            "created_at", "updated_at",
        ]

    def get_company_regular(self, obj):
        v = getattr(obj, "company_regular", None)
        if v is None and hasattr(obj, "get_company_regular"):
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
                raise serializers.ValidationError({
                    "valid_until_jalali": "تاریخ جلالی نامعتبر است. فرمت صحیح: YYYY-MM-DD"
                })
        return iv

    def get_mirror_binding(self, obj):
        try:
            mb = obj.reference.mirror_binding
        except MirrorBinding.DoesNotExist:
            return None
        return MirrorBindingMiniSerializer(mb).data

    def _latest_pending(self, obj):
        return (
            MirrorPendingChange.objects
            .filter(reference=obj.reference)
            .order_by("-detected_at")
            .only("status", "detected_at", "applied_at", "decided_note")
            .first()
        )

    def get_mirror_status(self, obj):
        p = self._latest_pending(obj)
        if not p:
            return "none"
        return p.status or "none"

    def get_mirror_status_at(self, obj):
        p = self._latest_pending(obj)
        if not p:
            return None
        dt = getattr(p, "applied_at", None) or getattr(p, "detected_at", None)
        return dt.isoformat() if dt else None

    def get_mirror_note(self, obj):
        p = self._latest_pending(obj)
        return getattr(p, "decided_note", None) or None

class PartnerInventoryListSerializer(serializers.ModelSerializer):
    items = PartnerInventoryItemSerializer(many=True, read_only=True)

    class Meta:
        model = PartnerInventoryList
        fields = [
            "id",
            "title",
            "description",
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
