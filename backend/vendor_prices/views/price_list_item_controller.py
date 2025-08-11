from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from vendor_prices.serializers.vendor_selected_product_serializers import PriceListItemSerializer
from vendor_prices.services.price_list_item_service import PriceListItemService
from webscrape.permissions import IsSuperAdminOrVendor


class PriceListItemViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsSuperAdminOrVendor]

    def partial_update(self, request, pk=None):
        user = request.user
        item = PriceListItemService.update_item(
            pk,
            user,
            price=request.data.get("price"),
            discount_percent=request.data.get("discount_percent"),
        )
        serializer = PriceListItemSerializer(item)
        return Response(serializer.data)

    def destroy(self, request, pk=None):
        user = request.user
        PriceListItemService.delete_item(pk, user)
        return Response(status=status.HTTP_204_NO_CONTENT)
