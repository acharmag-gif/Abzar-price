from rest_framework import serializers
from ..models import VendorPriceList, VendorPriceItem
from webscrape.models import ReferenceProduct

class ReferenceProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferenceProduct
        fields = ['id', 'sku', 'name']

class VendorPriceItemSerializer(serializers.ModelSerializer):
    reference_product = serializers.PrimaryKeyRelatedField(queryset=ReferenceProduct.objects.all())

    class Meta:
        model = VendorPriceItem
        fields = ['id', 'reference_product', 'price', 'discount_percentage']

class VendorPriceListSerializer(serializers.ModelSerializer):
    items = VendorPriceItemSerializer(many=True)
    vendor = serializers.StringRelatedField(read_only=True)

    class Meta:
        model = VendorPriceList
        fields = ['id', 'vendor', 'created_at', 'expiration_date', 'active', 'items']

    def create(self, validated_data):
        items_data = validated_data.pop('items')
        vendor = self.context['request'].user

        # حذف لیست قیمت قبلی اگر هست
        VendorPriceList.objects.filter(vendor=vendor).delete()

        price_list = VendorPriceList.objects.create(vendor=vendor, **validated_data)
        for item_data in items_data:
            VendorPriceItem.objects.create(price_list=price_list, **item_data)
        return price_list

    def update(self, instance, validated_data):
        items_data = validated_data.pop('items', None)
        instance.expiration_date = validated_data.get('expiration_date', instance.expiration_date)
        instance.active = validated_data.get('active', instance.active)
        instance.save()

        if items_data is not None:
            instance.items.all().delete()
            for item_data in items_data:
                VendorPriceItem.objects.create(price_list=instance, **item_data)
        return instance
