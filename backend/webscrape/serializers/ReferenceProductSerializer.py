from rest_framework import serializers
from ..models import ReferenceProduct
from .product_serializers import ProductDetailSerializer


class ReferenceProductSerializer(serializers.ModelSerializer):
    related_products = serializers.SerializerMethodField()
    all_prices = serializers.SerializerMethodField()

    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name", "related_products", "all_prices"]

    def get_related_products(self, obj):
        related_qs = obj.related_products.filter(site__is_reference=False)
        related_qs = related_qs.select_related("site", "brand").prefetch_related(
            "categories", "tags", "price_history", "company_prices", "candidates"
        )[:10]

        return ProductDetailSerializer(related_qs, many=True, context=self.context).data

    def get_all_prices(self, obj):
        prices = []
        seen = set()

        def add(entry: dict):
            key = (
                entry.get("product_id"),
                entry.get("source"),
                str(entry.get("price")) if entry.get("price") is not None else None,
                str(entry.get("recorded_at") or entry.get("created_at") or ""),
                entry.get("shop"),
                entry.get("url"),
            )
            if key in seen:
                return
            seen.add(key)
            prices.append(entry)

        qs = (
            obj.related_products.filter(site__is_reference=False)
            .select_related("site")
            .prefetch_related("price_history", "company_prices", "candidates")
        )

        for p in qs:  # p یک Product است
            ps = ProductDetailSerializer(p, context=self.context).data

            # تاریخچه قیمت
            for item in ps.get("price_history", []):
                add(
                    {
                        "product_id": p.id,  # ✅ اینجا درست شد
                        "site_id": p.site.id if p.site else None,
                        "site_name": p.site.name if p.site else None,
                        "price": item.get("price"),
                        "recorded_at": item.get("recorded_at"),
                        "source": "history",
                        "shop": None,
                        "url": None,
                    }
                )

            # کاندیداها
            for cand in ps.get("candidates", []):
                add(
                    {
                        "product_id": p.id,  # ✅ به جای p["id"]
                        "site_id": p.site.id if p.site else None,
                        "site_name": p.site.name if p.site else None,
                        "price": cand.get("price"),
                        "created_at": cand.get("created_at"),
                        "source": cand.get("source"),
                        "shop": cand.get("shop_name"),
                        "url": cand.get("url"),
                    }
                )

        return prices
