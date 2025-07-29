from rest_framework import serializers
from django.utils import timezone
from ..models.company_price_models import (
    CompanyPriceList,
    CompanyPriceItem,
    CompanyPriceHistory,
)
from ..models.product_models import Product


class CompanyPriceHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CompanyPriceHistory
        fields = ["company_price", "units_per_carton", "recorded_at"]


class CompanyPriceItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    company_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, allow_null=True
    )
    units_per_carton = serializers.IntegerField(required=False, allow_null=True)
    latest_price = serializers.SerializerMethodField()

    class Meta:
        model = CompanyPriceItem
        fields = [
            "id",
            "product",
            "product_name",
            "company_price",
            "units_per_carton",
            "latest_price",
        ]

    def get_latest_price(self, obj):
        latest_history = obj.price_histories.order_by("-recorded_at").first()
        if latest_history:
            return {
                "company_price": latest_history.company_price,
                "units_per_carton": latest_history.units_per_carton,
                "recorded_at": latest_history.recorded_at,
            }
        return None


class CompanyPriceListSerializer(serializers.ModelSerializer):
    brand_name = serializers.CharField(source="brand.name", read_only=True)
    items = CompanyPriceItemSerializer(many=True, required=False)

    class Meta:
        model = CompanyPriceList
        fields = ["id", "brand", "brand_name", "name", "created_at", "items"]

    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        price_list = CompanyPriceList.objects.create(**validated_data)

        for item_data in items_data:
            product = item_data.get("product")
            if isinstance(product, int):
                product = Product.objects.get(id=product)

            company_price = item_data.get("company_price")
            units_per_carton = item_data.get("units_per_carton")

            price_item = CompanyPriceItem.objects.create(
                price_list=price_list,
                product=product,
                company_price=company_price,
                units_per_carton=units_per_carton
            )

            if company_price is not None or units_per_carton is not None:
                CompanyPriceHistory.objects.create(
                    company_price_item=price_item,
                    company_price=company_price,
                    units_per_carton=units_per_carton,
                    recorded_at=timezone.now(),
                )
        return price_list

    def update(self, instance, validated_data):
        items_data = validated_data.pop("items", [])
        instance.name = validated_data.get("name", instance.name)
        instance.save()

        existing_items = {item.product_id: item for item in instance.items.all()}

        for item_data in items_data:
            product = item_data.get("product")
            if isinstance(product, int):
                product = Product.objects.get(id=product)

            company_price = item_data.get("company_price")
            units_per_carton = item_data.get("units_per_carton")

            if product.id in existing_items:
                item = existing_items[product.id]
                item.company_price = company_price
                item.units_per_carton = units_per_carton
                item.save()
                if company_price is not None or units_per_carton is not None:
                    CompanyPriceHistory.objects.create(
                        company_price_item=item,
                        company_price=company_price,
                        units_per_carton=units_per_carton,
                        recorded_at=timezone.now(),
                    )
            else:
                price_item = CompanyPriceItem.objects.create(
                    price_list=instance,
                    product=product,
                    company_price=company_price,
                    units_per_carton=units_per_carton
                )
                if company_price is not None or units_per_carton is not None:
                    CompanyPriceHistory.objects.create(
                        company_price_item=price_item,
                        company_price=company_price,
                        units_per_carton=units_per_carton,
                        recorded_at=timezone.now(),
                    )
        return instance


class ProductSerializer(serializers.ModelSerializer):
    latest_company_price_item = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "latest_company_price_item"]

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