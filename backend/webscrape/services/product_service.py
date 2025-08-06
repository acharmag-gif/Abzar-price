from django.db.models import Q
from ..models import Product, Site

def filter_products(filters):
    filters = filters or {}

    # بررسی پارامتر جدید reference_only
    reference_only = filters.get("reference_only", False)

    queryset = (
        Product.objects.select_related("brand", "site")
        .prefetch_related("categories", "tags", "company_prices")
    )

    if reference_only:
        try:
            reference_site = Site.objects.get(is_reference=True)
            queryset = queryset.filter(site=reference_site)
        except Site.DoesNotExist:
            return Product.objects.none()  # اگه سایت مرجع وجود نداره، هیچ محصولی برنگردون
    else:
        queryset = queryset.all()

    if brand_id := filters.get("brand_id"):
        try:
            brand_id = int(brand_id)
            queryset = queryset.filter(brand_id=brand_id)
        except (ValueError, TypeError):
            pass

    if category_slug := filters.get("category"):
        queryset = queryset.filter(categories__slug=category_slug)

    if min_price := filters.get("min_price"):
        try:
            min_price = float(min_price)
            queryset = queryset.filter(price__gte=min_price)
        except (ValueError, TypeError):
            pass

    if max_price := filters.get("max_price"):
        try:
            max_price = float(max_price)
            queryset = queryset.filter(price__lte=max_price)
        except (ValueError, TypeError):
            pass

    if filters.get("in_stock") == "true":
        queryset = queryset.filter(stock_quantity__gt=0, stock_status="instock")

    search_query = filters.get("search", "")
    if search_query and isinstance(search_query, str):
        search_query = search_query.strip()
        if search_query:
            words = search_query.split()
            query = Q()
            for word in words:
                query |= (
                    Q(name__icontains=word)
                    | Q(sku__icontains=word)
                    | Q(brand__name__icontains=word)
                    | Q(categories__name__icontains=word)
                    | Q(tags__name__icontains=word)
                )
            queryset = queryset.filter(query)

    if sku := filters.get("sku"):
        sku = sku.strip()
        if sku:
            queryset = queryset.filter(sku__icontains=sku)

    return queryset.distinct().order_by("-id")