from rest_framework import serializers
from ..models.product_models import Product, Category, Brand, Tag, ProductPriceHistory
from ..models.company_price_models import CompanyPriceList, CompanyPriceItem
from .company_price_serializers import CompanyPriceListSerializer


class CategorySerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False)

    class Meta:
        model = Category
        fields = ["id", "name", "slug"]


class BrandSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False)
    products_count = serializers.SerializerMethodField()
    price_lists_count = serializers.SerializerMethodField()
    price_lists = CompanyPriceListSerializer(many=True, read_only=True)

    class Meta:
        model = Brand
        fields = [
            "id",
            "name",
            "slug",
            "products_count",
            "price_lists_count",
            "price_lists",
        ]

    def get_products_count(self, obj):
        return obj.products.count()

    def get_price_lists_count(self, obj):
        return CompanyPriceList.objects.filter(brand=obj).count()


class TagSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False)

    class Meta:
        model = Tag
        fields = ["id", "name", "slug"]


class ProductPriceHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductPriceHistory
        fields = ["price", "recorded_at"]


class ProductSerializer(serializers.ModelSerializer):
    categories = CategorySerializer(many=True, read_only=True)
    brand = BrandSerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    price_history = ProductPriceHistorySerializer(many=True, read_only=True)
    # اگر لازم داری افزونه آفر هم داری
    # offers = OfferSerializer(many=True, read_only=True)  # فرض کردم هست

    latest_company_price_item = serializers.SerializerMethodField()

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
            "brand",
            "tags",
            "image_url",
            "status",
            "price_history",
            "stock_quantity",
            "stock_status",
            # "offers",
            "latest_company_price_item",
        ]

    def get_latest_company_price_item(self, obj):
        latest_price_list = CompanyPriceList.objects.filter(brand=obj.brand).order_by('-created_at').first()
        if not latest_price_list:
            return None
        try:
            item = CompanyPriceItem.objects.get(price_list=latest_price_list, product=obj)
            return {
                "company_price": item.company_price,
                "units_per_carton": item.units_per_carton,
            }
        except CompanyPriceItem.DoesNotExist:
            return None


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
