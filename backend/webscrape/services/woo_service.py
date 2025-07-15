from woocommerce import API

def fetch_products():
    wcapi = API(
        url="http://abzarfani.com",
        consumer_key="ck_47265a76b6d8aefae96bddc65254223fdb431074",
        consumer_secret="cs_842350296992246fe2305115e177dc69139e1651",
        version="wc/v3"
    )
    response = wcapi.get("products")
    if response.status_code == 200:
        return response.json()
    else:
        raise Exception(f"Failed to fetch products: {response.status_code} - {response.text}")
