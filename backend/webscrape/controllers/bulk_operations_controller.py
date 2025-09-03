# -*- coding: utf-8 -*-
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from celery.result import AsyncResult

# این را اضافه کنید:
from webscrape.tasks.bulk_tasks import bulk_update_products

class BulkUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        product_ids = request.data.get("product_ids")
        operation = request.data.get("operation")
        extra_data = request.data.get("extra_data")

        if not product_ids or not operation:
            return Response(
                {"error": "فیلدهای product_ids و operation الزامی هستند"},
                status=status.HTTP_400_BAD_REQUEST
            )

        valid_operations = [
            "zero_company_price", "zero_discount", "read_from_company",
            "make_instock", "make_outofstock", "sync_woo",
            "increase_percent", "decrease_percent"
        ]
        if operation not in valid_operations:
            return Response(
                {"error": f"عملیات نامعتبر است. عملیات‌های مجاز: {valid_operations}"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            task = bulk_update_products.delay(product_ids, operation, extra_data)
            return Response(
                {"success": True, "message": "عملیات دسته‌جمعی شروع شد", "task_id": task.id},
                status=status.HTTP_202_ACCEPTED
            )
        except Exception as e:
            return Response(
                {"error": f"خطا در اجرای عملیات: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class TaskStatusView(APIView):
    permission_classes = [IsAuthenticated]  # بهتره محافظت شود

    def get(self, request, task_id):
        task_result = AsyncResult(task_id)
        if task_result.state == 'PENDING':
            response = {'status': 'pending'}
        elif task_result.state == 'SUCCESS':
            response = {'status': 'success', 'result': task_result.get()}
        elif task_result.state == 'FAILURE':
            response = {'status': 'failure', 'error': str(task_result.info)}
        else:
            response = {'status': task_result.state}
        return Response(response)
