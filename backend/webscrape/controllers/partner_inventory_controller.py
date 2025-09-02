# -*- coding: utf-8 -*-
import logging
from decimal import Decimal
from django.db import transaction
from django.db.models import Q, F, Min, Max
from django.http import HttpResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied, NotFound, ValidationError

from webscrape.models import (
    PartnerInventoryList,
    PartnerInventoryItem,
    ReferenceProduct,
    MirrorBinding,  # for apply-mirror
    MirrorChangeLog,
)
from webscrape.serializers.partner_inventory_serializer import (
    PartnerInventoryListSerializer,
    PartnerInventoryItemSerializer,
)
from webscrape.permissions import IsOwnerOrAdmin
from webscrape.services.partner_inventory_service import apply_company_price

# Celery task + inline detect
from webscrape.tasks.mirror_tasks import detect_partner_update_task
from webscrape.services.mirror_service import detect_partner_update as _detect_inline
from webscrape.adapters.wp_adapter import wp_update_price_and_stock

logger = logging.getLogger(__name__)


# ---------- helpers ----------
def _require_admin(user):
    role = getattr(user, "role", None)
    if role not in ("admin", "superadmin"):
        raise PermissionDenied("فقط ادمین/سوپرادمین مجاز است.")
    return role


def _bool_yn(v: str | None):
    if v is None:
        return None
    v = str(v).strip().lower()
    if v in ("1", "true", "yes", "y", "on"):
        return True
    if v in ("0", "false", "no", "n", "off"):
        return False
    return None


def _kick_mirror_detect(item_id: int, gate_on_pending: bool = True):
    """
    امن: هم صفِ سلری و هم اجرای سنکرون بعد از commit.
    اگر ورکر نباشد، باز هم پندینگ ساخته می‌شود.
    """
    try:
        detect_partner_update_task.delay(item_id, gate_on_pending=gate_on_pending)
    except Exception:
        logger.exception("Celery enqueue failed for PartnerInventoryItem id=%s", item_id)

    # اجرای سنکرون پس از نهایی‌شدن تراکنشِ DB
    transaction.on_commit(
        lambda: _detect_inline(partner_item_id=item_id, gate_on_pending=gate_on_pending)
    )


# ---------- PartnerInventoryList ----------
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

    @action(detail=False, methods=["get", "post"], url_path="by-owner")
    def by_owner(self, request):
        _require_admin(request.user)
        if request.method.lower() == "get":
            owner_id = request.query_params.get("owner_id")
            if not owner_id:
                return Response({"detail": "owner_id الزامی است."}, status=400)
            lst = PartnerInventoryList.objects.filter(owner_id=owner_id).first()
            if not lst:
                raise NotFound("برای این کاربر لیستی وجود ندارد.")
            return Response(self.get_serializer(lst).data)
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
        ws.append(
            [
                "reference_id",
                "reference_sku",
                "reference_name",
                "regular_price",
                "discount_percent",
                "sale_price",
                "final_price",
                "is_available",
                "enabled",
                "valid_until",
                "note",
            ]
        )
        for it in lst.items.select_related("reference").all():
            ws.append(
                [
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
                ]
            )
        for col in range(1, 12):
            ws.column_dimensions[get_column_letter(col)].width = 18

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        resp = HttpResponse(
            buf.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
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
            "reference_id",
            "reference_sku",
            "reference_name",
            "regular_price",
            "discount_percent",
            "sale_price",
            "final_price",
            "is_available",
            "enabled",
            "valid_until",
            "note",
        ]
        if headers[: len(expected)] != expected:
            return Response({"detail": "هدر فایل اکسل صحیح نیست."}, status=400)

        detect_ids = []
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

                item, is_new = PartnerInventoryItem.objects.get_or_create(
                    list=lst, reference=ref
                )
                item.regular_price = regular or 0
                item.discount_percent = discount or 0
                item.sale_price = sale if sale not in ("", None) else None
                item.is_available = is_av
                item.enabled = enabled
                item.valid_until = valid_until
                item.note = note
                item.save()

                detect_ids.append(item.id)
                created += 1 if is_new else 0
                updated += 0 if is_new else 1

        for iid in detect_ids:
            _kick_mirror_detect(iid, gate_on_pending=True)

        return Response({"created": created, "updated": updated})


