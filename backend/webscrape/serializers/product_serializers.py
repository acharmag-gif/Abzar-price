from rest_framework import serializers
from ..models.product_models import Product, Category, Brand, Tag, ProductPriceHistory
from ..models.company_price_models import CompanyPrice
from .offer_serializers import OfferSerializer

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "site", "name", "slug"]

class BrandSerializer(serializers.ModelSerializer):
    class Meta:
        model = Brand
        fields = ["id", "site", "name", "slug"]

class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "site", "name", "slug"]

class ProductPriceHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductPriceHistory
        fields = ["price", "recorded_at"]

class CompanyPriceSerializer(serializers.ModelSerializer):
    class Meta:
        model = CompanyPrice
        fields = ["id", "price", "carton_count", "created_at"]

class ProductSerializer(serializers.ModelSerializer):
    categories = CategorySerializer(many=True, read_only=True)
    brand = BrandSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    price_history = ProductPriceHistorySerializer(many=True, read_only=True)
    offers = OfferSerializer(many=True, read_only=True)
    latest_company_price = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "site",
            "site_product_id",
            "name",
            "permalink",
            "type",
            "sku",
            "price",
            "regular_price",
            "sale_price",
            "brand",
            "categories",
            "tags",
            "image_url",
            "status",
            "price_history",
            "stock_quantity",
            "stock_status",
            "offers",
            "latest_company_price",
        ]

    def get_latest_company_price(self, obj):
        latest = obj.company_prices.first()  # چون ordering در مدل هست، اولین جدیدترینه
        if latest:
            return CompanyPriceSerializer(latest).data
        return None

class ProductUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = [
            "site_product_id",
            "name",
            "sale_price",
            "regular_price",
            "stock_status",
            "stock_quantity",
            "image_url",
            "status",
            "brand",
        ]