from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from datetime import timedelta
from ..services.get_product_by_id_service import get_product_by_id_service
from ..serializers.product_serializers import (
    ProductSerializer,
    ProductPriceHistorySerializer,
)


@api_view(["GET"])
def get_product_detail_controller(request, pk):
    product = get_product_by_id_service(pk)
    if product is None:
        return Response({"detail": "محصول پیدا نشد"}, status=status.HTTP_404_NOT_FOUND)

    # Serialize product info without price_history for now
    serializer = ProductSerializer(product)
    product_data = serializer.data

    # Get price history of last 30 days
    now = timezone.now()
    month_ago = now - timedelta(days=30)
    recent_prices_qs = product.price_history.filter(
        recorded_at__gte=month_ago
    ).order_by("recorded_at")

    # Serialize price history
    recent_prices_serialized = ProductPriceHistorySerializer(
        recent_prices_qs, many=True
    ).data
    product_data["price_history"] = recent_prices_serialized

    # Extract prices as numbers
    price_values = [
        entry["price"]
        for entry in recent_prices_serialized
        if entry["price"] is not None
    ]

    product_data["price_stats"] = {
        "min_price": min(price_values) if price_values else None,
        "max_price": max(price_values) if price_values else None,
    }

    return Response(product_data, status=status.HTTP_200_OK)
