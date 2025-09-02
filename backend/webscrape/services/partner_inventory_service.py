# -*- coding: utf-8 -*-
from __future__ import annotations
from decimal import Decimal
from webscrape.models import PartnerInventoryItem

def apply_company_price(item: PartnerInventoryItem, discount_percent: Decimal | None = None) -> PartnerInventoryItem:
    item.apply_company_price(discount_percent)
    item.save(update_fields=["regular_price", "sale_price", "discount_percent", "price", "updated_at"])
    return item
