from rest_framework import serializers
from ..models import Product, Category, Brand, Tag, ProductPriceHistory
from ..models import Site  # اضافه کردن ایمپورت مدل Site
from ..models import CompanyPrice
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
    site_id = serializers.IntegerField(source='site.id', read_only=True)  # اضافه کردن فیلد site_id

    class Meta:
        model = Product
        fields = [
            "id",
            "site",
            "site_id",  # اضافه شده
            "woo_id",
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
        latest = obj.company_prices.order_by("-created_at").first()
        if latest:
            return CompanyPriceSerializer(latest).data
        return None

class ProductUpdateSerializer(serializers.ModelSerializer):
    brand = serializers.PrimaryKeyRelatedField(
        queryset=Brand.objects.all(),
        required=False,
        allow_null=True,
    )
    categories = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(),
        many=True,
        required=False,
    )
    tags = serializers.PrimaryKeyRelatedField(
        queryset=Tag.objects.all(),
        many=True,
        required=False,
    )
    site_id = serializers.IntegerField(required=False)  # اضافه کردن فیلد site_id

    class Meta:
        model = Product
        fields = [
            "woo_id",
            "name",
            "permalink",
            "type",
            "sku",
            "price",
            "regular_price",
            "sale_price",
            "stock_status",
            "stock_quantity",
            "image_url",
            "status",
            "brand",
            "categories",
            "tags",
            "site_id",  # اضافه شده
        ]
        extra_kwargs = {
            'site_id': {'write_only': True}  # فقط برای نوشتن
        }

    def validate(self, data):
        """
        اعتبارسنجی پیشرفته برای داده‌های محصول
        """
        # اعتبارسنجی قیمت‌ها
        if 'regular_price' in data:
            try:
                if float(data['regular_price']) <= 0:
                    raise serializers.ValidationError({
                        'regular_price': 'قیمت اصلی باید بزرگتر از صفر باشد.'
                    })
            except (TypeError, ValueError):
                raise serializers.ValidationError({
                    'regular_price': 'مقدار قیمت اصلی نامعتبر است.'
                })

        if 'sale_price' in data and data['sale_price'] is not None:
            try:
                if float(data['sale_price']) < 0:
                    raise serializers.ValidationError({
                        'sale_price': 'قیمت فروش نمی‌تواند منفی باشد.'
                    })
            except (TypeError, ValueError):
                raise serializers.ValidationError({
                    'sale_price': 'مقدار قیمت فروش نامعتبر است.'
                })

        # اعتبارسنجی موجودی
        if 'stock_quantity' in data:
            try:
                if int(data['stock_quantity']) < 0:
                    raise serializers.ValidationError({
                        'stock_quantity': 'تعداد موجودی نمی‌تواند منفی باشد.'
                    })
            except (TypeError, ValueError):
                raise serializers.ValidationError({
                    'stock_quantity': 'مقدار موجودی نامعتبر است.'
                })

        # اعتبارسنجی سایت
        if 'site_id' in data:
            try:
                site = Site.objects.get(id=data['site_id'])
                if not site.is_active:
                    raise serializers.ValidationError({
                        'site_id': 'سایت مورد نظر غیرفعال است.'
                    })
            except Site.DoesNotExist:
                raise serializers.ValidationError({
                    'site_id': 'سایت مورد نظر یافت نشد.'
                })

        return data

    def update(self, instance, validated_data):
        """
        به‌روزرسانی محصول با مدیریت روابط
        """
        # مدیریت سایت
        if 'site_id' in validated_data:
            instance.site_id = validated_data.pop('site_id')

        # مدیریت روابط ManyToMany
        categories = validated_data.pop('categories', None)
        tags = validated_data.pop('tags', None)

        # به‌روزرسانی فیلدهای معمولی
        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        instance.save()

        # به‌روزرسانی روابط
        if categories is not None:
            instance.categories.set(categories)
        if tags is not None:
            instance.tags.set(tags)

        return instance

    def create(self, validated_data):
        """
        ایجاد محصول جدید با مدیریت روابط
        """
        # مدیریت سایت
        site_id = validated_data.pop('site_id', None)
        if site_id:
            validated_data['site_id'] = site_id

        # مدیریت روابط ManyToMany
        categories = validated_data.pop('categories', [])
        tags = validated_data.pop('tags', [])

        # ایجاد محصول
        product = Product.objects.create(**validated_data)

        # تنظیم روابط
        product.categories.set(categories)
        product.tags.set(tags)

        return product