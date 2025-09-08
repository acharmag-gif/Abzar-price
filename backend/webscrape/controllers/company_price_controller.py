# -*- coding: utf-8 -*-
from __future__ import annotations

import json
from typing import Any, Dict, Optional

from django.http import JsonResponse, HttpRequest
from django.views.decorators.csrf import csrf_exempt

from ..models import Product, Brand, CompanyPrice
from ..services.company_price_service import upsert_company_price
from ..serializers.product_serializers import ProductSerializer
from webscrape.tasks.company_price_tasks import apply_company_price_to_product


def _json(body: bytes | str | None) -> Dict[str, Any]:
    try:
        return json.loads(body or "{}")
    except json.JSONDecodeError:
        raise ValueError("JSON نامعتبر")


def _sync_product_stock_status(product: Product, is_available: Optional[bool]) -> None:
    """اختیاری: همگام‌سازی وضعیت موجودی محصول با stock_status"""
    if is_available is None:
        return
    product.stock_status = "instock" if bool(is_available) else "outofstock"
    product.save(update_fields=["stock_status"])


@csrf_exempt
def add_company_price_view(request: HttpRequest):
    """
    POST /api/company-price/
    Body: {product_id (int), price (number), carton_count (int?)?, is_available (bool?)?}
    - in_stock نیز پشتیبانی می‌شود و به is_available نگاشت می‌شود.
    """
    if request.method != "POST":
        return JsonResponse({"error": "فقط متد POST مجاز است"}, status=405)

    try:
        data = _json(request.body)
        product_id = data.get("product_id")
        price = data.get("price")
        carton_count = data.get("carton_count")
        is_available = data.get("is_available", data.get("in_stock", None))

        if product_id in (None, "") or price in (None, ""):
            return JsonResponse({"error": "فیلدهای product_id و price الزامی هستند"}, status=400)

        try:
            product = Product.objects.get(id=product_id)
        except Product.DoesNotExist:
            return JsonResponse({"error": "محصول یافت نشد"}, status=404)

        record = upsert_company_price(
            product=product,
            price=price,
            carton_count=carton_count,
            is_available=is_available,
        )

        # همگام‌سازی اختیاری وضعیت محصول
        _sync_product_stock_status(product, is_available)

        # تریگر تسک اعمال قیمت شرکت
        async_res = apply_company_price_to_product.delay(record.id)

        product.refresh_from_db()
        serializer = ProductSerializer(product)
        return JsonResponse(
            {
                "success": True,
                "id": record.id,
                "task_id": async_res.id,
                "product": serializer.data,
            },
            status=201,
        )
    except ValueError as ve:
        return JsonResponse({"error": str(ve)}, status=400)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)


def get_company_prices_by_brand(request: HttpRequest, brand_id: int):
    """
    GET /api/company-price/brand/<brand_id>/
    """
    if request.method != "GET":
        return JsonResponse({"error": "فقط متد GET مجاز است"}, status=405)

    try:
        try:
            brand = Brand.objects.get(id=brand_id)
        except Brand.DoesNotExist:
            return JsonResponse({"error": "برند یافت نشد"}, status=404)

        prices = (
            CompanyPrice.objects.filter(product__brand=brand)
            .select_related("product")
            .order_by("product_id", "-created_at")
        )

        result: dict[int, dict] = {}
        for price in prices:
            p = price.product
            if p.id not in result:
                pdata = ProductSerializer(p).data
                result[p.id] = {
                    "product_name": p.name,
                    "product_id": p.id,
                    "latest_company_price": pdata.get("latest_company_price"),
                    "latest_company_available": pdata.get("latest_company_available"),
                    "regular_price": pdata.get("regular_price"),
                    "sale_price": pdata.get("sale_price"),
                    "prices": [],
                }
            result[p.id]["prices"].append(
                {
                    "id": price.id,
                    "price": float(price.price),
                    "carton_count": price.carton_count,
                    "is_available": price.is_available,
                    "created_at": price.created_at.isoformat(),
                }
            )

        products_list = [
            {
                "product_id": pid,
                "product_name": info["product_name"],
                "latest_company_price": info["latest_company_price"],
                "latest_company_available": info["latest_company_available"],
                "regular_price": info["regular_price"],
                "sale_price": info["sale_price"],
                "prices": info["prices"],
            }
            for pid, info in result.items()
        ]

        return JsonResponse({"brand": brand.name, "products": products_list}, status=200)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)


@csrf_exempt
def update_company_price_view(request: HttpRequest, company_price_id: int):
    """
    PUT /api/company-price/<id>/
    Body (partial): {product_id?, price?, carton_count?, is_available?}
    - in_stock نیز پشتیبانی می‌شود و به is_available نگاشت می‌شود.
    """
    if request.method != "PUT":
        return JsonResponse({"error": "فقط متد PUT مجاز است"}, status=405)

    try:
        data = _json(request.body)
        product_id = data.get("product_id")
        price = data.get("price")
        carton_count = data.get("carton_count")
        is_available = data.get("is_available", data.get("in_stock", None))

        try:
            current_cp = CompanyPrice.objects.select_related("product").get(id=company_price_id)
        except CompanyPrice.DoesNotExist:
            return JsonResponse({"error": "CompanyPrice یافت نشد"}, status=404)

        product = current_cp.product
        if product_id is not None and product_id != product.id:
            try:
                product = Product.objects.get(id=product_id)
            except Product.DoesNotExist:
                return JsonResponse({"error": "محصول یافت نشد"}, status=404)

        # اگر هیچ فیلدی برای آپدیت ارسال نشده بود، خطا بده
        if all(v in (None, "") for v in [price, carton_count, is_available, product_id]):
            return JsonResponse({"error": "داده‌ای برای به‌روزرسانی ارسال نشده است"}, status=400)

        record = upsert_company_price(
            product=product,
            price=price,
            carton_count=carton_count,
            is_available=is_available,
            record_id=company_price_id,
        )

        _sync_product_stock_status(product, is_available)

        async_res = apply_company_price_to_product.delay(record.id)

        product.refresh_from_db()
        serializer = ProductSerializer(product)
        return JsonResponse(
            {
                "success": True,
                "id": record.id,
                "task_id": async_res.id,
                "product": serializer.data,
            },
            status=200,
        )
    except ValueError as ve:
        return JsonResponse({"error": str(ve)}, status=400)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)
