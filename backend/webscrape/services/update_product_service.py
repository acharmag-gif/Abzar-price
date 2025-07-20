import requests
from ..models.product_models import Product
from ..serializers.product_serializers import ProductSerializer
from .woo_service import save_product

WC_API_URL = "https://abzarfani.com/wp-json/wc/v3/products/"
WC_API_AUTH = {
    "consumer_key": "ck_7a7735636fb1876a8ed1f9331dee8de5530d7870",
    "consumer_secret": "cs_13e6c86c86af0ae010592afa5a54c0ce976e4061",
}

def product_to_woocommerce_data(product):
    data = {
        "name": product.name,
        "regular_price": f"{product.regular_price:.2f}",
        "sale_price": f"{product.sale_price:.2f}" if product.sale_price else "",
        "stock_status": product.stock_status if product.stock_status else "instock",
        "stock_quantity": (
            product.stock_quantity if product.stock_quantity is not None else 0
        ),
        "status": product.status if product.status else "publish",
        "manage_stock": True,
        "images": [
            {
                "src": product.image_url,
                "name": f"{product.slug}-main" if hasattr(product, 'slug') and product.slug else product.name,
                "alt": product.name
            }
        ] if product.image_url else [],
        "meta_data": [
            {"key": "_regular_price", "value": f"{product.regular_price:.2f}"},
            {"key": "_sale_price", "value": f"{product.sale_price:.2f}" if product.sale_price else ""},
            {"key": "_stock_status", "value": product.stock_status or "instock"},
            {
                "key": "_stock",
                "value": (
                    product.stock_quantity if product.stock_quantity is not None else 0
                ),
            },
            {"key": "_manage_stock", "value": "yes"},
        ],
    }
    return {k: v for k, v in data.items() if v is not None and v != ""}

def update_product_and_sync_woocommerce(product_id, data):
    """
    به‌روزرسانی محصول در دیتابیس محلی و سینک با ووکامرس
    """
    try:
        # دریافت محصول از دیتابیس محلی
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return {"success": False, "failed": f"محصول با شناسه {product_id} یافت نشد"}

    # به‌روزرسانی فیلدهای مجاز در دیتابیس محلی
    allowed_fields = [
        "name",
        "slug",
        "permalink",
        "type",
        "sku",
        "regular_price",
        "sale_price",
        "stock_status",
        "stock_quantity",
        "image_url",
        "description",
        "short_description",
        "status",
    ]
    for field in allowed_fields:
        if field in data:
            setattr(product, field, data[field])
    product.save()

    # آماده‌سازی داده‌ها برای ووکامرس
    woo_data = product_to_woocommerce_data(product)
    url = f"{WC_API_URL}{product_id}"
    params = {
        "consumer_key": WC_API_AUTH["consumer_key"],
        "consumer_secret": WC_API_AUTH["consumer_secret"],
    }
    headers = {
        "User-Agent": "Mozilla/5.0",
        "Content-Type": "application/json",
    }

    try:
        # ارسال درخواست PUT به ووکامرس
        response = requests.put(
            url,
            json=woo_data,
            params=params,
            headers=headers,
            timeout=30,
        )
        print("پاسخ API ووکامرس:", response.status_code, response.text)

        # ذخیره داده‌های دریافتی از ووکامرس در مدل Product
        if response.status_code in [200, 201]:
            product_data = response.json()
            save_product(product_data)  # ذخیره داده‌های به‌روزرسانی‌شده
            return {
                "success": True,
                "response": {
                    "status": response.status_code,
                    "data": product_data,
                },
                "updated_product": ProductSerializer(product).data,
            }
        else:
            return {
                "success": False,
                "failed": f"خطا در سینک با ووکامرس: {response.text}",
                "updated_product": ProductSerializer(product).data,
            }
    except Exception as e:
        return {
            "success": False,
            "failed": f"خطا در ارتباط با ووکامرس: {str(e)}",
            "updated_product": ProductSerializer(product).data,
        }