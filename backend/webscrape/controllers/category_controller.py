# -*- coding: utf-8 -*-
from __future__ import annotations

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework import status

from webscrape.models import Category, Site

@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def get_categories(request):
    """
    لیست دسته‌بندی‌ها (فقط برای سایت مرجع)
    پارامترها:
      - q: جستجو در نام (اختیاری)
      - limit: سقف نتایج (پیش‌فرض 100، حداکثر 500)
    خروجی: [{id, name}]
    """
    try:
        ref_site = Site.objects.get(is_reference=True)
    except Site.DoesNotExist:
        return Response({"detail": "سایت مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)

    qs = Category.objects.filter(site=ref_site).order_by("name")

    q = (request.GET.get("q") or "").strip()
    if q:
        qs = qs.filter(name__icontains=q)

    try:
        limit = int((request.GET.get("limit") or "100").strip())
        limit = max(1, min(limit, 500))
    except Exception:
        limit = 100

    items = qs[:limit]
    data = [{"id": c.id, "name": c.name} for c in items]
    return Response(data)
