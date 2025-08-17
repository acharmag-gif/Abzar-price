from decimal import Decimal
from django.db import transaction
from django.core.exceptions import PermissionDenied, ValidationError
from vendor_prices.models import PriceList, PriceListItem, VendorSelectedProduct
from webscrape.models import ReferenceProduct

def _to_decimal(val):
    if val is None or val == "":
        return None
    try:
        return Decimal(str(val))
    except Exception:
        return None

class PriceListService:
    @staticmethod
    @transaction.atomic
    def upsert_pricelist(user, items, target_vendor=None):
        """
        فقط create/update می‌کند؛ حذف انجام نمی‌دهد.
        """
        vendor = target_vendor or user
        if getattr(user, "role", None) == "vendor" and vendor != user:
            raise PermissionDenied("اجازه ندارید")

        allowed_ids = set(
            VendorSelectedProduct.objects.filter(vendor=vendor).values_list("reference_product_id", flat=True)
        )

        pl, _ = PriceList.objects.get_or_create(vendor=vendor)

        created_batch = []
        save_batch = []

        for it in items or []:
            raw_rp_id = it.get("reference_product_id")
            try:
                rp_id = int(raw_rp_id)
            except Exception:
                raise ValidationError({"reference_product_id": f"'{raw_rp_id}' نامعتبر"})

            if rp_id not in allowed_ids:
                # فقط برای انتخاب‌های مجاز وندور
                continue

            has_price = "price" in it
            has_disc  = "discount_percent" in it
            has_fp    = "final_price" in it
            has_act   = "is_active" in it
            has_exp   = "expires_at" in it

            price = _to_decimal(it.get("price"))
            disc  = _to_decimal(it.get("discount_percent"))
            fp_in = it.get("final_price")
            is_active  = bool(it.get("is_active", True)) if has_act else None
            expires_at = it.get("expires_at") if has_exp else None

            try:
                obj = PriceListItem.objects.select_related("price_list").get(
                    price_list=pl, reference_product_id=rp_id
                )
                is_new = False
            except PriceListItem.DoesNotExist:
                obj = None
                is_new = True

            if is_new:
                if price is None or price < 0:
                    raise ValidationError({"items": f"price نامعتبر برای reference_product_id={rp_id}"})
                d = Decimal("0") if (disc is None) else disc
                if d < 0 or d > 100:
                    raise ValidationError({"items": f"discount_percent باید بین 0..100 باشد (rp_id={rp_id})"})
                if is_active is None:
                    is_active = True

                obj = PriceListItem(
                    price_list=pl,
                    reference_product=ReferenceProduct(id=rp_id),
                    price=price,
                    discount_percent=d,
                    final_price=(None if (has_fp and fp_in is None) else _to_decimal(fp_in)),
                    is_active=is_active,
                    expires_at=(expires_at or None),
                )
                created_batch.append(obj)
            else:
                if has_price:
                    if price is None or price < 0:
                        raise ValidationError({"items": f"price نامعتبر برای reference_product_id={rp_id}"})
                    obj.price = price

                if has_disc:
                    d = Decimal("0") if (disc is None) else disc
                    if d < 0 or d > 100:
                        raise ValidationError({"items": f"discount_percent باید بین 0..100 باشد (rp_id={rp_id})"})
                    obj.discount_percent = d

                if has_fp:
                    obj.final_price = None if fp_in is None else _to_decimal(fp_in)

                if has_act:
                    obj.is_active = bool(is_active)

                if has_exp:
                    obj.expires_at = (expires_at or None)

                save_batch.append(obj)

        if created_batch:
            PriceListItem.objects.bulk_create(created_batch, ignore_conflicts=True)
        for o in save_batch:
            o.save()

        return pl

    @staticmethod
    @transaction.atomic
    def sync_pricelist(user, items, target_vendor=None):
        """
        «سینک کامل»:
        - آیتم‌هایی که در payload نیستند، حذف می‌شوند.
        - آیتم‌های جدید ایجاد می‌شوند.
        - آیتم‌های موجود آپدیت می‌شوند.
        - فقط روی reference_product_id های انتخاب‌شده برای vendor اعمال می‌شود.
        """
        vendor = target_vendor or user
        if getattr(user, "role", None) == "vendor" and vendor != user:
            raise PermissionDenied("اجازه ندارید")

        allowed_ids = set(
            VendorSelectedProduct.objects.filter(vendor=vendor).values_list("reference_product_id", flat=True)
        )

        # ورودی‌ها را نرمال کن و فیلتر به allowed_ids
        desired_ids = set()
        normalized = []
        for it in items or []:
            it = dict(it or {})
            raw_rp_id = it.get("reference_product_id")
            try:
                rp_id = int(raw_rp_id)
            except Exception:
                raise ValidationError({"reference_product_id": f"'{raw_rp_id}' نامعتبر"})
            if rp_id not in allowed_ids:
                # فقط مجازها
                continue
            desired_ids.add(rp_id)
            normalized.append(it)

        pl, _ = PriceList.objects.get_or_create(vendor=vendor)

        # آیتم‌های فعلی این لیست
        current = list(
            PriceListItem.objects.filter(price_list=pl).values_list("reference_product_id", flat=True)
        )
        current_ids = set(int(x) for x in current)

        to_remove = current_ids - desired_ids
        if to_remove:
            PriceListItem.objects.filter(price_list=pl, reference_product_id__in=to_remove).delete()

        # برای باقی مانده‌ها create/update مثل upsert
        return PriceListService.upsert_pricelist(user, normalized, target_vendor=vendor)
