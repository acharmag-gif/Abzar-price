from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from ..services.torob_service import scrape_torob
from ..models.product_models import Product 
from ..models.offer_models import  Offer

@csrf_exempt
def torob_scrape_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'Method not allowed, only POST'}, status=405)

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON'}, status=400)

    product_url = data.get('url')
    product_id = data.get('product_id')  # انتظار داریم product_id از طرف کلاینت ارسال بشه

    if not product_url or not isinstance(product_url, str):
        return JsonResponse({'error': 'Missing or invalid URL parameter'}, status=400)

    if not product_id or not isinstance(product_id, int):
        return JsonResponse({'error': 'Missing or invalid product_id'}, status=400)

    # پیدا کردن محصول
    try:
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return JsonResponse({'error': 'Product not found'}, status=404)

    # اجرای اسکرپ
    result = scrape_torob(product_url)

    # ذخیره داده‌ها اگر خطا نداشت
    if 'offers' in result and isinstance(result['offers'], list):
        for offer_data in result['offers']:
            Offer.objects.create(
                product=product,
                shop_name=offer_data.get('shop_name', 'Unknown'),
                price=parse_price(offer_data.get('price', '0')),  # تبدیل قیمت به Decimal
                product_name=offer_data.get('product_name', 'Unnamed Product'),
                url=product_url
            )

    return JsonResponse(result)

# تابع کمکی برای تبدیل قیمت از رشته به Decimal
from decimal import Decimal
import re

def parse_price(price_str):
    """تبدیل قیمت از رشته مثل '12,345,000 تومان' به Decimal"""
    try:
        clean = re.sub(r'[^\d.]', '', price_str)
        return Decimal(clean)
    except Exception:
        return Decimal('0.0')
