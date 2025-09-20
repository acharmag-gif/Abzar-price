from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.db.models import Prefetch

from ..serializers.ReferenceProductSerializer import ReferenceProductSerializer
from ..models import ReferenceProduct, PriceReviewCandidate


@api_view(["GET"])
def get_reference_by_sku(request, sku):
    sku = sku.strip()

    candidates_prefetch = Prefetch(
        "related_products__candidates",
        queryset=PriceReviewCandidate.objects.only(
            "id", "final_price", "source", "status", "created_at", "metadata"
        ),
    )

    try:
        reference = (
            ReferenceProduct.objects
            .prefetch_related(
                "related_products__site",
                "related_products__brand",
                "related_products__categories",
                "related_products__tags",
                "related_products__price_history",
                "related_products__company_prices",
                candidates_prefetch,
            )
            .select_related("main_product")
            .get(sku=sku)
        )
        serializer = ReferenceProductSerializer(reference, context={"request": request})
        return Response(serializer.data)
    except ReferenceProduct.DoesNotExist:
        return Response({"detail": "محصول مرجع یافت نشد."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"detail": f"خطای غیرمنتظره: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
