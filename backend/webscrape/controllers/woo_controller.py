# webscrape/views/woo_sync.py
# -*- coding: utf-8 -*-
from __future__ import annotations
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from celery.result import AsyncResult
from webscrape.tasks.woo_sync import sync_woocommerce_products


class WooSyncStartAPIView(APIView):
    """
    استارت همگام‌سازی پس‌زمینه‌ای
    """
    def post(self, request):
        site_id = request.data.get("site_id")
        if not site_id:
            return Response(
                {"error": "site_id الزامی است"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        task = sync_woocommerce_products.delay(site_id)
        return Response({"task_id": task.id}, status=status.HTTP_202_ACCEPTED)


class WooSyncStatusAPIView(APIView):
    """
    گرفتن وضعیت یک task
    """
    def get(self, request, task_id: str):
        result = AsyncResult(task_id)
        response = {"task_id": task_id, "state": result.state}

        if result.state == "PENDING":
            response["progress"] = 0
        elif result.state == "PROGRESS":
            response.update(result.info or {})
        elif result.state == "SUCCESS":
            response.update(result.result or {})
        elif result.state == "FAILURE":
            response["error"] = str(result.result)

        return Response(response)
