from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from ..services.product_service import filter_products
from ..serializers.product_serializers import ProductSerializer

@api_view(['GET'])
def get_filtered_products_controller(request):
    filters = {
        "brand": request.GET.get("brand"),
        "category": request.GET.get("category"),
        "min_price": request.GET.get("min_price"),
        "max_price": request.GET.get("max_price"),
        "in_stock": request.GET.get("in_stock"),
        "search": request.GET.get("search"),
    }

    products_qs = filter_products(filters)

    paginator = PageNumberPagination()
    paginator.page_size = 20  # تعداد در هر صفحه

    result_page = paginator.paginate_queryset(products_qs, request)
    serializer = ProductSerializer(result_page, many=True)

    return paginator.get_paginated_response(serializer.data)
