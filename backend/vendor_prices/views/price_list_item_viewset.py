# vendor_prices/views/price_list_item_viewset.py
from datetime import datetime, time

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from rest_framework import status, viewsets
from rest_framework.exceptions import PermissionDenied as DRFPermissionDenied, ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from vendor_prices.serializers import PriceListItemSerializer
from vendor_prices.services.price_list_item_service import PriceListItemService


def _parse_dt_local(raw):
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
  raise DRFValidationError("فرمت تاریخ نامعتبر است")


class PriceListItemViewSet(viewsets.ViewSet):
  permission_classes = [IsAuthenticated]

  def partial_update(self, request, pk=None):
    expires_raw = request.data.get("expires_at")
    try:
      expires_at = _parse_dt_local(expires_raw) if expires_raw not in (None, "", "null", "undefined") else None
    except DRFValidationError as e:
      return Response({"expires_at": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    try:
      item = PriceListItemService.update_item(
        pk,
        request.user,
        price=request.data.get("price"),
        discount_percent=request.data.get("discount_percent"),
        final_price=request.data.get("final_price"),
        is_active=request.data.get("is_active"),
        expires_at=expires_at,
      )
    except DjangoPermissionDenied:
      raise DRFPermissionDenied("اجازه ویرایش ندارید")

    return Response(PriceListItemSerializer(item).data)

  def destroy(self, request, pk=None):
    try:
      PriceListItemService.delete_item(pk, request.user)
    except DjangoPermissionDenied:
      raise DRFPermissionDenied("اجازه حذف ندارید")
    return Response(status=status.HTTP_204_NO_CONTENT)
