# -*- coding: utf-8 -*-
from __future__ import annotations
from celery import shared_task
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from django.db import transaction

from webscrape.models import Product, Site, CompanyPrice
from webscrape.services.product_price_service import update_and_sync_product_by_id


def _q0(v):
    if v is None or v == "":
        return None
    try:
        d = Decimal(str(v))
    except (InvalidOperation, ValueError):
        return None
    return d.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


@shared_task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    max_retries=3,
    queue="celery",
)
def bulk_update_products(self, product_ids, operation, extra_data=None):
    extra_data = extra_data or {}
    ok_count = 0
    errors = []
    results = []

    actor_user_id = extra_data.get("actor_user_id")

    # --- پیدا کردن سایت هدف ---
    site_id = extra_data.get("site_id")
    site = None
    if site_id:
        try:
            site = Site.objects.get(id=int(site_id))
        except Exception:
            return {
                "requested": len(product_ids),
                "success": 0,
                "failed": len(product_ids),
                "errors": [{"error": "site_id نامعتبر"}],
                "results": [],
                "operation": operation,
            }

    if site is None:
        try:
            site = Site.objects.get(is_reference=True)
        except Site.DoesNotExist:
            return {
                "requested": len(product_ids),
                "success": 0,
                "failed": len(product_ids),
                "errors": [{"error": "سایت مرجع موجود نیست"}],
                "results": [],
                "operation": operation,
            }

    # --- چک کردن اینکه محصولات واقعا متعلق به همین سایت باشند ---
    ref_ids = set(
        Product.objects.filter(site=site, id__in=product_ids).values_list(
            "id", flat=True
        )
    )
    blocked = [pid for pid in product_ids if pid not in ref_ids]

    # --- helper برای کپی شرکت ---
    def _find_source_company_price_by_sku(sku: str, from_site_id: int):
        if not sku:
            return None
        try:
            src = Product.objects.select_related("site").get(
                site_id=from_site_id, sku=sku
            )
        except Product.DoesNotExist:
            return None
        return (
            CompanyPrice.objects.filter(product=src)
            .order_by("-created_at")
            .values("id", "price", "is_available")
            .first()
        )

    # --- پردازش محصولات ---
    for pid in product_ids:
        if pid not in ref_ids:
            errors.append({"product_id": pid, "error": "متعلق به سایت انتخابی نیست"})
            continue

        try:
            p = Product.objects.select_related("site").get(id=pid, site=site)
        except Product.DoesNotExist:
            errors.append({"product_id": pid, "error": "محصول یافت نشد"})
            continue

        payload = {}
        try:
            if operation == "zero_company_price":
                last_cp = (
                    CompanyPrice.objects.filter(product=p)
                    .order_by("-created_at")
                    .first()
                )
                if last_cp:
                    last_cp.price = Decimal("0")
                    last_cp.save(update_fields=["price"])
                payload.update({"use_company_price": False})

            elif operation == "zero_discount":
                payload.update({"discount_percent": 0, "sale_price": None})

            elif operation == "read_from_company":
                payload.update({"use_company_price": True})

            elif operation == "make_instock":
                qty = extra_data.get("stock_quantity")
                try:
                    qty = int(qty) if qty is not None else (p.stock_quantity or 1)
                    if qty <= 0:
                        qty = 1
                except Exception:
                    qty = p.stock_quantity or 1
                payload.update({"stock_status": "instock", "stock_quantity": qty})

            elif operation == "make_outofstock":
                payload.update({"stock_status": "outofstock", "stock_quantity": 0})

            elif operation == "sync_woo":
                payload.update({})

            elif operation in ("increase_percent", "decrease_percent"):
                delta = _q0(extra_data.get("percent"))
                if delta is None:
                    raise ValueError("percent در extra_data الزامی است")
                current = p.discount_percent or Decimal("0")
                new_dp = current + (
                    delta if operation == "increase_percent" else -delta
                )
                payload.update({"discount_percent": new_dp})

            elif operation == "copy_company_price":
                from_site_id = int(extra_data.get("from_site_id") or 0)
                if not from_site_id:
                    raise ValueError("from_site_id الزامی است")
                src_cp = _find_source_company_price_by_sku(p.sku, from_site_id)
                if not src_cp or not src_cp.get("price"):
                    raise ValueError("قیمت شرکت در سایت مبدا یافت نشد")
                company_price_val = Decimal(str(src_cp["price"]))
                write_to = (extra_data.get("write_to") or "regular").lower()
                if write_to == "sale":
                    payload.update({"sale_price": company_price_val})
                else:
                    payload.update({"regular_price": company_price_val})
                if extra_data.get("set_use_company_price") is True:
                    payload.update({"use_company_price": True})

            else:
                raise ValueError("عملیات نامعتبر")

            with transaction.atomic():
                if payload:
                    res = update_and_sync_product_by_id(
                        product_id=p.id, data=payload, actor_user_id=actor_user_id
                    )
                    if not res.get("ok"):
                        errors.append(
                            {"product_id": pid, "error": res.get("error") or res}
                        )
                        continue
                ok_count += 1
                results.append({"product_id": pid, "ok": True})

        except Exception as e:
            errors.append({"product_id": pid, "error": str(e)})

    return {
        "requested": len(product_ids),
        "success": ok_count,
        "failed": len(errors),
        "blocked": blocked,
        "errors": errors,
        "results": results,
        "operation": operation,
    }
