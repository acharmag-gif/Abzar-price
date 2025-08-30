# -*- coding: utf-8 -*-
from rest_framework import serializers
from webscrape.models import (
    MirrorBinding, MirrorPendingChange, MirrorChangeLog,
    ReferenceProduct, PartnerInventoryList
)

class ReferenceMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name"]

class PartnerListMiniSerializer(serializers.ModelSerializer):
    owner = serializers.SerializerMethodField()
    class Meta:
        model = PartnerInventoryList
        fields = ["id", "title", "owner", "updated_at"]
    def get_owner(self, obj):
        u = getattr(obj, "owner", None)
        if not u: return None
        return dict(id=u.id, username=u.username, full_name=getattr(u, "full_name", None))

class MirrorBindingSerializer(serializers.ModelSerializer):
    reference = ReferenceMiniSerializer(read_only=True)
    source_list = PartnerListMiniSerializer(read_only=True)
    class Meta:
        model = MirrorBinding
        fields = "__all__"

class MirrorPendingWithDiffSerializer(serializers.ModelSerializer):
    reference = ReferenceMiniSerializer(read_only=True)
    source_list = PartnerListMiniSerializer(read_only=True)

    old_regular   = serializers.SerializerMethodField()
    old_sale      = serializers.SerializerMethodField()
    old_discount  = serializers.SerializerMethodField()
    old_price     = serializers.SerializerMethodField()
    old_available = serializers.SerializerMethodField()

    class Meta:
        model = MirrorPendingChange
        fields = [
            "reference","source_list","status","detected_at","expires_at","applied_at",
            "regular_price","sale_price","discount_percent","price","is_available",
            "old_regular","old_sale","old_discount","old_price","old_available",
            "decided_by","decided_note",
        ]

    def _binding(self, obj):
        try:
            return obj.reference.mirror_binding
        except MirrorBinding.DoesNotExist:
            return None
    def get_old_regular(self, obj):
        b = self._binding(obj); return getattr(b, "last_seen_regular", None)
    def get_old_sale(self, obj):
        b = self._binding(obj); return getattr(b, "last_seen_sale", None)
    def get_old_discount(self, obj):
        b = self._binding(obj); return getattr(b, "last_seen_discount", None)
    def get_old_price(self, obj):
        b = self._binding(obj); return getattr(b, "last_seen_price", None)
    def get_old_available(self, obj):
        b = self._binding(obj); return getattr(b, "last_seen_available", None)

class MirrorChangeLogSerializer(serializers.ModelSerializer):
    reference = ReferenceMiniSerializer(read_only=True)
    source_list = PartnerListMiniSerializer(read_only=True)
    class Meta:
        model = MirrorChangeLog
        fields = "__all__"
