from rest_framework import viewsets
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from ..models.product_models import Brand, Product
from ..serializers.product_serializers import BrandSerializer, ProductSerializer

class ProductPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100

class BrandViewSet(viewsets.ModelViewSet):
    queryset = Brand.objects.all()
    serializer_class = BrandSerializer

    def retrieve(self, request, *args, **kwargs):
        brand = self.get_object()
        brand_data = self.get_serializer(brand).data  # شامل price_lists هم هست

        products = Product.objects.filter(brand=brand).order_by('id')
        paginator = ProductPagination()
        page = paginator.paginate_queryset(products, request, view=self)
        products_data = ProductSerializer(page, many=True, context={'request': request}).data

        return paginator.get_paginated_response({
            'brand': brand_data,
            'results': products_data,
        })
