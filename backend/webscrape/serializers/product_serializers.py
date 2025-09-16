# -*- coding: utf-8 -*-
from __future__ import annotations

from decimal import Decimal
from rest_framework import serializers
from django.core.validators import MinValueValidator, MaxValueValidator

from ..models import (
    Product,
    Category,
    Brand,
    Tag,
    ProductPriceHistory,
    Site,
    CompanyPrice,
    ReferenceProduct,
)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "site", "woo_id", "name", "slug"]


class BrandSerializer(serializers.ModelSerializer):
    class Meta:
        model = Brand
        fields = ["id", "site", "woo_id", "name", "slug"]


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "site", "woo_id", "name", "slug"]


class ProductPriceHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductPriceHistory
        fields = ["price", "recorded_at"]


class CompanyPriceFlatSerializer(serializers.ModelSerializer):
    """فقط برای بازگرداندن جزئیات آخرین قیمت شرکت در all_prices"""

    class Meta:
        model = CompanyPrice
        fields = ["id", "price", "carton_count", "created_at", "is_available"]


class ProductSerializer(serializers.ModelSerializer):
    categories = CategorySerializer(many=True, read_only=True)
    brand = BrandSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    price_history = ProductPriceHistorySerializer(many=True, read_only=True)

    site_id = serializers.IntegerField(source="site.id", read_only=True)
    site_name = serializers.CharField(source="site.name", read_only=True)

    # فیلدهای تخت و سریع برای جدول
    latest_company_price = serializers.SerializerMethodField()  # عدد
    latest_company_available = serializers.SerializerMethodField()  # bool
    latest_company_price_created_at = serializers.SerializerMethodField()  # datetime

    reference_product_sku = serializers.SerializerMethodField()
    all_prices = serializers.SerializerMethodField()

    # سازگاری عقب‌رو با فرانت‌های قدیمی
    in_stock = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "site",
            "site_id",
            "site_name",
            "woo_id",
            "name",
            "permalink",
            "type",
            "sku",
            "price",
            "regular_price",
            "sale_price",
            "use_company_price",
            "discount_percent",
            "brand",
            "categories",
            "tags",
            "image_url",
            "status",
            "stock_quantity",
            "stock_status",
            "in_stock",
            "price_history",
            "latest_company_price",
            "latest_company_available",
            "latest_company_price_created_at",
            "reference_product_sku",
            "all_prices",
        ]

    # ---------- helpers ----------
    def _latest_cp(self, obj: Product) -> CompanyPrice | None:
        return obj.company_prices.order_by("-created_at").first()

    # ---------- getters ----------
    def get_latest_company_price(self, obj: Product):
        cp = self._latest_cp(obj)
        return cp.price if cp else None

    def get_latest_company_available(self, obj: Product):
        cp = self._latest_cp(obj)
        return bool(cp.is_available) if cp and cp.is_available is not None else None

    def get_latest_company_price_created_at(self, obj: Product):
        cp = self._latest_cp(obj)
        return cp.created_at if cp else None

    def get_reference_product_sku(self, obj: Product):
        ref = ReferenceProduct.objects.filter(main_product=obj).only("sku").first()
        return ref.sku if ref else None

    def get_all_prices(self, obj: Product):
        prices: list[dict] = []
        seen: set[tuple] = set()

        def add(entry: dict):
            key = (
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

        if obj.price is not None:
            add({"source": "current", "price": obj.price})

        if obj.regular_price is not None and obj.regular_price > 0:
            add({"source": "regular", "price": obj.regular_price})

        if obj.sale_price is not None and obj.sale_price > 0:
            add({"source": "sale", "price": obj.sale_price})

        latest_cp = self._latest_cp(obj)
        if latest_cp:
            add(
                {
                    "source": "company_latest",
                    "price": latest_cp.price,
                    "created_at": latest_cp.created_at,
                    "carton_count": latest_cp.carton_count,
                    "is_available": latest_cp.is_available,
                    "id": latest_cp.id,
                }
            )

        for ph in obj.price_history.all():
            add(
                {
                    "source": "history",
                    "price": ph.price,
                    "recorded_at": ph.recorded_at,
                }
            )

            # ⚡️ جایگزین Offer: الان همه پیشنهادها توی PriceReviewCandidate می‌رن
        if hasattr(obj, "candidates"):
            for cand in obj.candidates.all():
                add(
                    {
                        "source": cand.source,
                        "price": cand.final_price,
                        "created_at": cand.created_at,
                        "decided_at": cand.decided_at,
                        "expires_at": cand.expires_at,
                        "is_invalid": cand.is_invalid,
                        "status": cand.status,
                        "decided_by": (
                            cand.decided_by.username if cand.decided_by else None
                        ),
                        "shop_name": (
                            cand.metadata.get("shop_name") if cand.metadata else None
                        ),
                        "url": cand.source_ref,
                    }
                )
        return prices

    def get_in_stock(self, obj: Product) -> bool:
        if getattr(obj, "stock_status", None):
            return str(obj.stock_status).lower() == "instock"
        cp = self._latest_cp(obj)
        return bool(cp.is_available) if cp and cp.is_available is not None else False


class ProductUpdateSerializer(serializers.ModelSerializer):
    site_id = serializers.IntegerField(write_only=True, required=False)
    woo_id = serializers.IntegerField(required=False)

    brand = serializers.PrimaryKeyRelatedField(
        queryset=Brand.objects.all(), required=False, allow_null=True
    )
    categories = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(), many=True, required=False
    )
    tags = serializers.PrimaryKeyRelatedField(
        queryset=Tag.objects.all(), many=True, required=False
    )

    use_company_price = serializers.BooleanField(required=False)
    regular_price = serializers.DecimalField(
        max_digits=20, decimal_places=0, required=False, allow_null=True
    )
    sale_price = serializers.DecimalField(
        max_digits=20, decimal_places=0, required=False, allow_null=True
    )
    discount_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        allow_null=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )

    class Meta:
        model = Product
        fields = [
            "woo_id",
            "name",
            "regular_price",
            "sale_price",
            "stock_status",
            "stock_quantity",
            "status",
            "site_id",
            "brand",
            "categories",
            "tags",
            "use_company_price",
            "discount_percent",
        ]

    def validate(self, data):
        for k in ("regular_price", "sale_price", "discount_percent"):
            if k in data and data[k] in ("", None):
                data[k] = None

        if data.get("regular_price") is not None and data["regular_price"] <= 0:
            raise serializers.ValidationError(
                {"regular_price": "قيمت اصلي بايد بزرگتر از صفر باشد"}
            )

        if data.get("sale_price") is not None and data["sale_price"] < 0:
            raise serializers.ValidationError(
                {"sale_price": "قيمت فروش نمي تواند منفي باشد"}
            )

        if data.get("regular_price") and data.get("sale_price") is not None:
            if data["sale_price"] >= data["regular_price"]:
                data["sale_price"] = None
                data["discount_percent"] = Decimal("0")

        if "stock_quantity" in data:
            try:
                if int(data["stock_quantity"]) < 0:
                    raise serializers.ValidationError(
                        {"stock_quantity": "تعداد موجودي نمي تواند منفي باشد"}
                    )
            except (TypeError, ValueError):
                raise serializers.ValidationError(
                    {"stock_quantity": "تعداد موجودي نامعتبر است"}
                )

        if "site_id" in data:
            site = Site.objects.filter(id=data["site_id"]).first()
            if not site:
                raise serializers.ValidationError({"site_id": "سايت يافت نشد"})
            if not site.is_active:
                raise serializers.ValidationError({"site_id": "سايت غيرفعال است"})

        return data

    def update(self, instance, validated_data):
        site_id = validated_data.pop("site_id", None)
        if site_id:
            instance.site_id = site_id

        categories = validated_data.pop("categories", None)
        tags = validated_data.pop("tags", None)
        brand = validated_data.pop("brand", None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if brand is not None:
            instance.brand = brand

        instance.save()

        if categories is not None:
            instance.categories.set(categories)
        if tags is not None:
            instance.tags.set(tags)

        return instance

    def create(self, validated_data):
        site_id = validated_data.pop("site_id", None)
        if site_id is not None:
            validated_data["site_id"] = site_id

        categories = validated_data.pop("categories", [])
        tags = validated_data.pop("tags", [])
        brand = validated_data.pop("brand", None)

        product = Product.objects.create(**validated_data)
        if categories:
            product.categories.set(categories)
        if tags:
            product.tags.set(tags)
        if brand:
            product.brand = brand
            product.save()

        return product
