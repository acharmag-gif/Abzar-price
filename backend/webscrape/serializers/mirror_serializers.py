# -*- coding: utf-8 -*-
from rest_framework import serializers
from webscrape.models import (
    MirrorBinding, MirrorPendingChange, MirrorChangeLog,
    ReferenceProduct, PartnerInventoryList
)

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
        read_only_fields = (
            "last_sync_at", "created_at", "updated_at",
            "last_seen_regular", "last_seen_sale", "last_seen_discount",
            "last_seen_price", "last_seen_available", "last_seen_hash"
        )

class MirrorPendingChangeSerializer(serializers.ModelSerializer):
    reference = ReferenceMiniSerializer(read_only=True)
    source_list = PartnerListMiniSerializer(read_only=True)

    # ---- previous fields (بر اساس Snapshot بایند) ----
    previous_regular     = serializers.SerializerMethodField()
    previous_sale        = serializers.SerializerMethodField()
    previous_discount    = serializers.SerializerMethodField()
    previous_price       = serializers.SerializerMethodField()
    previous_available   = serializers.SerializerMethodField()

    class Meta:
        model = MirrorPendingChange
        fields = (
            "id", "reference", "source_list",
            "regular_price", "sale_price", "discount_percent", "price", "is_available",
            "detected_at", "expires_at", "status", "applied_at", "decided_note",
            # previous* for frontend badges
            "previous_regular", "previous_sale", "previous_discount",
            "previous_price", "previous_available",
        )

    # --- util برای کش کردن بایند و جلوگیری از چند بار hit دیتابیس ---
    def _get_binding_snapshot(self, obj):
        # تلاش می‌کنیم در کانتکست/instance کش کنیم تا N+1 نشود
        cache_key = f"_binding_cache_{obj.reference_id}_{obj.source_list_id}"
        cached = getattr(self, cache_key, None)
        if cached is not None:
            return cached
        b = (MirrorBinding.objects
             .filter(reference_id=obj.reference_id, source_list_id=obj.source_list_id)
             .only(
                 "last_seen_regular", "last_seen_sale", "last_seen_discount",
                 "last_seen_price", "last_seen_available"
             )
             .first())
        setattr(self, cache_key, b)
        return b

    def get_previous_regular(self, obj):
        b = self._get_binding_snapshot(obj)
        return getattr(b, "last_seen_regular", None) if b else None

    def get_previous_sale(self, obj):
        b = self._get_binding_snapshot(obj)
        return getattr(b, "last_seen_sale", None) if b else None

    def get_previous_discount(self, obj):
        b = self._get_binding_snapshot(obj)
        return getattr(b, "last_seen_discount", None) if b else None

    def get_previous_price(self, obj):
        # این همون «final/price» قبل از detect است که فرانت دنبالش می‌گرده
        b = self._get_binding_snapshot(obj)
        return getattr(b, "last_seen_price", None) if b else None

    def get_previous_available(self, obj):
        b = self._get_binding_snapshot(obj)
        return getattr(b, "last_seen_available", None) if b else None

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
