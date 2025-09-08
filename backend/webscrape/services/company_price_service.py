# -*- coding: utf-8 -*-
# webscrape/services/company_price_service.py
from __future__ import annotations

from django.db import transaction
from decimal import Decimal
from ..models import CompanyPrice, Product


def upsert_company_price(
    *,
    product: Product | None,
    price,
    carton_count=None,
    is_available=None,
    record_id=None
) -> CompanyPrice:
    """
    ساخت/آپدیت CompanyPrice. اگر record_id داده شود، هر فیلدی که None باشد دست‌نخورده می‌ماند.
    """
    with transaction.atomic():
        if record_id:
            cp = CompanyPrice.objects.select_for_update().get(id=record_id)

            update_fields: list[str] = []

            if product is not None:
                cp.product = product
                update_fields.append("product")

            if price is not None:
                try:
                    price_dec = Decimal(str(price)).quantize(Decimal("1"))
                except Exception:
                    raise ValueError("قیمت نامعتبر است.")
                cp.price = price_dec
                update_fields.append("price")

            if carton_count is not None and carton_count != "":
                try:
                    cval = int(carton_count)
                except Exception:
                    raise ValueError("تعداد کارتن نامعتبر است.")
                if cval < 0:
                    raise ValueError("تعداد کارتن باید صفر یا مثبت باشد.")
                cp.carton_count = cval
                update_fields.append("carton_count")

            if is_available is not None:
                cp.is_available = bool(is_available)
                update_fields.append("is_available")

            if update_fields:
                cp.save(update_fields=update_fields)
            return cp

        # create
        if price is None:
            raise ValueError("قیمت الزامی است.")
        try:
            price_dec = Decimal(str(price)).quantize(Decimal("1"))
        except Exception:
            raise ValueError("قیمت نامعتبر است.")

        cval = 0
        if carton_count not in (None, ""):
            try:
                cval = int(carton_count)
            except Exception:
                raise ValueError("تعداد کارتن نامعتبر است.")
            if cval < 0:
                raise ValueError("تعداد کارتن باید صفر یا مثبت باشد.")

        return CompanyPrice.objects.create(
            product=product,
            price=price_dec,
            carton_count=cval,
            is_available=bool(is_available) if is_available is not None else None,
        )
