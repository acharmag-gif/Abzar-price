from rest_framework import serializers
from django.core.validators import MinValueValidator, MaxValueValidator
from ..models import Product, Category, Brand, Tag, ProductPriceHistory, Site, CompanyPrice, ReferenceProduct
from .offer_serializers import OfferSerializer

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
    site_id = serializers.IntegerField(source="site.id", read_only=True)
    site_name = serializers.SerializerMethodField()
    reference_product_sku = serializers.SerializerMethodField()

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
            "price_history",
            "stock_quantity",
            "stock_status",
            "offers",
            "latest_company_price",
            "reference_product_sku",
        ]

    def get_site_name(self, obj):
        return obj.site.name if obj.site else None

    def get_latest_company_price(self, obj):
        latest = obj.company_prices.order_by("-created_at").first()
        if latest:
            return CompanyPriceSerializer(latest).data
        return None

    def get_reference_product_sku(self, obj):
        try:
            reference_product = ReferenceProduct.objects.get(main_product=obj)
            return reference_product.sku
        except ReferenceProduct.DoesNotExist:
            return None

class ProductUpdateSerializer(serializers.ModelSerializer):
    site_id = serializers.IntegerField(write_only=True, required=True)
    woo_id = serializers.IntegerField(required=True)
    brand = serializers.PrimaryKeyRelatedField(queryset=Brand.objects.all(), required=False, allow_null=True)
    categories = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), many=True, required=False)
    tags = serializers.PrimaryKeyRelatedField(queryset=Tag.objects.all(), many=True, required=False)
    use_company_price = serializers.BooleanField(required=False)
    regular_price = serializers.DecimalField(max_digits=20, decimal_places=0, required=False)
    sale_price = serializers.DecimalField(max_digits=20, decimal_places=0, required=False, allow_null=True)
    discount_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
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
        extra_kwargs = {
            "name": {"required": False},
            "stock_status": {"required": False},
            "stock_quantity": {"required": False},
            "status": {"required": False},
            "site_id": {"write_only": True},
        }

    def validate(self, data):
        updatable_fields = [
            "name",
            "regular_price",
            "sale_price",
            "stock_status",
            "stock_quantity",
            "status",
            "brand",
            "categories",
            "tags",
            "use_company_price",
            "discount_percent",
        ]

        if not any(field in data for field in updatable_fields):
            raise serializers.ValidationError(
                {
                    "detail": "حداقل یکی از فیلدهای قابل ویرایش باید در درخواست وجود داشته باشد."
                }
            )

        if "regular_price" in data and data["regular_price"] is not None:
            try:
                if float(data["regular_price"]) <= 0:
                    raise serializers.ValidationError(
                        {"regular_price": "قیمت اصلی باید بزرگتر از صفر باشد."}
                    )
            except (TypeError, ValueError):
                raise serializers.ValidationError(
                    {"regular_price": "مقدار قیمت اصلی نامعتبر است."}
                )

        if "sale_price" in data and data["sale_price"] is not None:
            try:
                if float(data["sale_price"]) < 0:
                    raise serializers.ValidationError(
                        {"sale_price": "قیمت فروش نمی‌تواند منفی باشد."}
                    )
            except (TypeError, ValueError):
                raise serializers.ValidationError(
                    {"sale_price": "مقدار قیمت فروش نامعتبر است."}
                )

        if (
            "regular_price" in data
            and "sale_price" in data
            and data["sale_price"] is not None
        ):
            if float(data["sale_price"]) > float(data["regular_price"]):
                raise serializers.ValidationError(
                    {"sale_price": "قیمت فروش نمی‌تواند بیشتر از قیمت اصلی باشد."}
                )

        if "stock_quantity" in data and data["stock_quantity"] is not None:
            try:
                if int(data["stock_quantity"]) < 0:
                    raise serializers.ValidationError(
                        {"stock_quantity": "تعداد موجودی نمی‌تواند منفی باشد."}
                    )
            except (TypeError, ValueError):
                raise serializers.ValidationError(
                    {"stock_quantity": "مقدار موجودی نامعتبر است."}
                )

        if "site_id" in data:
            try:
                site = Site.objects.get(id=data["site_id"])
                if not site.is_active:
                    raise serializers.ValidationError(
                        {"site_id": "سایت مورد نظر غیرفعال است."}
                    )
            except Site.DoesNotExist:
                raise serializers.ValidationError(
                    {"site_id": "سایت مورد نظر یافت نشد."}
                )

        return data

    def update(self, instance, validated_data):
        site_id = validated_data.pop("site_id", None)
        if site_id:
            instance.site_id = site_id

        categories = validated_data.pop("categories", None)
        tags = validated_data.pop("tags", None)
        brand = validated_data.pop("brand", None)
        discount_percent = validated_data.pop("discount_percent", None)

        if brand is not None:
            instance.brand = brand
        if discount_percent is not None:
            instance.discount_percent = discount_percent
        if "use_company_price" in validated_data:
            instance.use_company_price = validated_data.pop("use_company_price")

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        instance.save()  # این متد calculate_prices رو فراخوانی می‌کنه

        if categories is not None:
            instance.categories.set(categories)
        if tags is not None:
            instance.tags.set(tags)

        return instance

    def create(self, validated_data):
        site_id = validated_data.pop("site_id", None)
        if site_id:
            validated_data["site_id"] = site_id

        categories = validated_data.pop("categories", [])
        tags = validated_data.pop("tags", [])
        discount_percent = validated_data.pop("discount_percent", None)
        use_company_price = validated_data.pop("use_company_price", False)

        validated_data["use_company_price"] = use_company_price
        if discount_percent is not None:
            validated_data["discount_percent"] = discount_percent

        product = Product.objects.create(**validated_data)

        product.categories.set(categories)
        product.tags.set(tags)

        return product