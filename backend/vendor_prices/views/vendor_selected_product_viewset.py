# vendor_prices/views/vendor_selected_product_viewset.py
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, PermissionDenied
from django.contrib.auth import get_user_model

from vendor_prices.models import VendorSelectedProduct
from webscrape.models import ReferenceProduct
from webscrape.permissions import IsVendorOrAdmin

from vendor_prices.serializers.vendor_selected_product_serializers import (
    VendorSelectedProductSerializer,
)

User = get_user_model()


class VendorSelectedProductViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsVendorOrAdmin]

    # تعیین وندور هدف برای ادمین/سوپرادمین (از query/body) و برای وندور = خود کاربر
    def _resolve_target_vendor(self, request):
        u = request.user
        role = getattr(u, "role", None)
        if role in ("admin", "superadmin"):
            raw = request.query_params.get("vendor_id")
            if not raw or raw in ("undefined", "null", ""):
                raise ValidationError({"vendor_id": "vendor_id الزامی است"})
            try:
                vid = int(raw)
            except (TypeError, ValueError):
                raise ValidationError({"vendor_id": "vendor_id نامعتبر است"})
            try:
                return User.objects.get(id=vid, role="vendor")
            except User.DoesNotExist:
                raise ValidationError({"vendor_id": "همکار معتبر یافت نشد"})
        if role == "vendor":
            return u
        raise PermissionDenied("اجازه ندارید")

    def list(self, request):
        vendor = self._resolve_target_vendor(request)
        qs = (
            VendorSelectedProduct.objects.filter(vendor=vendor)
            .select_related("reference_product")
            .order_by("-created_at")
        )
        ser = VendorSelectedProductSerializer(qs, many=True)
        return Response(ser.data)

    def retrieve(self, request, pk=None):
        try:
            obj = VendorSelectedProduct.objects.select_related(
                "reference_product", "vendor"
            ).get(pk=pk)
        except VendorSelectedProduct.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

        u = request.user
        if getattr(u, "role", None) not in ("admin", "superadmin") and obj.vendor_id != u.id:
            raise PermissionDenied("اجازه ندارید")

        ser = VendorSelectedProductSerializer(obj)
        return Response(ser.data)

    def create(self, request):
        u = request.user
        data = request.data or {}

        # ادمین/سوپرادمین: vendor_id باید در body باشد
        target_vendor = u
        if getattr(u, "role", None) in ("admin", "superadmin"):
            raw = data.get("vendor_id")
            if raw in (None, "", "undefined", "null"):
                raise ValidationError({"vendor_id": "vendor_id الزامی است"})
            try:
                vid = int(raw)
            except (TypeError, ValueError):
                raise ValidationError({"vendor_id": "vendor_id نامعتبر است"})
            try:
                target_vendor = User.objects.get(id=vid, role="vendor")
            except User.DoesNotExist:
                raise ValidationError({"vendor_id": "همکار معتبر یافت نشد"})
        elif getattr(u, "role", None) != "vendor":
            raise PermissionDenied("اجازه ندارید")

        rp_id = data.get("reference_product_id")
        if not rp_id:
            raise ValidationError({"reference_product_id": "الزامی"})
        try:
            rp = ReferenceProduct.objects.get(id=int(rp_id))
        except Exception:
            raise ValidationError({"reference_product_id": "نامعتبر"})

        obj, created = VendorSelectedProduct.objects.get_or_create(
            vendor=target_vendor, reference_product=rp
        )
        ser = VendorSelectedProductSerializer(obj)
        return Response(
            ser.data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def destroy(self, request, pk=None):
        try:
            obj = VendorSelectedProduct.objects.select_related("vendor").get(pk=pk)
        except VendorSelectedProduct.DoesNotExist:
            return Response(status=status.HTTP_204_NO_CONTENT)

        u = request.user
        if getattr(u, "role", None) not in ("admin", "superadmin") and obj.vendor_id != u.id:
            raise PermissionDenied("اجازه ندارید")

        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
