import requests
from ..models.product_models import Product
from .woo_service import save_product

WC_API_URL = "https://abzarfani.com/wp-json/wc/v3/products/"
WC_API_AUTH = {
    "consumer_key": "ck_7a7735636fb1876a8ed1f9331dee8de5530d7870",
    "consumer_secret": "cs_13e6c86c86af0ae010592afa5a54c0ce976e4061",
}


def product_to_woocommerce_data(product):
    data = {
        "name": product.name,
        "price": f"{product.price:.2f}",
        "regular_price": f"{product.regular_price:.2f}",
        "stock_status": product.stock_status if product.stock_status else "instock",
        "stock_quantity": (
            product.stock_quantity if product.stock_quantity is not None else 0
        ),
        "status": product.status if product.status else "publish",
        "manage_stock": True,
        "meta_data": [
            {"key": "_price", "value": f"{product.price:.2f}"},
            {"key": "_regular_price", "value": f"{product.regular_price:.2f}"},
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
    return {k: v for k, v in data.items() if v is not None}


def sync_single_product_to_woocommerce(product_id):
    try:
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return {"success": False, "failed": f"محصول با شناسه {product_id} یافت نشد"}

    # دریافت داده‌های فعلی محصول از ووکامرس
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
        # درخواست GET برای دریافت داده‌های فعلی
        get_response = requests.get(url, params=params, headers=headers, timeout=30)
        current_product = get_response.json() if get_response.status_code == 200 else {}
        print(
            "داده‌های فعلی محصول در ووکامرس:",
            {
                "name": current_product.get("name"),
                "price": current_product.get("price"),
                "regular_price": current_product.get("regular_price"),
                "stock_status": current_product.get("stock_status"),
                "stock_quantity": current_product.get("stock_quantity"),
                "manage_stock": current_product.get("manage_stock"),
                "meta_data": current_product.get("meta_data"),
            },
        )

        # آماده‌سازی داده‌های ارسالی
        data = product_to_woocommerce_data(product)
        print("داده‌های ارسالی به ووکامرس:", data)

        # ارسال درخواست PUT
        response = requests.put(
            url,
            json=data,
            params=params,
            headers=headers,
            timeout=30,
        )
        print("پاسخ API ووکامرس:", response.status_code, response.text)

        # ذخیره داده‌های دریافتی از ووکامرس در مدل Product
        if response.status_code in [200, 201]:
            product_data = response.json()
            save_product(product_data)  # ذخیره داده‌های به‌روزرسانی‌شده در جنگو

        return {
            "success": response.status_code in [200, 201],
            "response": {
                "status": response.status_code,
                "data": response.json() if response.content else None,
                "text": response.text,
            },
        }
    except Exception as e:
        return {"success": False, "failed": str(e)}
