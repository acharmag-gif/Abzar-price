from rest_framework import serializers
from ..models.company_price_models import CompanyPriceList, CompanyPriceItem
from ..models.product_models import Product

class CompanyPriceItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    units_per_carton = serializers.IntegerField(required=False, allow_null=True)

    class Meta:
        model = CompanyPriceItem
        fields = ['id', 'product', 'product_name', 'company_price', 'units_per_carton']

class CompanyPriceListSerializer(serializers.ModelSerializer):
    brand_name = serializers.CharField(source='brand.name', read_only=True)
    items = CompanyPriceItemSerializer(many=True)

    class Meta:
        model = CompanyPriceList
        fields = ['id', 'brand', 'brand_name', 'name', 'created_at', 'items']

    def create(self, validated_data):
        items_data = validated_data.pop('items', [])
        price_list = CompanyPriceList.objects.create(**validated_data)
        for item_data in items_data:
            CompanyPriceItem.objects.create(
                price_list=price_list,
                product=item_data['product'],
                company_price=item_data['company_price'],
                units_per_carton=item_data.get('units_per_carton')
            )
        return price_list

    def update(self, instance, validated_data):
        items_data = validated_data.pop('items', [])
        instance.name = validated_data.get('name', instance.name)
        instance.save()

        # به‌روزرسانی آیتم‌ها:
        existing_items = {item.product_id: item for item in instance.items.all()}
        for item_data in items_data:
            product = item_data['product']
            company_price = item_data['company_price']
            units_per_carton = item_data.get('units_per_carton')
            if product.id in existing_items:
                item = existing_items[product.id]
                item.company_price = company_price
                item.units_per_carton = units_per_carton
                item.save()
            else:
                CompanyPriceItem.objects.create(
                    price_list=instance,
                    product=product,
                    company_price=company_price,
                    units_per_carton=units_per_carton
                )
        return instance
