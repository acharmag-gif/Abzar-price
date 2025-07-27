from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.decorators import action
from ..models.company_price_models import CompanyPriceList, CompanyPriceItem
from ..models.product_models import Brand, Product
from ..serializers.company_price_serializers import CompanyPriceListSerializer

class CompanyPriceListViewSet(viewsets.ModelViewSet):
    queryset = CompanyPriceList.objects.all()
    serializer_class = CompanyPriceListSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        brand_id = self.request.query_params.get('brand_id')
        date = self.request.query_params.get('date')

        if brand_id:
            queryset = queryset.filter(brand_id=brand_id)
        if date:
            queryset = queryset.filter(created_at__date=date)
        return queryset

    @action(detail=False, methods=['post'])
    def create_with_products(self, request):
        """
        ایجاد لیست قیمت جدید و اضافه کردن همه محصولات برند در آن با قیمت صفر پیش‌فرض
        """
        brand_id = request.data.get('brand')
        name = request.data.get('name')

        if not brand_id or not name:
            return Response({"error": "برند و نام لیست قیمت الزامی است."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            brand = Brand.objects.get(id=brand_id)
        except Brand.DoesNotExist:
            return Response({"error": "برند پیدا نشد."}, status=status.HTTP_400_BAD_REQUEST)

        products = Product.objects.filter(brand=brand)
        items_data = []
        for product in products:
            items_data.append({
                'product': product.id,
                'company_price': 0,  # مقدار پیش‌فرض صفر
                'units_per_carton': None
            })

        price_list_data = {
            'brand': brand.id,
            'name': name,
            'items': items_data
        }

        serializer = CompanyPriceListSerializer(data=price_list_data)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data, status=status.HTTP_201_CREATED)
