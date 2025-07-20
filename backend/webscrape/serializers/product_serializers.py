from rest_framework import serializers
from ..models.product_models import Product, Category, Brand, Tag, ProductPriceHistory


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug"]


class BrandSerializer(serializers.ModelSerializer):
    class Meta:
        model = Brand
        fields = ["id", "name", "slug"]


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "slug"]


class ProductPriceHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductPriceHistory
        fields = ["price", "recorded_at"]


class ProductSerializer(serializers.ModelSerializer):
    categories = CategorySerializer(many=True)
    brands = BrandSerializer(many=True)
    tags = TagSerializer(many=True)
    price_history = ProductPriceHistorySerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "permalink",
            "type",
            "sku",
            "price",
            "regular_price",
            "stock_status",
            "stock_quantity",
            "categories",
            "brands",
            "tags",
            "image_url",
            "status",
            "price_history",
        ]

    categories = CategorySerializer(many=True)
    brands = BrandSerializer(many=True)
    tags = TagSerializer(many=True)
    price_history = ProductPriceHistorySerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "permalink",
            "type",
            "sku",
            "price",
            "regular_price",
            "categories",
            "brands",
            "tags",
            "image_url",
            "status",
            "price_history",
            "stock_quantity",
            "stock_status",
        ]


class ProductUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = [
            "name",
            "sale_price",
            "regular_price",
            "stock_status",
            "stock_quantity",
            "image_url",
            "status",
        ]

