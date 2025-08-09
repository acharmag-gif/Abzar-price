# webscrape/controllers/product_reference_controller.py
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from rest_framework import status
from ..services.product_service import filter_products
from ..serializers.product_serializers import ProductSerializer
from ..models import Site

@api_view(["GET"])
def get_reference_products_controller(request):
    if not Site.objects.filter(is_reference=True).exists():
        return Response({"detail": "سایت مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)

    filters = {
        "brand_id": request.GET.get("brand_id", "").strip() or None,
        "category": request.GET.get("category", "").strip() or None,
        "min_price": request.GET.get("min_price", "").strip() or None,
        "max_price": request.GET.get("max_price", "").strip() or None,
        "in_stock": request.GET.get("in_stock", "").strip() or None,
        "search": request.GET.get("search", "").strip() or None,
        "sku": request.GET.get("sku", "").strip() or None,
        "reference_only": True,  # فقط سایت مرجع
    }

    products_qs = filter_products(filters)
    paginator = PageNumberPagination()
    paginator.page_size = 10
    result_page = paginator.paginate_queryset(products_qs, request)
    serializer = ProductSerializer(result_page, many=True)
    return paginator.get_paginated_response(serializer.data)
