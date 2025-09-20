from ..models import Product

def get_product_by_id_service(product_id):
    try:
        return Product.objects.prefetch_related(
            "categories", "brand", "tags", "price_history", "candidates", "company_prices"
        ).get(pk=product_id)
    except Product.DoesNotExist:
        return None
