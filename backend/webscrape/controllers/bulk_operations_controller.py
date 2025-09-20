# -*- coding: utf-8 -*-
from __future__ import annotations
from typing import Any, Dict
from django.db.models import Q
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from celery.result import AsyncResult

from webscrape.models import Product, Site
from webscrape.tasks.bulk_tasks import bulk_update_products
from webscrape.services.product_service import filter_products

VALID_OPERATIONS = [
    "zero_company_price",
    "zero_discount",
    "read_from_company",
    "make_instock",
    "make_outofstock",
    "sync_woo",
    "increase_percent",
    "decrease_percent",
    "copy_company_price",
]


def _as_int_list(v) -> list[int]:
    if not v:
        return []
    try:
        return [int(x) for x in v]
    except Exception:
        return []


def _get_site_for_bulk(request) -> Site | None:
    site_id = request.data.get("site_id") or request.query_params.get("site_id")
    if site_id:
        try:
            return Site.objects.get(id=int(site_id))
        except Exception:
            return None
    try:
        return Site.objects.get(is_reference=True)
    except Site.DoesNotExist:
        return None


class BulkProductActionsAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        operation = (request.data.get("operation") or "").strip()
        extra_data: Dict[str, Any] = request.data.get("extra_data") or {}
        dry_run = bool(request.data.get("dry_run", False))
        select_all = bool(request.data.get("select_all", False))

        if operation not in VALID_OPERATIONS:
            return Response(
                {"ok": False, "error": f"عملیات نامعتبر. مجاز: {VALID_OPERATIONS}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        site = _get_site_for_bulk(request)
        if not site:
            return Response(
                {"ok": False, "error": "سایت معتبر یافت نشد"},
                status=status.HTTP_404_NOT_FOUND,
            )

        # استخراج ID ها
        if select_all:
            filters = request.data.get("filters") or {}
            filters["site_id"] = str(site.id)
            qs = filter_products(filters)
            allowed_ids = list(qs.values_list("id", flat=True))
            blocked = []
        else:
            product_ids = _as_int_list(request.data.get("product_ids"))
            if not product_ids:
                return Response(
                    {"ok": False, "error": "product_ids یا select_all الزامی است"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qs = Product.objects.filter(site=site, id__in=product_ids)
            allowed_ids = list(qs.values_list("id", flat=True))
            blocked = sorted(set(product_ids) - set(allowed_ids))

        if not allowed_ids:
            return Response(
                {"ok": False, "error": "هیچ موردی مطابق معیارها یافت نشد"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Dry Run فقط آمار بده
        if dry_run:
            return Response(
                {
                    "ok": True,
                    "dry_run": True,
                    "operation": operation,
                    "site_id": site.id,
                    "will_process": allowed_ids[:1000],
                    "total": len(allowed_ids),
                    "blocked": blocked,
                }
            )

        # اجرای واقعی (Celery)
        try:
            task = bulk_update_products.delay(
                allowed_ids,
                operation,
                {**extra_data, "site_id": site.id, "actor_user_id": request.user.id},
            )
            return Response(
                {
                    "ok": True,
                    "message": "عملیات دسته‌ای صف شد",
                    "task_id": task.id,
                    "accepted_count": len(allowed_ids),
                    "blocked": blocked,
                    "site_id": site.id,
                },
                status=status.HTTP_202_ACCEPTED,
            )
        except Exception as e:
            return Response(
                {"ok": False, "error": f"خطا در صف‌کردن عملیات: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class TaskStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, task_id: str):
        tr = AsyncResult(task_id)
        state = tr.state

        if state == "PENDING":
            return Response({"ok": True, "status": "pending"})

        if state == "SUCCESS":
            try:
                result = tr.get()
            except Exception as e:
                result = {"error": str(e)}
            return Response({"ok": True, "status": "success", "result": result})

        if state == "FAILURE":
            return Response({"ok": False, "status": "failure", "error": str(tr.info)})

        return Response({"ok": True, "status": state})
