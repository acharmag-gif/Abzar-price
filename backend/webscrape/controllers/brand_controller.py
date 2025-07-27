# views/brand_controller.py

from rest_framework import viewsets
from rest_framework.response import Response
from ..models.product_models import Brand, Product
from ..serializers.product_serializers import BrandSerializer, ProductSerializer

class BrandViewSet(viewsets.ModelViewSet):
    queryset = Brand.objects.all()
    serializer_class = BrandSerializer

    def retrieve(self, request, *args, **kwargs):
        brand = self.get_object()
        brand_data = self.get_serializer(brand).data  # شامل counts هم هست
        products = Product.objects.filter(brand=brand)
        products_data = ProductSerializer(products, many=True).data

        return Response({
            'brand': brand_data,
            'products': products_data
        })
