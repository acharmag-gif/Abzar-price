# -*- coding: utf-8 -*-
from __future__ import annotations
import requests
import json
import logging
from requests.exceptions import RequestException

from webscrape.models import Site, Product

logger = logging.getLogger(__name__)


def make_woo_request(method, site: Site, endpoint: str, data: dict | None = None):
    try:
        url = f"{site.get_api_base_url()}/{endpoint}"
        params = {
            "consumer_key": site.consumer_key,
            "consumer_secret": site.consumer_secret,
        }
        headers = {"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"}

        response = requests.request(
            method, url, params=params, headers=headers, json=data, timeout=30
        )
        response.raise_for_status()
        return response.json()

    except requests.exceptions.HTTPError as http_err:
        logger.error(
            f"HTTP error occurred: {http_err} - Raw Response: {getattr(http_err.response,'text','')}"
        )
        return {
            "error": f"HTTP error: {http_err}",
            "raw_response": getattr(http_err.response, "text", ""),
        }
    except RequestException as req_err:
        logger.error(f"Request error occurred: {req_err}")
        return {"error": f"Network error: {req_err}"}
    except json.JSONDecodeError as json_err:
        logger.error(
            f"JSON decode error: {json_err} - Raw Response: {getattr(response,'text','')}"
        )
        return {"error": "Invalid JSON from WooCommerce"}
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        return {"error": f"Unexpected: {e}"}


def update_woo_product(site: Site, product_id: int, data: dict):
    endpoint = f"products/{product_id}"
    return make_woo_request("PUT", site, endpoint, data=data)


def sync_product_with_woocommerce(product: Product, site: Site, data: dict):
    try:
        if not product.woo_id:
            return {"error": "این محصول woo_id ندارد."}
        return update_woo_product(site, product.woo_id, data)
    except Exception as e:
        logger.exception("sync_product_with_woocommerce failed for %s", product.id)
        return {"error": str(e)}
