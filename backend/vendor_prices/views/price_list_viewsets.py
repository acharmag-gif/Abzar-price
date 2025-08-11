# vendor_prices/views/price_list_viewsets.py
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, PermissionDenied

from vendor_prices.models import PriceList, PriceListItem
from webscrape.models import ReferenceProduct
from webscrape.permissions import IsVendorOrAdmin

from vendor_prices.serializers.vendor_selected_product_serializers import (
    PriceListSerializer,
)

User = get_user_model()


def _to_decimal(x):
    try:
        return Decimal(str(x))
    except (InvalidOperation, TypeError, ValueError):
        return None


def _parse_expires_at(raw):
    """
    ورودی‌های قابل قبول:
      - None/""/"null"/"undefined"  => الان + 1 روز
      - epoch ثانیه‌ای (int/float)
      - ISO-8601 مثل 2025-08-12T12:30:00Z یا 2025-08-12T12:30:00+03:30
      - فقط تاریخ مثل 2025-08-12  => تبدیل به 23:59:59 همان روز (TZ آگاه)
    """
    if raw in (None, "", "null", "undefined"):
        return timezone.now() + timedelta(days=1)

    tz = timezone.get_current_timezone()

    if isinstance(raw, (int, float)):
        dt = datetime.fromtimestamp(raw)
        return timezone.make_aware(dt, tz)

    if isinstance(raw, str):
        # تلاش برای ISO-8601
        dt = parse_datetime(raw)
        if dt:
            if timezone.is_naive(dt):
                dt = timezone.make_aware(dt, tz)
            return dt
        # تلاش برای YYYY-MM-DD
        try:
            d = datetime.strptime(raw, "%Y-%m-%d").date()
            dt = datetime.combine(d, time(23, 59, 59))
            return timezone.make_aware(dt, tz)
        except ValueError:
            pass

    raise ValidationError({"expires_at": "فرمت تاریخ/زمان نامعتبر است"})


class PriceListVendorViewSet(viewsets.ViewSet):
    """
    POST /api/pricelistsvendor/
      body:
        - title (str, required)
        - expires_at (iso/epoch/yyyy-mm-dd, optional)
        - vendor_id (required برای ادمین/سوپراَدْمین)
        - items: [ { reference_product_id, price, discount_percent? } ]
    """
    permission_classes = [IsAuthenticated, IsVendorOrAdmin]

    # تشخیص vendor هدف
    def _resolve_target_vendor(self, request):
        u = request.user
        role = getattr(u, "role", None)

        if role in ("admin", "superadmin"):
            raw = request.data.get("vendor_id") or request.query_params.get("vendor_id")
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

    @transaction.atomic
    def _create_pl_with_items(self, request, vendor):
        title = (request.data.get("title") or "").strip()
        if not title:
            raise ValidationError({"title": "عنوان الزامی است"})

        expires_at = _parse_expires_at(request.data.get("expires_at"))

        items = request.data.get("items") or []
        if not isinstance(items, list) or not items:
            raise ValidationError({"items": "حداقل یک آیتم لازم است"})

        pl = PriceList.objects.create(
            vendor=vendor,
            title=title,
            expires_at=expires_at,
        )

        for idx, it in enumerate(items):
            rp_id = it.get("reference_product_id")
            if not rp_id:
                raise ValidationError({f"items[{idx}].reference_product_id": "الزامی"})
            try:
                rp = ReferenceProduct.objects.get(id=int(rp_id))
            except (ReferenceProduct.DoesNotExist, ValueError, TypeError):
                raise ValidationError({f"items[{idx}].reference_product_id": "نامعتبر"})

            price = _to_decimal(it.get("price"))
            if price is None or price <= 0:
                raise ValidationError({f"items[{idx}].price": "قیمت نامعتبر است"})

            disc = _to_decimal(it.get("discount_percent") or 0)
            if disc is None or disc < 0 or disc > 100:
                raise ValidationError({f"items[{idx}].discount_percent": "بین 0 تا 100"})

            final_price = (price * (Decimal("1") - disc / Decimal("100"))).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

            PriceListItem.objects.create(
                price_list=pl,
                reference_product=rp,
                price=price,
                discount_percent=disc,
                final_price=final_price,
            )

        return pl

    def create(self, request):
        vendor = self._resolve_target_vendor(request)
        pl = self._create_pl_with_items(request, vendor)
        ser = PriceListSerializer(pl)
        return Response(ser.data, status=status.HTTP_201_CREATED)
