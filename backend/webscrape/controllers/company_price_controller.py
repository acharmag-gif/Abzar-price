from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from decimal import Decimal
from ..models import Product, Brand, CompanyPrice
from ..services.company_price_service import add_or_update_company_price
from ..serializers.product_serializers import ProductSerializer

# ✔ تسک سلری را ایمپورت کن
from webscrape.tasks.company_price_tasks import apply_company_price_to_product

@csrf_exempt
def add_company_price_view(request):
    if request.method != "POST":
        return JsonResponse({"error": "فقط متد POST مجاز است"}, status=405)

    try:
        data = json.loads(request.body)
        product_id = data.get("product_id")
        price = data.get("price")
        carton_count = data.get("carton_count")

        if product_id is None or price is None:
            return JsonResponse(
                {"error": "فیلدهای product_id و price الزامی هستند"},
                status=400,
            )

        product = Product.objects.get(id=product_id)
        carton_count_val = carton_count if carton_count is not None else 0

        # تبدیل قیمت به عدد صحیح
        price = Decimal(str(price)).quantize(Decimal('1'))

        record = add_or_update_company_price(product, price, carton_count_val)

        # ✅ صف‌کردن تسک برای اعمال قیمت شرکت + سینک وو + بازسازی search_vector
        async_res = apply_company_price_to_product.delay(record.id)

        # سریالایز کردن محصول برای بازگشت اطلاعات به‌روز شده
        product.refresh_from_db()
        serializer = ProductSerializer(product)

        return JsonResponse({
            "success": True,
            "id": record.id,
            "task_id": async_res.id,   # ← مفید برای پیگیری
            "product": serializer.data
        }, status=201)

    except Product.DoesNotExist:
        return JsonResponse({"error": "محصول یافت نشد"}, status=404)
    except json.JSONDecodeError:
        return JsonResponse({"error": "JSON نامعتبر"}, status=400)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)


def get_company_prices_by_brand(request, brand_id):
    if request.method != "GET":
        return JsonResponse({"error": "فقط متد GET مجاز است"}, status=405)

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
                product = price.product
                product_data = ProductSerializer(product).data
                result[p_id] = {
                    "product_name": product.name,
                    "product_id": product.id,
                    "latest_company_price": product_data.get("latest_company_price"),
                    "regular_price": product_data.get("regular_price"),
                    "sale_price": product_data.get("sale_price"),
                    "prices": []
                }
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
                "latest_company_price": info["latest_company_price"],
                "regular_price": info["regular_price"],
                "sale_price": info["sale_price"],
                "prices": info["prices"],
            }
            for pid, info in result.items()
        ]

        return JsonResponse({"brand": brand.name, "products": products_list})

    except Brand.DoesNotExist:
        return JsonResponse({"error": "برند یافت نشد"}, status=404)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)


@csrf_exempt
def update_company_price_view(request, company_price_id):
    if request.method != "PUT":
        return JsonResponse({"error": "فقط متد PUT مجاز است"}, status=405)

    try:
        data = json.loads(request.body)
        product_id = data.get("product_id")
        price = data.get("price")
        carton_count = data.get("carton_count")

        if product_id is None or price is None:
            return JsonResponse(
                {"error": "فیلدهای product_id و price الزامی هستند"},
                status=400,
            )

        product = Product.objects.get(id=product_id)
        carton_count_val = carton_count if carton_count is not None else 0

        # تبدیل قیمت به عدد صحیح
        price = Decimal(str(price)).quantize(Decimal('1'))

        record = add_or_update_company_price(product, price, carton_count_val)

        # ✅ صف‌کردن تسک
        async_res = apply_company_price_to_product.delay(record.id)

        # سریالایز کردن محصول برای بازگشت اطلاعات به‌روز شده
        product.refresh_from_db()
        serializer = ProductSerializer(product)

        return JsonResponse(
            {
                "success": True,
                "id": record.id,
                "task_id": async_res.id,
                "product": serializer.data
            },
            status=200,
        )

    except Product.DoesNotExist:
        return JsonResponse({"error": "محصول یافت نشد"}, status=404)
    except json.JSONDecodeError:
        return JsonResponse({"error": "JSON نامعتبر"}, status=400)
    except Exception as e:
        return JsonResponse({"error": str(e)}, status=400)
