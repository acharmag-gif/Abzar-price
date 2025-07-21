from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from ..services.torob_service import scrape_torob
from ..models.product_models import Product
from django.core.exceptions import ObjectDoesNotExist

@csrf_exempt
def torob_scrape_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'فقط متد POST مجاز است'}, status=405)

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'JSON نامعتبر'}, status=400)

    product_id = data.get('product_id')
    product_url = data.get('url')

    if not product_url or not isinstance(product_url, str):
        return JsonResponse({'error': 'لینک نامعتبر یا وجود ندارد'}, status=400)
    
    if not product_id or not isinstance(product_id, int):
        return JsonResponse({'error': 'شناسه محصول نامعتبر یا وجود ندارد'}, status=400)

    # چک کردن وجود محصول
    try:
        product = Product.objects.get(id=product_id)
    except ObjectDoesNotExist:
        return JsonResponse({'error': f'محصول با شناسه {product_id} یافت نشد'}, status=404)

    result = scrape_torob(product_url, product)
    return JsonResponse(result)