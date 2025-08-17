# vendor_prices/views/vendor_selected_product_viewset.py
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction

from rest_framework import status, viewsets
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, PermissionDenied
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated

from vendor_prices.models import VendorSelectedProduct
from vendor_prices.serializers.vendor_selected_product_serializers import VendorSelectedProductSerializer
from vendor_prices.services.vendor_selected_product_service import VendorSelectedProductService
from webscrape.models import ReferenceProduct
from webscrape.permissions import IsVendorOrAdmin

User = get_user_model()


class VendorSelectedProductViewSet(viewsets.ViewSet):
    """
    GET  /api/vendor-selected-products/?vendor_id=...
    POST /api/vendor-selected-products/sync/
         body:
         {
           "desired_reference_ids": [1,2,3]  # یا "1,2,3" یا 1
           "vendor_id": 6                    # برای ادمین/سوپرادمین
         }
    """
    permission_classes = [IsAuthenticated, IsVendorOrAdmin]
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def _resolve_target_vendor(self, request, from_body=False):
        u = request.user
        role = getattr(u, "role", None)
        if role in ("admin", "superadmin"):
            raw = (request.data.get("vendor_id") if from_body
                   else request.query_params.get("vendor_id"))
            if raw in (None, "", "null", "undefined"):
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
        vendor = self._resolve_target_vendor(request, from_body=False)
        qs = (VendorSelectedProduct.objects
              .filter(vendor=vendor)
              .select_related("reference_product")
              .order_by("-created_at"))
        return Response(VendorSelectedProductSerializer(qs, many=True).data)

    @staticmethod
    def _coerce_ids(value, field_name):
        """
        ورودی می‌تونه لیست، استرینگ "1,2,3"، یا مقدار تکی باشه → خروجی: set[int]
        """
        if value in (None, "", "null", "undefined"):
            return None
        ids = set()
        try:
            if isinstance(value, (list, tuple)):
                source = value
            elif isinstance(value, str):
                source = [x.strip() for x in value.split(",") if x.strip() != ""]
            else:
                source = [value]
            for x in source:
                ids.add(int(x))
        except Exception:
            raise ValidationError({field_name: "باید لیست/رشته‌ی آیدی عددی باشد"})
        return ids

    @action(detail=False, methods=["post"], url_path="sync")
    @transaction.atomic
    def sync(self, request):
        vendor = self._resolve_target_vendor(request, from_body=True)

        if settings.DEBUG:
            try:
                print("VSP sync payload keys ->", list(request.data.keys()))
            except Exception:
                pass

        desired_ref_ids = self._coerce_ids(request.data.get("desired_reference_ids"), "desired_reference_ids")
        desired_prod_ids = self._coerce_ids(request.data.get("desired_product_ids"), "desired_product_ids")

        if desired_ref_ids is None and desired_prod_ids is None:
            raise ValidationError({"detail": "یکی از فیلدهای desired_reference_ids یا desired_product_ids را ارسال کنید"})

        if desired_ref_ids is not None:
            # وجود خارجی reference ها
            existing = set(
                ReferenceProduct.objects.filter(id__in=desired_ref_ids)
                .values_list("id", flat=True)
            )
            missing = [rid for rid in desired_ref_ids if rid not in existing]
            if missing:
                return Response({"missing_reference_product_ids": missing}, status=status.HTTP_400_BAD_REQUEST)

            result_qs = VendorSelectedProductService.set_products(vendor, list(desired_ref_ids))
            return Response(VendorSelectedProductSerializer(result_qs, many=True).data, status=status.HTTP_200_OK)

        # اگر desired_product_ids آمد (و reference داشته باشند):
        from webscrape.models import Product  # import lazy تا چرخه ایجاد نشه
        products = Product.objects.filter(id__in=desired_prod_ids).select_related("reference")
        found = {p.id: p for p in products}

        missing_products, no_ref_products = [], []
        for pid in desired_prod_ids:
            p = found.get(pid)
            if not p:
                missing_products.append(pid)
            elif not getattr(p, "reference_id", None):
                no_ref_products.append(pid)

        if missing_products or no_ref_products:
            payload = {}
            if missing_products:
                payload["missing_product_ids"] = missing_products
            if no_ref_products:
                payload["no_reference_product_ids"] = no_ref_products
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)

        ref_ids = list(products.values_list("reference_id", flat=True))
        result_qs = VendorSelectedProductService.set_products(vendor, ref_ids)
        return Response(VendorSelectedProductSerializer(result_qs, many=True).data, status=status.HTTP_200_OK)
