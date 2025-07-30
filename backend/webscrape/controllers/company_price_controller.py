from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from ..models.product_models import Product, Brand
from ..services.company_price_service import add_or_update_company_price
from ..models.company_price_models import CompanyPrice

@csrf_exempt
def add_company_price_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'Only POST allowed'}, status=405)

    try:
        data = json.loads(request.body)
        product_id = data.get('product_id')
        price = data.get('price')
        carton_count = data.get('carton_count')

        if not (product_id and price is not None and carton_count is not None):
            return JsonResponse({'error': 'Missing required fields'}, status=400)

        product = Product.objects.get(id=product_id)
        record = add_or_update_company_price(product, price, carton_count)
        return JsonResponse({'success': True, 'id': record.id}, status=201)

    except Product.DoesNotExist:
        return JsonResponse({'error': 'Product not found'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


def get_company_prices_by_brand(request, brand_id):
    if request.method != 'GET':
        return JsonResponse({'error': 'Only GET allowed'}, status=405)

    try:
        brand = Brand.objects.get(id=brand_id)
        prices = CompanyPrice.objects.filter(product__brand=brand).select_related('product').order_by('product_id', '-created_at')

        result = {}
        for price in prices:
            p_id = price.product.id
            if p_id not in result:
                result[p_id] = {
                    'product_name': price.product.name,
                    'prices': []
                }
            result[p_id]['prices'].append({
                'id': price.id,
                'price': float(price.price),
                'carton_count': price.carton_count,
                'created_at': price.created_at.isoformat()
            })

        return JsonResponse({'brand': brand.name, 'products': result})

    except Brand.DoesNotExist:
        return JsonResponse({'error': 'Brand not found'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)
