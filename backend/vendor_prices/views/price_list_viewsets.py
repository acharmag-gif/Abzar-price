# vendor_prices/views/price_list_viewsets.py
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Prefetch
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.core.cache import cache

from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, PermissionDenied

from vendor_prices.models import PriceList, PriceListItem, VendorSelectedProduct
from webscrape.models import ReferenceProduct
from webscrape.permissions import IsVendorOrAdmin

from vendor_prices.serializers.vendor_selected_product_serializers import PriceListSerializer

User = get_user_model()

PL_CACHE_KEY = "pl:latest:{vendor_id}"
PL_LOCK_KEY  = "lock:pl:upsert:{vendor_id}"
PL_CACHE_TTL = 60  # ثانیه

def _to_decimal(x):
    try:
        return Decimal(str(x))
    except (InvalidOperation, TypeError, ValueError):
        return None

def _parse_dt(raw):
    if raw in (None, "", "null", "undefined"):
        return None
    tz = timezone.get_current_timezone()
    if isinstance(raw, (int, float)):
        dt = datetime.fromtimestamp(raw)
        return timezone.make_aware(dt, tz)
    if isinstance(raw, str):
        dt = parse_datetime(raw)
        if dt:
            if timezone.is_naive(dt):
                dt = timezone.make_aware(dt, tz)
            return dt
        try:
            d = datetime.strptime(raw, "%Y-%m-%d").date()
            dt = datetime.combine(d, time(23, 59, 59))
            return timezone.make_aware(dt, tz)
        except ValueError:
            pass
    raise ValidationError("فرمت تاریخ/زمان نامعتبر است")

def _resolve_target_vendor(request):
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

def _get_pricelist_cached(vendor_id):
    key = PL_CACHE_KEY.format(vendor_id=vendor_id)
    data = cache.get(key)
    if data is not None:
        return data

    pl = (
        PriceList.objects.filter(vendor_id=vendor_id)
        .only("id", "vendor_id", "created_at", "updated_at")
        .prefetch_related(
            Prefetch(
                "items",
                queryset=PriceListItem.objects.select_related("reference_product")
                .only(
                    "id",
                    "price_list_id",
                    "price",
                    "discount_percent",
                    "final_price",
                    "is_active",
                    "expires_at",
                    "reference_product_id",
                    "created_at",
                    "updated_at",
                    "reference_product__id",
                    "reference_product__name",
                    "reference_product__sku",
                ),
            )
        )
        .first()
    )
    if not pl:
        cache.set(key, None, PL_CACHE_TTL)
        return None
    ser = PriceListSerializer(pl)
    cache.set(key, ser.data, PL_CACHE_TTL)
    return ser.data

def _invalidate_cache(vendor_id):
    cache.delete(PL_CACHE_KEY.format(vendor_id=vendor_id))

class PriceListVendorViewSet(viewsets.ViewSet):
    """
    GET  /api/pricelistsvendor/?vendor_id=...  -> لیست ثابت وندور
    POST /api/pricelistsvendor/                -> upsert آیتم‌ها روی همان لیست
    """
    permission_classes = [IsAuthenticated, IsVendorOrAdmin]

    def list(self, request):
        vendor = _resolve_target_vendor(request)
        data = _get_pricelist_cached(vendor.id)
        return Response(data if data is not None else [], status=status.HTTP_200_OK)

    @transaction.atomic
    def create(self, request):
        vendor = _resolve_target_vendor(request)

        lock_key = PL_LOCK_KEY.format(vendor_id=vendor.id)
        got = cache.add(lock_key, "1", timeout=10)
        if not got:
            raise ValidationError({"detail": "در حال پردازش هستیم. دوباره تلاش کن."})

        try:
            items = request.data.get("items") or []
            if not isinstance(items, list) or not items:
                raise ValidationError({"items": "حداقل یک آیتم لازم است"})

            allowed = set(
                VendorSelectedProduct.objects.filter(vendor=vendor)
                .values_list("reference_product_id", flat=True)
            )

            pl, _ = PriceList.objects.get_or_create(vendor=vendor)

            # upsert آیتم‌ها
            to_update = []
            to_create = []
            for idx, it in enumerate(items):
                rp_id = it.get("reference_product_id")
                if not rp_id:
                    raise ValidationError({f"items[{idx}].reference_product_id": "الزامی"})
                try:
                    rp_id = int(rp_id)
                except (TypeError, ValueError):
                    raise ValidationError({f"items[{idx}].reference_product_id": "نامعتبر"})

                if rp_id not in allowed:
                    continue

                price = _to_decimal(it.get("price"))
                if price is None or price < 0:
                    raise ValidationError({f"items[{idx}].price": "قیمت نامعتبر است"})

                disc = _to_decimal(it.get("discount_percent") or 0)
                if disc is None or disc < 0 or disc > 100:
                    raise ValidationError({f"items[{idx}].discount_percent": "بین 0 تا 100"})

                fp = it.get("final_price")
                fp = _to_decimal(fp) if fp is not None else None

                is_active = bool(it.get("is_active", True))
                expires_at = it.get("expires_at")
                if expires_at not in (None, "", "null", "undefined"):
                    expires_at = _parse_dt(expires_at)

                obj, created = PriceListItem.objects.get_or_create(
                    price_list=pl,
                    reference_product=ReferenceProduct(id=rp_id),
                    defaults={
                        "price": price,
                        "discount_percent": disc,
                        "final_price": fp,
                        "is_active": is_active,
                        "expires_at": expires_at,
                    },
                )
                if created:
                    to_create.append(obj)
                else:
                    obj.price = price
                    obj.discount_percent = disc
                    obj.final_price = fp
                    obj.is_active = is_active
                    obj.expires_at = expires_at
                    to_update.append(obj)

            if to_create:
                PriceListItem.objects.bulk_create(to_create, ignore_conflicts=True)
            for obj in to_update:
                obj.save()

            _invalidate_cache(vendor.id)
            ser = PriceListSerializer(pl)
            return Response(ser.data, status=status.HTTP_201_CREATED)
        finally:
            cache.delete(lock_key)
