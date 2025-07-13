from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from webscrape.serializers.serializers import SiteSelectorSerializer
from webscrape.services.update_sclector_service import update_site_selector

@method_decorator(csrf_exempt, name='dispatch')
class SiteSelectorUpdateAPIView(APIView):
    def patch(self, request, pk):
        selector, error = update_site_selector(pk, request.data)
        if error:
            return Response({'error': error}, status=status.HTTP_404_NOT_FOUND)

        serializer = SiteSelectorSerializer(selector)
        return Response(serializer.data)
