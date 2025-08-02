from woocommerce import API

def get_authenticated_woocommerce_client(site):
    """
    ایجاد یک کلاینت WooCommerce احرازشده بر اساس اطلاعات سایت
    """
    return API(
        url=site.url.rstrip("/"),
        consumer_key=site.consumer_key,
        consumer_secret=site.consumer_secret,
        version="wc/v3",
        timeout=20,
        query_string_auth=True,
    )
