from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from ..services.torob_service import scrape_torob

@csrf_exempt
def torob_scrape_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'Method not allowed, only POST'}, status=405)

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON'}, status=400)

    product_url = data.get('url')
    if not product_url or not isinstance(product_url, str):
        return JsonResponse({'error': 'Missing or invalid URL parameter'}, status=400)

    result = scrape_torob(product_url)
    return JsonResponse(result)
