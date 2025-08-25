from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied, NotFound

from webscrape.models import PartnerInventoryList, PartnerInventoryItem, ReferenceProduct
from webscrape.serializers.partner_inventory_serializer import (
    PartnerInventoryListSerializer,
    PartnerInventoryItemSerializer,
)
from webscrape.permissions import IsOwnerOrAdmin
from webscrape.services.partner_inventory_service import apply_company_price, bulk_apply_company_price

def _require_admin(user):
    role = getattr(user, "role", None)
    if role not in ("admin", "superadmin"):
        raise PermissionDenied("فقط ادمین/سوپرادمین مجاز است.")
    return role

class PartnerInventoryListViewSet(viewsets.ModelViewSet):
    queryset = PartnerInventoryList.objects.select_related("owner").all()
    serializer_class = PartnerInventoryListSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, "role", None)
        qs = self.queryset
        if role in ("admin", "superadmin"):
            owner_id = self.request.query_params.get("owner_id")
            if owner_id:
                qs = qs.filter(owner_id=owner_id)
            return qs
        return qs.filter(owner=user)

    def perform_create(self, serializer):
        user = self.request.user
        role = getattr(user, "role", None)
        owner = user
        owner_id = self.request.data.get("owner_id")
        if role in ("admin", "superadmin") and owner_id:
            from django.contrib.auth import get_user_model
            U = get_user_model()
            owner = U.objects.get(id=owner_id)
        serializer.save(owner=owner)

    @action(detail=False, methods=["get"], url_path="mine")
    def mine(self, request):
        lst, _ = PartnerInventoryList.objects.get_or_create(owner=request.user)
        return Response(self.get_serializer(lst).data)

    # ******** فقط برای ادمین/سوپرادمین ********
    @action(detail=False, methods=["get"], url_path="by-owner")
    def by_owner(self, request):
        _require_admin(request.user)
        owner_id = request.query_params.get("owner_id")
        if not owner_id:
            return Response({"detail": "owner_id الزامی است."}, status=400)
        lst = PartnerInventoryList.objects.filter(owner_id=owner_id).first()
        if not lst:
            raise NotFound("برای این کاربر لیستی وجود ندارد.")
        return Response(self.get_serializer(lst).data)

    @by_owner.mapping.post
    def by_owner_create(self, request):
        _require_admin(request.user)
        owner_id = request.data.get("owner_id")
        if not owner_id:
            return Response({"detail": "owner_id الزامی است."}, status=400)
        lst, created = PartnerInventoryList.objects.get_or_create(
            owner_id=owner_id, defaults={"title": "لیست همکار"}
        )
        return Response(
            self.get_serializer(lst).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="export-xlsx")
    def export_xlsx(self, request, pk=None):
        import io, openpyxl
        from openpyxl.utils import get_column_letter

        lst = self.get_object()
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "items"
        ws.append([
            "reference_id", "reference_sku", "reference_name",
            "regular_price", "discount_percent", "sale_price", "final_price",
            "is_available", "enabled", "valid_until", "note"
        ])
        for it in lst.items.select_related("reference").all():
            ws.append([
                it.reference_id,
                it.reference.sku,
                it.reference.name or "",
                int(it.regular_price or 0),
                float(it.discount_percent or 0),
                int(it.sale_price or 0) if it.sale_price is not None else None,
                int(it.price or 0),
                1 if it.is_available else 0,
                1 if it.enabled else 0,
                it.valid_until.isoformat() if it.valid_until else "",
                it.note or "",
            ])
        for col in range(1, 12):
            ws.column_dimensions[get_column_letter(col)].width = 18

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        resp = HttpResponse(
            buf.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
        resp["Content-Disposition"] = f"attachment; filename=partner_list_{lst.id}.xlsx"
        return resp

    @action(detail=True, methods=["post"], url_path="import-xlsx")
    def import_xlsx(self, request, pk=None):
        import openpyxl

        lst = self.get_object()
        f = request.FILES.get("file")
        if not f:
            return Response({"detail": "فایل ارسال نشده است."}, status=400)
        wb = openpyxl.load_workbook(f)
        ws = wb.active
        headers = [c.value for c in next(ws.iter_rows(min_row=1, max_row=1))[0:]]
        expected = [
            "reference_id", "reference_sku", "reference_name",
            "regular_price", "discount_percent", "sale_price", "final_price",
            "is_available", "enabled", "valid_until", "note"
        ]
        if headers[:len(expected)] != expected:
            return Response({"detail": "هدر فایل اکسل صحیح نیست."}, status=400)

        created, updated = 0, 0
        with transaction.atomic():
            for row in ws.iter_rows(min_row=2):
                ref_id = row[0].value
                if not ref_id:
                    continue
                try:
                    ref = ReferenceProduct.objects.get(id=ref_id)
                except ReferenceProduct.DoesNotExist:
                    continue

                regular = row[3].value
                discount = row[4].value
                sale = row[5].value
                is_av = bool(row[7].value) if row[7].value is not None else True
                enabled = bool(row[8].value) if row[8].value is not None else True
                valid_until = row[9].value
                note = row[10].value

                item, is_new = PartnerInventoryItem.objects.get_or_create(list=lst, reference=ref)
                item.regular_price = regular or 0
                item.discount_percent = discount or 0
                item.sale_price = sale if sale not in ("", None) else None
                item.is_available = is_av
                item.enabled = enabled
                item.valid_until = valid_until
                item.note = note
                item.save()
                created += 1 if is_new else 0
                updated += 0 if is_new else 1

        return Response({"created": created, "updated": updated})

class PartnerInventoryItemViewSet(viewsets.ModelViewSet):
    queryset = PartnerInventoryItem.objects.select_related("list", "reference", "list__owner").all()
    serializer_class = PartnerInventoryItemSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, "role", None)
        if role in ("admin", "superadmin"):
            return self.queryset
        return self.queryset.filter(list__owner=user)

    def perform_create(self, serializer):
        lst_id = self.request.data.get("list") or self.request.data.get("list_id")
        if not lst_id:
            lst, _ = PartnerInventoryList.objects.get_or_create(owner=self.request.user)
        else:
            lst = PartnerInventoryList.objects.get(id=lst_id)
        self.check_object_permissions(self.request, lst)
        serializer.save(list=lst)

    @action(detail=True, methods=["post"], url_path="apply-company-price")
    def apply_company_price_action(self, request, pk=None):
        item = self.get_object()
        discount = request.data.get("discount_percent")
        try:
            discount = Decimal(str(discount)) if discount is not None else None
        except Exception:
            discount = None
        updated = apply_company_price(item, discount)
        return Response(self.get_serializer(updated).data)

    @action(detail=False, methods=["post"], url_path="bulk-from-company-price")
    def bulk_from_company_price_action(self, request):
        list_id = request.data.get("list_id")
        discount = request.data.get("discount_percent")
        try:
            discount = Decimal(str(discount)) if discount is not None else None
        except Exception:
            discount = None
        qs = self.get_queryset()
        if list_id:
            qs = qs.filter(list_id=list_id)
        count = bulk_apply_company_price(qs, discount)
        return Response({"updated": count})

class ReferenceSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        page = int(request.query_params.get("page", 1))
        page_size = int(request.query_params.get("page_size", 20))
        page = 1 if page < 1 else page
        page_size = 1 if page_size < 1 else min(page_size, 200)

        qs = ReferenceProduct.objects.all().order_by("id")
        if q:
            qs = qs.filter(Q(sku__icontains=q) | Q(name__icontains=q))

        count = qs.count()
        start = (page - 1) * page_size
        rows = list(qs.values("id", "sku", "name")[start: start + page_size])
        return Response({"count": count, "results": rows})
