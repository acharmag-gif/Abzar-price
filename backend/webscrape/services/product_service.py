from django.db.models import Q
from ..models.product_models import Product

def filter_products(filters):
    queryset = Product.objects.all()

    # فیلتر برند
    if filters.get("brand"):
        queryset = queryset.filter(brand__slug=filters["brand"])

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

    # سرچ دقیق با هر کلمه به صورت کامل
    if filters.get("search"):
        search = filters["search"].strip()
        if search:
            words = search.split()
            for word in words:
                # برای هر کلمه، یک Q ترکیبی OR روی فیلدها می‌سازیم
                word_query = (
                    Q(name__icontains=word) |
                    Q(sku__icontains=word) |
                    Q(brand__name__icontains=word) |
                    Q(categories__name__icontains=word) |
                    Q(tags__name__icontains=word)
                )
                # و همه این word_queryها با AND ترکیب می‌شن
                queryset = queryset.filter(word_query)

    return queryset.distinct().order_by("-id")
