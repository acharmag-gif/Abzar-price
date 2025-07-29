from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.decorators import action
from django.db import transaction
from django.utils import timezone
from ..models.company_price_models import CompanyPriceList
from ..models.product_models import Brand, Product
from ..serializers.company_price_serializers import CompanyPriceListSerializer


class CompanyPriceListViewSet(viewsets.ModelViewSet):
    queryset = CompanyPriceList.objects.all()
    serializer_class = CompanyPriceListSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        brand_id = self.request.query_params.get("brand_id")
        date = self.request.query_params.get("date")

        if brand_id:
            try:
                brand_id = int(brand_id)
                queryset = queryset.filter(brand_id=brand_id)
            except ValueError:
                pass

        if date:
            queryset = queryset.filter(created_at__date=date)
        return queryset

    @action(detail=False, methods=["post"])
    def create_with_products(self, request):
        """
        ایجاد لیست قیمت جدید و افزودن همه محصولات برند با قیمت اولیه صفر و تعداد در کارتن ۱
        """
        brand_id = request.data.get("brand_id")
        name = request.data.get("name")

        if not brand_id or not name:
            return Response(
                {"detail": "برند و نام لیست قیمت الزامی است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            brand = Brand.objects.get(id=brand_id)
        except Brand.DoesNotExist:
            return Response(
                {"detail": "برند مورد نظر یافت نشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        products = Product.objects.filter(brand=brand)

        items_data = [
            {
                "product": product.id,
                "company_price": 0,
                "units_per_carton": 0,
            }
            for product in products
        ]

        price_list_data = {
            "brand": brand.id,
            "name": name,
            "items": items_data,
        }

        serializer = CompanyPriceListSerializer(data=price_list_data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            price_list = serializer.save()

        return Response(
            CompanyPriceListSerializer(price_list, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )
