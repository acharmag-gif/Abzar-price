from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
import json
from webscrape.services.wordpress_dynamic_service import find_matching_selector, scrape_url_with_selector

@csrf_exempt
def scrape_url(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    try:
        data = json.loads(request.body)
        url = data.get('url', '').strip()
        if not url:
            return JsonResponse({'error': 'Missing url parameter'}, status=400)

        selector = find_matching_selector(url)
        if not selector:
            return JsonResponse({'error': 'No selector found for this domain'}, status=404)

        result = scrape_url_with_selector(url, selector)
        if 'error' in result:
            return JsonResponse({'error': result['error']}, status=500)

        return JsonResponse(result)

    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)
