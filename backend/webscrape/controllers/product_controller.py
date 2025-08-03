# views.py
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from ..services.product_service import filter_products
from ..serializers.product_serializers import ProductSerializer
from rest_framework import status

@api_view(['GET'])
def get_filtered_products_controller(request):
    filters = {
        "brand_id": request.GET.get("brand_id"),
        "category": request.GET.get("category"),
        "min_price": request.GET.get("min_price"),
        "max_price": request.GET.get("max_price"),
        "in_stock": request.GET.get("in_stock"),
        "search": request.GET.get("search"),
    }

    # بررسی brand_id
    if filters.get("brand_id"):
        try:
            from ..models import Brand
            brand_id = int(filters["brand_id"])
            if not Brand.objects.filter(id=brand_id).exists():
                return Response({"detail": "برند یافت نشد"}, status=status.HTTP_404_NOT_FOUND)
        except ValueError:
            return Response({"detail": "شناسه برند نامعتبر است"}, status=status.HTTP_400_BAD_REQUEST)

    products_qs = filter_products(filters)

    paginator = PageNumberPagination()
    paginator.page_size = 10  # همگام با فرانت‌اند

    result_page = paginator.paginate_queryset(products_qs, request)
    serializer = ProductSerializer(result_page, many=True)

    return paginator.get_paginated_response(serializer.data)