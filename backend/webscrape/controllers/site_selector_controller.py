from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
import json
from webscrape.models.domin import SiteSelector

@csrf_exempt
def create_or_update_selector(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    try:
        data = json.loads(request.body)
        domain = data.get('domain', '').strip().lower()
        title_selector = data.get('title_selector', '').strip()
        price_selector = data.get('price_selector', '').strip()

        if not all([domain, title_selector, price_selector]):
            return JsonResponse({'error': 'Missing required parameters'}, status=400)

        selector, created = SiteSelector.objects.update_or_create(
            domain=domain,
            defaults={
                'title_selector': title_selector,
                'price_selector': price_selector,
            }
        )

        return JsonResponse({
            'message': 'Site selector created' if created else 'Site selector updated',
            'domain': selector.domain,
            'title_selector': selector.title_selector,
            'price_selector': selector.price_selector,
        }, status=201)

    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)
