from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.contrib.auth import get_user_model
from webscrape.permissions import IsVendorOrAdmin

User = get_user_model()

class VendorViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsVendorOrAdmin]

    def list(self, request):
        role = getattr(request.user, "role", None)
        if role in ("admin", "superadmin"):
            qs = User.objects.filter(role="vendor").only("id","username","first_name","last_name")
        else:
            qs = User.objects.filter(id=request.user.id, role="vendor").only("id","username","first_name","last_name")

        data = [
            {"id": u.id, "username": u.username, "first_name": u.first_name, "last_name": u.last_name}
            for u in qs
        ]
        return Response(data, status=status.HTTP_200_OK)
