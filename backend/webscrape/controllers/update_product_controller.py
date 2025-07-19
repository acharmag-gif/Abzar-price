from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.shortcuts import get_object_or_404
from ..models.product_models import Product
from ..serializers.product_serializers import ProductSerializer, ProductUpdateSerializer
from ..services.update_product_service import update_product


class ProductUpdateAPIView(APIView):
    def put(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        serializer = ProductUpdateSerializer(data=request.data)
        if serializer.is_valid():
            updated_product = update_product(product, serializer.validated_data)
            response_serializer = ProductSerializer(updated_product)
            return Response(response_serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        serializer = ProductUpdateSerializer(data=request.data, partial=True)
        if serializer.is_valid():
            updated_product = update_product(product, serializer.validated_data)
            response_serializer = ProductSerializer(updated_product)
            return Response(response_serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