# ---------- PartnerInventoryItem ----------
class PartnerInventoryItemViewSet(viewsets.ModelViewSet):
    queryset = PartnerInventoryItem.objects.select_related(
        "list", "reference", "list__owner"
    ).all()
    serializer_class = PartnerInventoryItemSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, "role", None)
        if role in ("admin", "superadmin"):
            qs = self.queryset
        else:
            qs = self.queryset.filter(list__owner=user)

        qp = self.request.query_params

        search = (qp.get("search") or qp.get("sm") or "").strip()
        if search:
            qs = qs.filter(
                Q(reference__name__icontains=search)
                | Q(reference__sku__icontains=search)
            )

        list_id = qp.get("list_id")
        if list_id:
            qs = qs.filter(list_id=list_id)

        available_yn = _bool_yn(qp.get("available") or qp.get("am"))
        if available_yn is not None:
            qs = qs.filter(is_available=available_yn)

        has_company_yn = _bool_yn(qp.get("has_company") or qp.get("hc") or qp.get("hp"))
        if has_company_yn is not None:
            qs = qs.annotate(_cmp=F("regular_price"))
            qs = qs.filter(_cmp__gt=0) if has_company_yn else qs.filter(_cmp__lte=0)

        enabled_yn = _bool_yn(qp.get("enabled") or qp.get("en"))
        if enabled_yn is not None:
            qs = qs.filter(enabled=enabled_yn)

        active_yn = _bool_yn(qp.get("active") or qp.get("ac"))
        if active_yn is not None:
            qs = qs.filter(is_active=active_yn)

        pmin = qp.get("price_min") or qp.get("pmin")
        pmax = qp.get("price_max") or qp.get("pmax")
        if pmin:
            try:
                qs = qs.filter(price__gte=int(pmin))
            except Exception:
                pass
        if pmax:
            try:
                qs = qs.filter(price__lte=int(pmax))
            except Exception:
                pass

        dmin = qp.get("discount_min") or qp.get("dmin")
        dmax = qp.get("discount_max") or qp.get("dmax")
        if dmin:
            try:
                qs = qs.filter(discount_percent__gte=int(dmin))
            except Exception:
                pass
        if dmax:
            try:
                qs = qs.filter(discount_percent__lte=int(dmax))
            except Exception:
                pass

        ordering = (qp.get("ordering") or "").strip()
        if not ordering:
            ord_key = (qp.get("ord") or "").strip()
            dir_key = (qp.get("dir") or "").strip().lower()
            if ord_key:
                ordering = f"-{ord_key}" if dir_key == "desc" else ord_key

        if ordering:
            mapping = {
                "reference_name": "reference__name",
                "reference__name": "reference__name",
                "regular_price": "regular_price",
                "discount_percent": "discount_percent",
                "sale_price": "sale_price",
                "price": "price",
                "is_available": "is_available",
                "enabled": "enabled",
                "valid_until": "valid_until",
                "created_at": "created_at",
                "updated_at": "updated_at",
            }
            fields = []
            for part in ordering.split(","):
                part = part.strip()
                if not part:
                    continue
                desc = part.startswith("-")
                key = part[1:] if desc else part
                fld = mapping.get(key, None)
                if not fld:
                    logger.warning(f"Invalid ordering key: {key}")
                    continue
                fields.append(("-" if desc else "") + fld)
            qs = qs.order_by(*fields) if fields else qs.order_by("reference__name")
        else:
            qs = qs.order_by("reference__name")

        return qs

    def perform_update(self, serializer):
        instance = serializer.save()
        _kick_mirror_detect(instance.id, gate_on_pending=True)

    def perform_create(self, serializer):
        instance = serializer.save()
        _kick_mirror_detect(instance.id, gate_on_pending=True)

    def create(self, request, *args, **kwargs):
        user = request.user
        role = getattr(user, "role", None)

        ref_id = request.data.get("reference_id")
        if not ref_id:
            raise ValidationError({"reference_id": "اجباری است."})
        try:
            reference = ReferenceProduct.objects.get(id=ref_id)
        except ReferenceProduct.DoesNotExist:
            raise ValidationError({"reference_id": "مرجع یافت نشد."})

        if role in ("admin", "superadmin"):
            list_id = request.data.get("list_id")
            if not list_id:
                raise ValidationError({"list_id": "برای ادمین الزامی است."})
            try:
                lst = PartnerInventoryList.objects.get(id=list_id)
            except PartnerInventoryList.DoesNotExist:
                raise ValidationError({"list_id": "لیست یافت نشد."})
        else:
            lst, _ = PartnerInventoryList.objects.get_or_create(owner=user)

        item, created = PartnerInventoryItem.objects.get_or_create(
            list=lst, reference=reference
        )

        for fld in (
            "is_available",
            "enabled",
            "regular_price",
            "discount_percent",
            "sale_price",
            "valid_until",
            "note",
        ):
            if fld in request.data:
                setattr(item, fld, request.data.get(fld))
        item.save()

        _kick_mirror_detect(item.id, gate_on_pending=True)

        ser = self.get_serializer(item)
        return Response(
            ser.data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )

    @action(detail=True, methods=["post"], url_path="apply-company-price")
    def apply_company_price_action(self, request, pk=None):
        item = self.get_object()
        discount = request.data.get("discount_percent")
        try:
            discount = Decimal(str(discount)) if discount is not None else None
        except Exception:
            discount = None
        updated = apply_company_price(item, discount)

        _kick_mirror_detect(updated.id, gate_on_pending=True)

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
        cnt, ids = 0, []
        for item in qs:
            updated = apply_company_price(item, discount)
            cnt += 1
            ids.append(updated.id)
        for iid in ids:
            _kick_mirror_detect(iid, gate_on_pending=True)
        return Response({"updated": cnt})

    @action(detail=False, methods=["post"], url_path="bulk-action")
    def bulk_action(self, request):
        action_name = request.data.get("action")
        list_id = request.data.get("list_id")
        ids = request.data.get("ids") or []

        qs = self.get_queryset()
        if list_id:
            qs = qs.filter(list_id=list_id)
        if ids:
            qs = qs.filter(id__in=ids)

        if action_name == "delete":
            deleted, _ = qs.delete()
            return Response({"deleted": deleted})

        if action_name in ("set_available_true", "set_available_false"):
            val = action_name == "set_available_true"
            updated = qs.update(is_available=val)
            for iid in qs.values_list("id", flat=True):
                _kick_mirror_detect(iid, gate_on_pending=True)
            return Response({"updated": updated})

        if action_name in ("set_enabled_true", "set_enabled_false"):
            val = action_name == "set_enabled_true"
            updated = qs.update(enabled=val)
            for iid in qs.values_list("id", flat=True):
                _kick_mirror_detect(iid, gate_on_pending=True)
            return Response({"updated": updated})

        if action_name == "apply_company":
            extra = request.data.get("extra") or {}
            dp = extra.get("discount_percent")
            try:
                dp = Decimal(str(dp)) if dp is not None else None
            except Exception:
                dp = None
            cnt, ids2 = 0, []
            for item in qs:
                updated = apply_company_price(item, dp)
                cnt += 1
                ids2.append(updated.id)
            for iid in ids2:
                _kick_mirror_detect(iid, gate_on_pending=True)
            return Response({"updated": cnt})

        raise ValidationError({"detail": "action نامعتبر است."})

    @action(detail=True, methods=["post"], url_path="apply-mirror")
    def apply_mirror(self, request, pk=None):
        """
        قیمت همکار روی آیتم کاربر می‌نشیند + محصول موقتاً outofstock می‌شود تا ادمین تایید کند.
        """
        item: PartnerInventoryItem = self.get_object()

        role = getattr(request.user, "role", None)
        is_admin = role in ("admin", "superadmin")
        if not (is_admin or item.list.owner_id == request.user.id):
            raise PermissionDenied("دسترسی ندارید.")

        try:
            binding: MirrorBinding = MirrorBinding.objects.select_related("source_list").get(reference=item.reference)
        except MirrorBinding.DoesNotExist:
            return Response({"detail": "برای این رفرنس بایندی ثبت نشده است."}, status=status.HTTP_400_BAD_REQUEST)

        if not binding.enabled or binding.paused:
            return Response({"detail": "بایند غیرفعال/متوقف است."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            src: PartnerInventoryItem = PartnerInventoryItem.objects.select_related("list", "reference").get(
                list=binding.source_list, reference=item.reference
            )
        except PartnerInventoryItem.DoesNotExist:
            return Response({"detail": "آیتم متناظر در لیست همکار یافت نشد."}, status=status.HTTP_404_NOT_FOUND)

        item.regular_price    = src.regular_price
        item.sale_price       = src.sale_price
        item.discount_percent = src.discount_percent
        item.is_available     = False  # ناموجود تا تایید
        item.save(update_fields=["regular_price", "sale_price", "discount_percent", "is_available", "updated_at"])

        _kick_mirror_detect(item.id, gate_on_pending=True)

        data = PartnerInventoryItemSerializer(item).data
        data["_note"] = "قیمت‌ها از میرور اعمال شد. محصول موقتاً ناموجود شد تا ادمین تایید کند."
        return Response(data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="apply-mirror-admin")
    def apply_mirror_admin(self, request, pk=None):
        """
        ادمین مستقیم قیمت را تعیین می‌کند (بدون پندینگ). هم DB و هم ووکامرس به‌صورت اتمیک آپدیت می‌شوند.
        اگر ووکامرس Fail شود، تراکنش رول‌بک و هیچ تغییری ثبت نمی‌شود.
        """
        _require_admin(request.user)
        item: PartnerInventoryItem = self.get_object()

        new_regular = request.data.get("regular_price", item.regular_price)
        new_sale = request.data.get("sale_price", item.sale_price)
        new_discount = request.data.get("discount_percent", item.discount_percent)

        with transaction.atomic():
            # تغییر DB ما
            item.regular_price = Decimal(str(new_regular)) if new_regular not in (None, "") else Decimal("0")
            item.sale_price = Decimal(str(new_sale)) if new_sale not in (None, "") else None
            item.discount_percent = Decimal(str(new_discount or 0))
            item.is_available = True
            item.save(update_fields=["regular_price", "sale_price", "discount_percent", "is_available", "updated_at"])

            # sync وردپرس
            try:
                wp_update_price_and_stock(
                    item.reference_id,
                    price=str(item.sale_price or ""),
                    regular=str(item.regular_price or ""),
                    stock=None,
                    in_stock=True,
                )
            except Exception as e:
                logger.exception("WP update failed → rollback")
                raise ValidationError({"detail": f"خطا در وردپرس: {e}"})

            # لاگ
            MirrorChangeLog.objects.create(
                reference=item.reference,
                source_list=item.list,
                action="force_apply",
                actor=request.user,
                after_regular=item.regular_price,
                after_sale=item.sale_price,
                after_discount=item.discount_percent,
                after_price=item.price,
                after_available=item.is_available,
            )

        # نیازی به detect نیست، چون قیمت نهایی همین الان نشسته
        return Response(self.get_serializer(item).data, status=200)


# ---------- Reference search ----------
class ReferenceSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qp = request.query_params
        q = (qp.get("q") or "").strip()

        page = qp.get("page")
        page_size = qp.get("page_size")
        limit = qp.get("limit")
        offset = qp.get("offset")

        qs = ReferenceProduct.objects.all()
        if q:
            qs = qs.filter(Q(sku__icontains=q) | Q(name__icontains=q))

        ordering = (qp.get("ordering") or "").strip()
        if not ordering:
            ord_key = (qp.get("ord") or "").strip()
            dir_key = (qp.get("dir") or "").strip().lower()
            if ord_key:
                ordering = f"-{ord_key}" if dir_key == "desc" else ord_key

        if ordering:
            mapping = {"name": "name", "sku": "sku", "id": "id"}
            fields = []
            for part in ordering.split(","):
                part = part.strip()
                if not part:
                    continue
                desc = part.startswith("-")
                key = part[1:] if desc else part
                fld = mapping.get(key)
                if not fld:
                    continue
                fields.append(("-" if desc else "") + fld)
            qs = qs.order_by(*fields) if fields else qs.order_by("id")
        else:
            qs = qs.order_by("id")

        count = qs.count()

        if limit is not None or offset is not None:
            try:
                lim = max(1, int(limit or 20))
            except Exception:
                lim = 20
            try:
                off = max(0, int(offset or 0))
            except Exception:
                off = 0
            rows = list(qs.values("id", "sku", "name")[off : off + lim])
        else:
            try:
                p = max(1, int(page or 1))
            except Exception:
                p = 1
            try:
                ps = max(1, min(int(page_size or 20), 200))
            except Exception:
                ps = 20
            start = (p - 1) * ps
            rows = list(qs.values("id", "sku", "name")[start : start + ps])

        return Response(
            {"count": count, "results": rows, "next": None, "previous": None}
        )


class ReferenceSearchIdsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        qs = ReferenceProduct.objects.all().order_by("id")
        if q:
            qs = qs.filter(Q(sku__icontains=q) | Q(name__icontains=q))
        ids = list(qs.values_list("id", flat=True))
        return Response({"count": len(ids), "ids": ids})
