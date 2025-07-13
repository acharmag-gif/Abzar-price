import json
from urllib.parse import urlparse
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from ..services.torob_service import scrape_torob
from ..services.wordpress_dynamic_service import scrape_wordpress

@csrf_exempt
@require_POST
def scrape_product(request):
    try:
        data = json.loads(request.body)
        url = data.get('url')
        if not url:
            return JsonResponse({'error': 'آدرس سایت را وارد کنید.'}, status=400)

        domain = urlparse(url).netloc.lower().split(':')[0]

        if domain == 'torob.com':
            result = scrape_torob(url)
        else:
            result = scrape_wordpress(url)

        return JsonResponse(result)

    except json.JSONDecodeError:
        return JsonResponse({'error': 'داده‌های ورودی نامعتبر است.'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)
