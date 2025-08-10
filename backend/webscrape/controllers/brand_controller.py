from django.http import JsonResponse
from ..models import Brand


def get_brands(request):
    # فقط برندهایی که سایت‌شون is_reference=True هست رو می‌گیریم
    brands = Brand.objects.filter(site__is_reference=True).values("id", "name")
    return JsonResponse(list(brands), safe=False)
