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
            ReferenceProduct.objects
            .prefetch_related(
                "related_products__site",
                "related_products__brand",
                "related_products__categories",
                "related_products__tags",
                "related_products__offers",
                "related_products__price_history",
                "related_products__company_prices",
            )
            .select_related("main_product")
            .get(sku=sku)
        )
        serializer = ReferenceProductSerializer(reference, context={"request": request})
        return Response(serializer.data)
    except ReferenceProduct.DoesNotExist:
        return Response({"detail": "محصول مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
