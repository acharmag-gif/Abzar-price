# webscrape/views.py

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import viewsets # ModelViewSet یک جایگزین بهتر است
from ..serializers.SelectorConfigSerializer import SelectorConfigSerializer
from ..services.selector_config_service import SelectorConfigService

class SelectorConfigViewSet(viewsets.ModelViewSet):
    queryset = SelectorConfigService.list_all()
    serializer_class = SelectorConfigSerializer
class SelectorConfigListCreateAPIView(APIView):
    """
    دریافت لیست تمام سلکتورها یا ایجاد یک سلکتور جدید.
    """
    def get(self, request):
        objs = SelectorConfigService.list_all()
        serializer = SelectorConfigSerializer(objs, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = SelectorConfigSerializer(data=request.data)
        if serializer.is_valid():
            try:
                obj = SelectorConfigService.create(serializer.validated_data)
                return Response(SelectorConfigSerializer(obj).data, status=status.HTTP_201_CREATED)
            except Exception as e:
                return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class SelectorConfigRetrieveUpdateDestroyAPIView(APIView):
    """
    مشاهده، به‌روزرسانی یا حذف یک سلکتور خاص بر اساس ID.
    """
    def get(self, request, pk):
        obj = SelectorConfigService.get_by_id(pk)
        if not obj:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = SelectorConfigSerializer(obj)
        return Response(serializer.data)

    def put(self, request, pk):
        existing_obj = SelectorConfigService.get_by_id(pk)
        if not existing_obj:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
            
        serializer = SelectorConfigSerializer(existing_obj, data=request.data)
        if serializer.is_valid():
            try:
                obj = SelectorConfigService.update(pk, serializer.validated_data)
                return Response(SelectorConfigSerializer(obj).data)
            except Exception as e:
                return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, pk):
        deleted = SelectorConfigService.delete(pk)
        if not deleted:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)