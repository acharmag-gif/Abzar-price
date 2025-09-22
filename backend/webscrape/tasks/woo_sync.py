# webscrape/tasks/woo_sync.py
# -*- coding: utf-8 -*-
from __future__ import annotations
import requests
from celery import shared_task
from django.db import transaction
from webscrape.models import Site
from webscrape.services.woo_service import process_product_data


@shared_task(bind=True)
def sync_woocommerce_products(self, site_id: int):
    """
    همگام‌سازی تمام محصولات یک سایت ووکامرس به صورت پس‌زمینه.
    """

    site = Site.objects.filter(id=site_id).first()
    if not site:
        return {"ok": False, "error": "Site not found"}

    per_page = 50
    page = 1
    total_saved = 0
    all_errors = []

    url = f"{site.get_api_base_url()}/products"
    headers = {"User-Agent": "AbzarPriceBot/1.0"}

    while True:
        params = {
            "consumer_key": site.consumer_key,
            "consumer_secret": site.consumer_secret,
            "per_page": per_page,
            "page": page,
        }

        try:
            resp = requests.get(url, params=params, headers=headers, timeout=30)
            resp.raise_for_status()
            products = resp.json()
        except Exception as e:
            all_errors.append(str(e))
            break

        if not products:
            break

        with transaction.atomic():
            for prod_data in products:
                product = process_product_data(prod_data, site=site)
                if product:
                    product.save()
                    total_saved += 1

        # پیشرفت
        self.update_state(
            state="PROGRESS",
            meta={"page": page, "saved": total_saved},
        )

        if len(products) < per_page:
            break
        page += 1

    return {"ok": True, "total_saved": total_saved, "errors": all_errors}
