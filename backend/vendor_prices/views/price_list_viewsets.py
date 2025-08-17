# vendor_prices/views/price_list_viewsets.py
from decimal import Decimal, InvalidOperation
from datetime import datetime, time

from django.conf import settings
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
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, FormParser, MultiPartParser

from vendor_prices.models import PriceList, PriceListItem
from vendor_prices.serializers.pricelist_serializers import PriceListSerializer
from vendor_prices.services.price_list_service import PriceListService
from webscrape.permissions import IsVendorOrAdmin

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
    """پارسر تاریخ/زمان ورودی (int timestamp, ISO, YYYY-MM-DD)؛ نایو → aware با TZ پروژه"""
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
    """
    - ادمین/سوپرادمین: نیاز به vendor_id معتبر (کاربر با role='vendor')
    - وندور: خودش
    """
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


def _get_pricelist_cached(vendor_id: int):
    key = PL_CACHE_KEY.format(vendor_id=vendor_id)
    cached = cache.get(key)
    if cached is not None:
        return cached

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
    data = PriceListSerializer(pl).data
    cache.set(key, data, PL_CACHE_TTL)
    return data


def _invalidate_cache(vendor_id: int):
    cache.delete(PL_CACHE_KEY.format(vendor_id=vendor_id))


class PriceListVendorViewSet(viewsets.ViewSet):
    """
    GET  /api/pricelistsvendor/?vendor_id=...   → دریافت لیست قیمت وندور
    POST /api/pricelistsvendor/                 → upsert بدون حذف
    POST /api/pricelistsvendor/sync/            → سینک کامل با حذف آیتم‌های غایب
    """
    permission_classes = [IsAuthenticated, IsVendorOrAdmin]
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def list(self, request):
        vendor = _resolve_target_vendor(request)
        data = _get_pricelist_cached(vendor.id)
        return Response(data if data is not None else [], status=status.HTTP_200_OK)

    @transaction.atomic
    def create(self, request):
        """upsert «بدون حذف» آیتم‌های ارسال‌شده"""
        vendor = _resolve_target_vendor(request)

        if settings.DEBUG:
            try:
                print("PL upsert payload keys ->", list(request.data.keys()))
            except Exception:
                pass

        lock_key = PL_LOCK_KEY.format(vendor_id=vendor.id)
        if not cache.add(lock_key, "1", timeout=10):
            raise ValidationError({"detail": "در حال پردازش هستیم. دوباره تلاش کن."})

        try:
            items = request.data.get("items") or []
            if not isinstance(items, list) or not items:
                raise ValidationError({"items": "حداقل یک آیتم لازم است"})

            normalized = []
            for it in items:
                it = dict(it or {})
                if "expires_at" in it and it["expires_at"] not in (None, "", "null", "undefined"):
                    it["expires_at"] = _parse_dt(it["expires_at"])
                normalized.append(it)

            pl = PriceListService.upsert_pricelist(
                user=request.user, items=normalized, target_vendor=vendor
            )
            _invalidate_cache(vendor.id)
            return Response(PriceListSerializer(pl).data, status=status.HTTP_201_CREATED)
        finally:
            cache.delete(lock_key)

    @action(detail=False, methods=["post"], url_path="sync")
    @transaction.atomic
    def sync(self, request):
        """
        سینک کامل (با حذف آیتم‌هایی که در payload نیستند)
        ورودی:
        {
          "items": [
            {
              "reference_product_id": 123,
              "price": 100000,
              "discount_percent": 5,
              "final_price": 95000,   # یا null
              "is_active": true,
              "expires_at": "2025-08-31T10:30:00Z"  # اختیاری
            }
          ],
          "vendor_id": 5  # فقط برای ادمین
        }
        """
        vendor = _resolve_target_vendor(request)

        if settings.DEBUG:
            try:
                print("PL sync payload keys ->", list(request.data.keys()))
            except Exception:
                pass

        items = request.data.get("items") or []
        if not isinstance(items, list):
            raise ValidationError({"items": "لیست نامعتبر است"})

        normalized = []
        for it in items:
            it = dict(it or {})
            if "expires_at" in it and it["expires_at"] not in (None, "", "null", "undefined"):
                it["expires_at"] = _parse_dt(it["expires_at"])
            normalized.append(it)

        lock_key = PL_LOCK_KEY.format(vendor_id=vendor.id)
        if not cache.add(lock_key, "1", timeout=10):
            raise ValidationError({"detail": "در حال پردازش هستیم. دوباره تلاش کن."})

        try:
            pl = PriceListService.sync_pricelist(
                user=request.user, items=normalized, target_vendor=vendor
            )
            _invalidate_cache(vendor.id)
            return Response(PriceListSerializer(pl).data, status=status.HTTP_200_OK)
        finally:
            cache.delete(lock_key)
