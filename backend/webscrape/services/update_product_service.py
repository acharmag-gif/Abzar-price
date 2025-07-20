# services/product_service.py
from ..models.product_models import Product


def update_product(product: Product, data: dict) -> Product:
    """
    آپدیت فیلدهای مجاز محصول با داده‌های ورودی
    """
    allowed_fields = [
        "name",
        "price",
        "regular_price",
        "stock_status",
        "stock_quantity",
        "image_url",
        "status",
    ]

    for field in allowed_fields:
        if field in data:
            setattr(product, field, data[field])
    product.save()

    return product
