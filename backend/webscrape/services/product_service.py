from ..models.product_models import Product

def filter_products(filters):
    qs = Product.objects.prefetch_related("categories", "brands", "tags", "price_history").order_by('id')

    if filters.get("category"):
        qs = qs.filter(categories__slug=filters["category"])

    if filters.get("brand"):
        qs = qs.filter(brands__slug=filters["brand"])

    if filters.get("min_price"):
        try:
            qs = qs.filter(price__gte=float(filters["min_price"]))
        except ValueError:
            pass

    if filters.get("max_price"):
        try:
            qs = qs.filter(price__lte=float(filters["max_price"]))
        except ValueError:
            pass

    if filters.get("in_stock") == "true":
        qs = qs.filter(stock_status="instock")

    return qs
