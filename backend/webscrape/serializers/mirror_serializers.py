# -*- coding: utf-8 -*-
from rest_framework import serializers
from webscrape.models import MirrorBinding, MirrorPendingChange, MirrorChangeLog, ReferenceProduct, PartnerInventoryList

class ReferenceMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ("id", "sku", "name")

class PartnerListMiniSerializer(serializers.ModelSerializer):
    owner = serializers.SerializerMethodField()
    class Meta:
        model = PartnerInventoryList
        fields = ("id", "title", "owner")

    def get_owner(self, obj):
        u = getattr(obj, "owner", None)
        if not u:
            return None
        return {"id": u.id, "username": u.username}

class MirrorBindingSerializer(serializers.ModelSerializer):
    reference = ReferenceMiniSerializer(read_only=True)
    reference_id = serializers.PrimaryKeyRelatedField(
        queryset=ReferenceProduct.objects.all(), source="reference", write_only=True
    )
    source_list = PartnerListMiniSerializer(read_only=True)
    source_list_id = serializers.PrimaryKeyRelatedField(
        queryset=PartnerInventoryList.objects.all(), source="source_list", write_only=True
    )

    class Meta:
        model = MirrorBinding
        fields = (
            "id", "reference", "reference_id",
            "source_list", "source_list_id",
            "enabled", "paused",
            "last_seen_regular", "last_seen_sale", "last_seen_discount",
            "last_seen_price", "last_seen_available", "last_seen_hash",
            "last_sync_at", "created_at", "updated_at",
        )
        read_only_fields = ("last_sync_at", "created_at", "updated_at",
                            "last_seen_regular", "last_seen_sale", "last_seen_discount",
                            "last_seen_price", "last_seen_available", "last_seen_hash")

class MirrorPendingChangeSerializer(serializers.ModelSerializer):
    reference = ReferenceMiniSerializer(read_only=True)
    source_list = PartnerListMiniSerializer(read_only=True)

    class Meta:
        model = MirrorPendingChange
        fields = (
            "id", "reference", "source_list",
            "regular_price", "sale_price", "discount_percent", "price", "is_available",
            "detected_at", "expires_at", "status", "applied_at", "decided_note",
        )

class MirrorChangeLogSerializer(serializers.ModelSerializer):
    reference = ReferenceMiniSerializer(read_only=True)
    source_list = PartnerListMiniSerializer(read_only=True)
    actor = serializers.SerializerMethodField()

    class Meta:
        model = MirrorChangeLog
        fields = (
            "id", "reference", "source_list", "action", "actor", "created_at",
            "before_regular", "before_sale", "before_discount", "before_price", "before_available",
            "after_regular", "after_sale", "after_discount", "after_price", "after_available",
        )

    def get_actor(self, obj):
        u = getattr(obj, "actor", None)
        if not u:
            return None
        return {"id": u.id, "username": u.username}
