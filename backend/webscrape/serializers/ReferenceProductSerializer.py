from rest_framework import serializers
from ..models import ReferenceProduct
from .product_serializers import ProductSerializer


class ReferenceProductSerializer(serializers.ModelSerializer):
    # محدود کردن related_products به 10 تای اول (اگر می‌خوای می‌تونی تغییرش بدی)
    related_products = serializers.SerializerMethodField()

    class Meta:
        model = ReferenceProduct
        fields = ["id", "sku", "name", "related_products"]

    def get_related_products(self, obj):
        related = obj.related_products.all()[:10]  # محدود به 10 محصول مرتبط
        return ProductSerializer(related, many=True).data
