from django.http import JsonResponse
from ..services.woo_service import fetch_products

def get_products(request):
    if request.method != "GET":
        return JsonResponse({'error': 'Method not allowed'}, status=405)
    try:
        products = fetch_products()
        return JsonResponse(products, safe=False)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)
