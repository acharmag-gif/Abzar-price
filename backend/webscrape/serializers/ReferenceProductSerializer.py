# webscrape/serializers/ReferenceProductSerializer.py
from rest_framework import serializers
from ..models import ReferenceProduct
from .product_serializers import ProductSerializer


class ReferenceProductSerializer(serializers.ModelSerializer):
    related_products = serializers.SerializerMethodField()
    all_prices = serializers.SerializerMethodField()

    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name", "related_products", "all_prices"]

    def get_related_products(self, obj):
        # فقط محصولات غیرمرجع
        related_qs = obj.related_products.filter(site__is_reference=False)
        related_qs = related_qs.select_related("site", "brand").prefetch_related(
            "categories", "tags", "price_history", "company_prices"
        )[:10]  # ❌ "offers" حذف شد
        return ProductSerializer(related_qs, many=True, context=self.context).data

    def get_all_prices(self, obj):
        prices = []
        seen = set()

        def add(entry):
            key = (
                entry.get("product_id"),
                entry.get("source"),
                str(entry.get("price")) if entry.get("price") is not None else None,
                str(entry.get("recorded_at") or entry.get("created_at") or ""),
                entry.get("shop_name"),
                entry.get("url"),
            )
            if key in seen:
                return
            seen.add(key)
            prices.append(entry)

        qs = obj.related_products.filter(site__is_reference=False).select_related("site").prefetch_related(
            "price_history", "company_prices"   # ❌ "offers" حذف شد
        )

        for p in qs:
            ps = ProductSerializer(p, context=self.context).data
            for item in ps.get("all_prices", []):
                add({
                    "product_id": p.id,
                    "site_id": p.site.id if p.site else None,
                    "site_name": p.site.name if p.site else None,
                    **item,
                })
        return prices
