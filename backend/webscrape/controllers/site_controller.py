from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.generics import RetrieveUpdateDestroyAPIView
from ..models import Site
from ..serializers.SiteSerializer import SiteSerializer


class SiteListCreateAPIView(APIView):
    """
    API برای مشاهده لیست سایت‌ها و اضافه کردن سایت جدید
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        sites = Site.objects.all()
        serializer = SiteSerializer(sites, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = SiteSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class SiteRetrieveUpdateDestroyAPIView(RetrieveUpdateDestroyAPIView):
    """
    API برای مشاهده، بروزرسانی و حذف یک سایت خاص
    """
    queryset = Site.objects.all()
    serializer_class = SiteSerializer
    permission_classes = [IsAuthenticated]
