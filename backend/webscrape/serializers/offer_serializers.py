from rest_framework import serializers
from ..models.offer_models import Offer

class OfferSerializer(serializers.ModelSerializer):
    class Meta:
        model = Offer
        fields = ['product', 'shop_name', 'price', 'product_name', 'url', 'created_at']

class ScrapeRequestSerializer(serializers.Serializer):
    site_id = serializers.IntegerField()
    site_product_id = serializers.IntegerField()
    url = serializers.URLField()

class ScrapeResponseSerializer(serializers.Serializer):
    site_id = serializers.IntegerField()
    site_product_id = serializers.IntegerField()
    url = serializers.URLField()
    price = serializers.CharField(allow_null=True)
    product_name = serializers.CharField(allow_null=True)
    shop_name = serializers.CharField(allow_null=True)

class ScrapeInputSerializer(serializers.Serializer):
    items = ScrapeRequestSerializer(many=True)

    def to_internal_value(self, data):
        # اگر ورودی یه دیکشنری تکی باشه، به لیست تبدیلش کن
        if isinstance(data, dict):
            data = [data]
        return super().to_internal_value({'items': data})