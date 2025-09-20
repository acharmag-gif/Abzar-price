from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from datetime import timedelta
from django.db.models import Min, Max

from ..services.get_product_by_id_service import get_product_by_id_service
from ..serializers.product_serializers import ProductDetailSerializer


@api_view(["GET"])
def get_product_detail_controller(request, pk):
    product = get_product_by_id_service(pk)
    if product is None:
        return Response({"detail": "محصول پیدا نشد"}, status=status.HTTP_404_NOT_FOUND)

    # Serialize with full details (includes price_history + candidates)
    serializer = ProductDetailSerializer(product, context={"request": request})
    product_data = serializer.data

    # محاسبه‌ی آمار قیمت ۳۰ روز اخیر با ORM
    month_ago = timezone.now() - timedelta(days=30)
    stats = product.price_history.filter(recorded_at__gte=month_ago).aggregate(
        min_price=Min("price"),
        max_price=Max("price"),
    )
    product_data["price_stats"] = stats

    return Response(product_data, status=status.HTTP_200_OK)
