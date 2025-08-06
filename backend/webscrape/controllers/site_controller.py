from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.generics import RetrieveUpdateDestroyAPIView
from django.db import transaction
from ..models import Site
from ..serializers.SiteSerializer import SiteSerializer


class SiteListCreateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        serializer = SiteSerializer(data=request.data)
        if serializer.is_valid():
            is_reference = serializer.validated_data.get("is_reference", False)
            if is_reference:
                # اگر سایت جدید مرجع شد، بقیه غیرمرجع میشن
                Site.objects.filter(is_reference=True).update(is_reference=False)
            site = serializer.save()
            return Response(SiteSerializer(site).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def get(self, request):
        sites = Site.objects.all()
        serializer = SiteSerializer(sites, many=True)
        return Response(serializer.data)


class SiteRetrieveUpdateDestroyAPIView(RetrieveUpdateDestroyAPIView):
    queryset = Site.objects.all()
    serializer_class = SiteSerializer
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def put(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        # اگه is_reference توی درخواست باشه
        is_reference_in_data = "is_reference" in request.data
        if is_reference_in_data and serializer.validated_data.get("is_reference"):
            # اگه این سایت مرجع بشه، بقیه رو غیرمرجع کن
            Site.objects.filter(is_reference=True).exclude(id=instance.id).update(
                is_reference=False
            )

        site = serializer.save()
        return Response(SiteSerializer(site).data)