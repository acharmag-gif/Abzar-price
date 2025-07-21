from ..models.product_models import Product

def get_product_by_id_service(product_id):
    try:
        return Product.objects.prefetch_related(
            'categories', 'brands', 'tags', 'price_history', 'offers'
        ).get(pk=product_id)
    except Product.DoesNotExist:
        return None