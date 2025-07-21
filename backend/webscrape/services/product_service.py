from django.db.models import Q
from ..models.product_models import Product

def filter_products(filters):
    queryset = Product.objects.all()

    if filters.get("brand"):
        queryset = queryset.filter(brands__slug=filters["brand"])

    if filters.get("category"):
        queryset = queryset.filter(categories__slug=filters["category"])

    if filters.get("min_price"):
        queryset = queryset.filter(price__gte=filters["min_price"])

    if filters.get("max_price"):
        queryset = queryset.filter(price__lte=filters["max_price"])

    if filters.get("in_stock") == "true":
        queryset = queryset.filter(stock_quantity__gt=0)

    if filters.get("search"):
        search = filters["search"].strip()
        if search:
            words = search.split()
            query = Q()
            for word in words:
                word_query = (
                    Q(name__icontains=word) |
                    Q(brands__name__icontains=word) |
                    Q(categories__name__icontains=word) |
                    Q(tags__name__icontains=word)
                )
                query &= word_query
            queryset = queryset.filter(query).distinct()

    return queryset.order_by("-id")
