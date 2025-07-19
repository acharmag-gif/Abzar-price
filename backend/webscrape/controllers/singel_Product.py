from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from ..services.get_product_by_id_service import get_product_by_id_service
from ..serializers.product_serializers import ProductSerializer

@api_view(['GET'])
def get_product_detail_controller(request, pk):
    product = get_product_by_id_service(pk)
    if product is None:
        return Response({'detail': 'محصول پیدا نشد'}, status=status.HTTP_404_NOT_FOUND)

    serializer = ProductSerializer(product)
    return Response(serializer.data, status=status.HTTP_200_OK)
