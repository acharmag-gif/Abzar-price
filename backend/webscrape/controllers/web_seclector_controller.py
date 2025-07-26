# webscrape/views.py

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from ..serializers.SelectorConfigSerializer import SelectorConfigSerializer
from ..services.web_seclector_service import SelectorConfigService

class SelectorConfigListCreateAPIView(APIView):

    def get(self, request):
        objs = SelectorConfigService.list_all()
        serializer = SelectorConfigSerializer(objs, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = SelectorConfigSerializer(data=request.data)
        if serializer.is_valid():
            obj = SelectorConfigService.create(serializer.validated_data)
            return Response(SelectorConfigSerializer(obj).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class SelectorConfigRetrieveUpdateDestroyAPIView(APIView):

    def get(self, request, pk):
        obj = SelectorConfigService.get_by_id(pk)
        if not obj:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = SelectorConfigSerializer(obj)
        return Response(serializer.data)

    def put(self, request, pk):
        serializer = SelectorConfigSerializer(data=request.data)
        if serializer.is_valid():
            obj = SelectorConfigService.update(pk, serializer.validated_data)
            if not obj:
                return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
            return Response(SelectorConfigSerializer(obj).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, pk):
        deleted = SelectorConfigService.delete(pk)
        if not deleted:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)
