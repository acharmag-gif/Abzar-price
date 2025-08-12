# vendor_prices/views/price_list_item_viewset.py
from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied as DRFPermissionDenied
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from vendor_prices.serializers.vendor_selected_product_serializers import PriceListItemSerializer
from vendor_prices.services.price_list_item_service import PriceListItemService

class PriceListItemViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def partial_update(self, request, pk=None):
        try:
            item = PriceListItemService.update_item(
                pk,
                request.user,
                price=request.data.get("price"),
                discount_percent=request.data.get("discount_percent"),
                final_price=request.data.get("final_price"),
                is_active=request.data.get("is_active"),
                expires_at=request.data.get("expires_at"),
            )
        except DjangoPermissionDenied:
            raise DRFPermissionDenied("اجازه ویرایش ندارید")
        ser = PriceListItemSerializer(item)
        return Response(ser.data)

    def destroy(self, request, pk=None):
        try:
            PriceListItemService.delete_item(pk, request.user)
        except DjangoPermissionDenied:
            raise DRFPermissionDenied("اجازه حذف ندارید")
        return Response(status=status.HTTP_204_NO_CONTENT)
