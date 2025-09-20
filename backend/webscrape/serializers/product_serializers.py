from __future__ import annotations
from decimal import Decimal
from rest_framework import serializers
from django.core.validators import MinValueValidator, MaxValueValidator

from ..models import (
    Product,
    Category,
    Brand,
    Tag,
    CompanyPrice,
    Site,
    ReferenceProduct,
    PriceReviewCandidate,
)


# ------------------- Base Serializers -------------------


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


# ------------------- Candidate Serializer -------------------


class CandidateSerializer(serializers.ModelSerializer):
    shop = serializers.SerializerMethodField()
    url = serializers.SerializerMethodField()

    class Meta:
        model = PriceReviewCandidate
        fields = [
            "id",
            "source",
            "source_ref",
            "base_price",
            "final_price",
            "status",
            "is_invalid",
            "created_at",
            "decided_at",
            "expires_at",
            "shop",
            "url",
        ]

    def get_shop(self, obj):
        md = obj.metadata or {}
        return md.get("shop") or md.get("shop_name")

    def get_url(self, obj):
        md = obj.metadata or {}
        return md.get("url") or obj.source_ref


# ------------------- Product Serializer (read) -------------------


class ProductSerializer(serializers.ModelSerializer):
    site_id = serializers.IntegerField(source="site.id", read_only=True)
    site_name = serializers.CharField(source="site.name", read_only=True)
    brand = BrandSerializer(read_only=True)
    categories = CategorySerializer(many=True, read_only=True)
    tags = TagSerializer(many=True, read_only=True)

    in_stock = serializers.SerializerMethodField()
    latest_company_price = serializers.SerializerMethodField()
    latest_company_available = serializers.SerializerMethodField()
    latest_company_price_created_at = serializers.SerializerMethodField()
    reference_product_sku = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "site_id",
            "site_name",
            "woo_id",
            "name",
            "permalink",
            "sku",
            "price",
            "regular_price",
            "sale_price",
            "discount_percent",
            "use_company_price",
            "brand",
            "categories",
            "tags",
            "image_url",
            "status",
            "stock_quantity",
            "stock_status",
            "in_stock",
            "latest_company_price",
            "latest_company_available",
            "latest_company_price_created_at",
            "reference_product_sku",
        ]

    def _latest_cp(self, obj: Product) -> CompanyPrice | None:
        return obj.company_prices.order_by("-created_at").first()

    def get_in_stock(self, obj: Product) -> bool:
        if getattr(obj, "stock_status", None):
            return str(obj.stock_status).lower() == "instock"
        cp = self._latest_cp(obj)
        return bool(cp.is_available) if cp and cp.is_available is not None else False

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


# ------------------- Product Update Serializer (write) -------------------


class ProductUpdateSerializer(serializers.ModelSerializer):
    site_id = serializers.IntegerField(write_only=True, required=False)
    woo_id = serializers.IntegerField(required=False)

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

        if (
            data.get("regular_price")
            and data.get("sale_price") is not None
            and "discount_percent" not in data
        ):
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


class ProductDetailSerializer(ProductSerializer):
    price_history = serializers.SerializerMethodField()
    candidates = CandidateSerializer(many=True, read_only=True)

    class Meta(ProductSerializer.Meta):
        fields = ProductSerializer.Meta.fields + ["price_history", "candidates"]

    def get_price_history(self, obj):
        return [
            {"price": ph.price, "recorded_at": ph.recorded_at}
            for ph in obj.price_history.all()
        ]
