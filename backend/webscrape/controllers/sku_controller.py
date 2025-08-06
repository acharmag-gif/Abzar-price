from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from ..serializers.ReferenceProductSerializer import ReferenceProductSerializer
from ..models import ReferenceProduct


@api_view(["GET"])
def get_reference_by_sku(request, sku):
    sku = sku.strip()
    try:
        reference = (
            ReferenceProduct.objects.prefetch_related(
                "related_products__site", "related_products__brand"
            )
            .select_related("main_product")
            .get(sku=sku)
        )
        serializer = ReferenceProductSerializer(reference)
        return Response(serializer.data)
    except ReferenceProduct.DoesNotExist:
        return Response({"detail": "محصول مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
