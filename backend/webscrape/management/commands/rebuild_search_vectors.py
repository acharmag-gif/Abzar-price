# -*- coding: utf-8 -*-
from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db.models import Value, F
from django.contrib.postgres.search import SearchVector
from django.conf import settings

from webscrape.models import Product

class Command(BaseCommand):
    help = "Rebuild search_vector for all products"

    def add_arguments(self, parser):
        parser.add_argument("--config", default=getattr(settings, "FTS_CONFIG", "persian"))

    def handle(self, *args, **opts):
        config = opts["config"]
        total = 0
        qs = (
            Product.objects.select_related("brand")
            .prefetch_related("categories", "tags")
            .only("id", "name", "sku", "brand_id")
        )
        for p in qs.iterator(chunk_size=1000):
            brand_name = p.brand.name if getattr(p, "brand_id", None) else ""
            cat_names = " ".join(p.categories.values_list("name", flat=True))
            tag_names = " ".join(p.tags.values_list("name", flat=True))
            text = " ".join([p.name or "", p.sku or "", brand_name, cat_names, tag_names]).strip()
            Product.objects.filter(pk=p.pk).update(
                search_vector=SearchVector(Value(text), config=config)
            )
            total += 1
        self.stdout.write(self.style.SUCCESS(f"Rebuilt search_vector for {total} products (config={config})"))
