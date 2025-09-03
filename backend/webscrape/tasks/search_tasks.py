# -*- coding: utf-8 -*-
from celery import shared_task
from django.contrib.postgres.search import SearchVector
from django.db import transaction
from django.db.models import Value
from webscrape.models import Product, Brand

@shared_task(name="webscrape.tasks.search.rebuild_product_search_vector")
def rebuild_product_search_vector(product_id: int):
    p = Product.objects.filter(pk=product_id).first()
    if not p:
        return {"ok": False, "error": "product not found", "product_id": product_id}

    name = p.name or ""
    sku = p.sku or ""
    if p.brand_id and (not getattr(p, "brand", None)):
        brand_name = Brand.objects.filter(pk=p.brand_id).values_list("name", flat=True).first() or ""
    else:
        brand_name = (p.brand.name if p.brand else "") or ""

    cat_names = " ".join(p.categories.values_list("name", flat=True))
    tag_names = " ".join(p.tags.values_list("name", flat=True))
    text = " ".join([name, sku, brand_name, cat_names, tag_names]).strip()

    def do_update():
        Product.objects.filter(pk=p.pk).update(
            search_vector=SearchVector(Value(text), config="persian")
        )

    try:
        transaction.on_commit(do_update)
    except Exception:
        do_update()

    return {"ok": True, "product_id": product_id}
