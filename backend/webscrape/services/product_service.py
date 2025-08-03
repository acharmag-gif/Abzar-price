from django.db.models import Q
from ..models import Product

def filter_products(filters):
    # استفاده از select_related برای کاهش کوئری‌های اضافی
    queryset = Product.objects.select_related('brand').all()

    # فیلتر برند بر اساس brand_id
    if filters.get("brand_id"):
        try:
            queryset = queryset.filter(brand__id=int(filters["brand_id"]))
        except ValueError:
            pass

    # فیلتر دسته‌بندی
    if filters.get("category"):
        queryset = queryset.filter(categories__slug=filters["category"])

    # فیلتر قیمت
    if filters.get("min_price"):
        try:
            queryset = queryset.filter(price__gte=float(filters["min_price"]))
        except ValueError:
            pass

    if filters.get("max_price"):
        try:
            queryset = queryset.filter(price__lte=float(filters["max_price"]))
        except ValueError:
            pass

    # فقط محصولاتی که موجودند
    if filters.get("in_stock") == "true":
        queryset = queryset.filter(stock_quantity__gt=0, stock_status="instock")

    # سرچ دقیق با هر کلمه
    if filters.get("search"):
        search = filters["search"].strip()
        if search:
            words = search.split()
            query = Q()
            for word in words:
                word_query = (
                    Q(name__icontains=word) |
                    Q(sku__icontains=word) |
                    Q(brand__name__icontains=word) |
                    Q(categories__name__icontains=word) |
                    Q(tags__name__icontains=word)
                )
                query &= word_query
            queryset = queryset.filter(query)

    return queryset.distinct().order_by("-id")