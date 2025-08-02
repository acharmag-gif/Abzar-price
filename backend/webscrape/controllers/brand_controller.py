# views.py
from django.http import JsonResponse
from ..models import Brand

def get_brands(request):
    brands = Brand.objects.all().values("id", "name")
    return JsonResponse(list(brands), safe=False)
