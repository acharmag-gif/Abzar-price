# webscrape/utils/woo_client.py
# -*- coding: utf-8 -*-
from __future__ import annotations
import requests
import json
import logging
from requests.exceptions import RequestException
from webscrape.models import Site

logger = logging.getLogger(__name__)

def _request(method: str, site: Site, endpoint: str, data: dict | None = None):
    try:
        url = f"{site.get_api_base_url()}/{endpoint}"
        params = {"consumer_key": site.consumer_key, "consumer_secret": site.consumer_secret}
        headers = {"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"}

        resp = requests.request(method, url, params=params, headers=headers, json=data, timeout=30)
        resp.raise_for_status()
        return resp.json()
    except requests.exceptions.HTTPError as http_err:
        logger.error("Woo HTTP error: %s | Raw: %s", http_err, getattr(http_err.response, "text", ""))
        return {"error": f"HTTP error: {http_err}", "raw_response": getattr(http_err.response, "text", "")}
    except RequestException as req_err:
        logger.error("Woo network error: %s", req_err)
        return {"error": f"Network error: {req_err}"}
    except json.JSONDecodeError as json_err:
        logger.error("Woo JSON decode error: %s | Raw: %s", json_err, getattr(resp, "text", ""))
        return {"error": "Invalid JSON from WooCommerce"}
    except Exception as e:
        logger.error("Woo unexpected error: %s", e)
        return {"error": f"Unexpected: {e}"}

def update_woo_product(site: Site, product_id: int, data: dict):
    return _request("PUT", site, f"products/{product_id}", data=data)
