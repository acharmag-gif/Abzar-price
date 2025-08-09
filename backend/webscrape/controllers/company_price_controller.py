from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from ..models import Product, Brand, CompanyPrice
from ..services.company_price_service import add_or_update_company_price


@csrf_exempt
def add_company_price_view(request):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST allowed"}, status=405)

    try:
        data = json.loads(request.body)
        product_id = data.get("product_id")
        price = data.get("price")
        carton_count = data.get("carton_count")

        if product_id is None or price is None:
            return JsonResponse(
                {"error": "Missing required fields: product_id and price are required"},
                status=400,
            )

        product = Product.objects.get(id=product_id)
        carton_count_val = carton_count if carton_count is not None else 0

        record = add_or_update_company_price(product, price, carton_count_val)
        return JsonResponse({"success": True, "id": record.id}, status=201)

    except Product.DoesNotExist:
        return JsonResponse({"error": "Product not found"}, status=404)
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)


def get_company_prices_by_brand(request, brand_id):
    if request.method != "GET":
        return JsonResponse({"error": "Only GET allowed"}, status=405)

    try:
        brand = Brand.objects.get(id=brand_id)
        prices = (
            CompanyPrice.objects.filter(product__brand=brand)
            .select_related("product")
            .order_by("product_id", "-created_at")
        )

        result = {}
        for price in prices:
            p_id = price.product.id
            if p_id not in result:
                result[p_id] = {"product_name": price.product.name, "prices": []}
            result[p_id]["prices"].append(
                {
                    "id": price.id,
                    "price": float(price.price),
                    "carton_count": price.carton_count,
                    "created_at": price.created_at.isoformat(),
                }
            )

        products_list = [
            {
                "product_id": pid,
                "product_name": info["product_name"],
                "prices": info["prices"],
            }
            for pid, info in result.items()
        ]

        return JsonResponse({"brand": brand.name, "products": products_list})

    except Brand.DoesNotExist:
        return JsonResponse({"error": "Brand not found"}, status=404)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)


@csrf_exempt
def update_company_price_view(request, company_price_id):
    if request.method != "PUT":
        return JsonResponse({"error": "Only PUT allowed"}, status=405)

    try:
        data = json.loads(request.body)
        product_id = data.get("product_id")
        price = data.get("price")
        carton_count = data.get("carton_count")

        if product_id is None or price is None:
            return JsonResponse(
                {"error": "Missing required fields: product_id and price are required"},
                status=400,
            )

        product = Product.objects.get(id=product_id)
        carton_count_val = carton_count if carton_count is not None else 0

        # استفاده از سرویس add_or_update_company_price برای به‌روزرسانی یا ایجاد رکورد جدید
        record = add_or_update_company_price(product, price, carton_count_val)

        return JsonResponse(
            {
                "success": True,
                "id": record.id,
                "price": float(record.price),
                "carton_count": record.carton_count,
                "created_at": record.created_at.isoformat(),
            },
            status=200,
        )

    except Product.DoesNotExist:
        return JsonResponse({"error": "Product not found"}, status=404)
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON"}, status=400)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)
