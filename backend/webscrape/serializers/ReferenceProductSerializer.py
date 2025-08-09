from rest_framework import serializers
from ..models import ReferenceProduct
from .product_serializers import ProductSerializer


class ReferenceProductSerializer(serializers.ModelSerializer):
    related_products = serializers.SerializerMethodField()

    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name", "related_products"]

    def get_related_products(self, obj):
        related = obj.related_products.all()[:10]  # محدود به ۱۰ محصول مرتبط
        return ProductSerializer(related, many=True, context=self.context).data
