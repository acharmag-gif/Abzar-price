# -*- coding: utf-8 -*-
from __future__ import annotations
import requests
import json
from ..models import Site
import logging
from requests.exceptions import RequestException

logger = logging.getLogger(__name__)


def make_woo_request(method, site, endpoint, data=None):
    """
    ایجاد یک درخواست به ووکامرس با استفاده از متد و endpoint مشخص شده.
    این تابع از Query String Auth استفاده می‌کند و برای متدهای مختلف HTTP
    مانند GET, PUT, POST, DELETE, PATCH قابل استفاده است.
    """
    try:
        url = f"{site.get_api_base_url()}/{endpoint}"

        params = {
            "consumer_key": site.consumer_key,
            "consumer_secret": site.consumer_secret,
        }

        headers = {
            "User-Agent": "Mozilla/5.0",
            "Content-Type": "application/json",
        }

        response = requests.request(
            method,
            url,
            params=params,
            headers=headers,
            json=data,
            timeout=30,
        )

        response.raise_for_status()  # برای برگرداندن خطا برای کدهای وضعیت 4xx و 5xx

        return response.json()

    except requests.exceptions.HTTPError as http_err:
        logger.error(
            f"HTTP error occurred: {http_err} - Raw Response: {http_err.response.text}"
        )
        return {
            "error": f"خطا در ارتباط با ووکامرس: {http_err}",
            "raw_response": http_err.response.text,
        }
    except requests.exceptions.RequestException as req_err:
        logger.error(f"Request error occurred: {req_err}")
        return {"error": f"خطا در شبکه: {req_err}"}
    except json.JSONDecodeError as json_err:
        logger.error(f"JSON decode error: {json_err} - Raw Response: {response.text}")
        return {"error": "پاسخ از ووکامرس JSON معتبر نیست."}
    except Exception as e:
        logger.error(f"An unexpected error occurred: {e}")
        return {"error": f"خطای ناشناخته: {e}"}


def update_woo_product(site, product_id, data):
    """
    به‌روزرسانی یک محصول در ووکامرس با متد PUT
    """
    endpoint = f"products/{product_id}"
    return make_woo_request("PUT", site, endpoint, data=data)
