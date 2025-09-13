# -*- coding: utf-8 -*-
from __future__ import annotations

import logging
from typing import Any, Optional
from decimal import Decimal
from datetime import datetime

from django.db.models import Prefetch
from django.db import transaction
from django.utils import timezone
from django.db.models import Q
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from webscrape.models import (
    Product,
    PriceReviewLog,
    PartnerInventoryList,
    Site,
    SelectorConfig,
    PriceReviewCandidate,
)
from webscrape.serializers.price_review_serializers import (
    ProductWithCandidatesSerializer,
)
from webscrape.services.price_review_service import load_products_with_candidates

# update_and_sync_product_by_id kept for other views (not called inside GET)
from webscrape.services.update_product_service import update_and_sync_product_by_id

logger = logging.getLogger(__name__)


def _status_from_last_action(action: Optional[str]) -> str:
    if not action:
        return "pending"
    a = (action or "").lower()
    if a in ("sync_success", "approved", "approve"):
        return "approved"
    if a in ("rejected", "reject", "auto_rejected", "unapprove"):
        return "rejected"
    return "pending"


def _distinct_owners() -> list[dict[str, Any]]:
    owners = (
        PartnerInventoryList.objects.select_related("owner")
        .filter(is_active=True)
        .values("owner_id", "owner__username")
        .distinct()
    )
    return [
        {"user_id": r["owner_id"], "username": r["owner__username"]} for r in owners
    ]


def _sites_connected_active_with_price_selector() -> list[dict[str, Any]]:
    shop_names = set(SelectorConfig.objects.values_list("shop_name", flat=True))
    results = []
    for s in (
        Site.objects.filter(is_active=True)
        .exclude(domain__icontains="torob")
        .order_by("name")
    ):
        results.append(
            {
                "id": s.id,
                "name": s.name,
                "domain": getattr(s, "domain", ""),
                "has_selector_config": s.name in shop_names,
            }
        )
    return results


# --- Simple stub for rule profiles (prevents ImportError) ---
class PriceReviewRuleProfilesAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        # مثال: بازگرداندن پروفایل‌های ساده؛ اگر در سرویس دیگری دارید، آن را صدا بزنید
        profiles = [
            {"key": "balanced", "title": "Balanced"},
            {"key": "aggressive", "title": "Aggressive"},
            {"key": "conservative", "title": "Conservative"},
        ]
        return Response({"profiles": profiles}, status=200)


class PriceReviewSyncStatusAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        # می‌توانید منطق واقعی را اینجا اضافه کنید؛ فعلاً یک stub
        return Response({"ok": True, "status": "idle"}, status=200)


class PriceReviewProductsAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        """
        توجه مهم: این GET دیگر عملیات نوشتن یا سینک انجام نمیدهد.
        فقط نتایج را محاسبه می‌کند و در صورت نیاز IDs را برای تسک پس‌زمینه enqueue می‌کند.
        """
        q = (request.query_params.get("q") or "").strip()
        profile_key = request.query_params.get("profile") or "balanced"
        limit = max(min(int(request.query_params.get("limit") or 50), 100), 1)
        page = max(int(request.query_params.get("page") or 1), 1)
        status_filter = (request.query_params.get("status") or "pending").lower()
        brand_id = request.query_params.get("brand_id")
        category_id = request.query_params.get("category_id")
        site_id = request.query_params.get("site_id")
        coworker_user_id = request.query_params.get("coworker_user_id")
        has_scraper = request.query_params.get("has_scraper")
        has_coworker = request.query_params.get("has_coworker")

        important_sites = set(
            SelectorConfig.objects.values_list("shop_name", flat=True)
        )

        logs_prefetch = Prefetch(
            "price_review_logs",
            queryset=PriceReviewLog.objects.order_by("-created_at").only(
                "product_id",
                "action",
                "created_at",
                "source",
                "source_ref",
                "final_price",
                "base_price",
                "adjustment_percent",
            ),
            to_attr="latest_log",
        )
        candidates_prefetch = Prefetch(
            "candidates",
            queryset=PriceReviewCandidate.objects.order_by("-created_at").only(
                "product_id",
                "source",
                "source_ref",
                "base_price",
                "final_price",
                "adjustment_percent",
                "status",
                "created_at",
                "decided_at",
                "decided_by",
            ),
            to_attr="candidate_list",
        )
        qs = Product.objects.select_related("brand", "site").prefetch_related(
            logs_prefetch, candidates_prefetch
        )
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(sku__icontains=q))
        if brand_id:
            qs = qs.filter(brand_id=int(brand_id))
        if category_id:
            qs = qs.filter(categories__id=int(category_id))
        if site_id:
            qs = qs.filter(site_id=int(site_id))

        qs = qs.filter(status__in=["publish", "draft"]).distinct()

        total = qs.count()
        start = (page - 1) * limit
        end = start + limit
        products = qs.order_by("-updated_at")[start:end]

        try:
            raw_rows = load_products_with_candidates(
                products,
                profile_key=profile_key,
                source=None,
                skip_products_without_candidates=False,
            )
        except Exception as e:
            logger.exception("Failed to load candidates")
            return Response({"detail": "Failed to load candidates"}, status=500)

        results: list[dict[str, Any]] = []
        # جمع‌آوری product ids که نیاز به null کردن قیمت و سینک دارند
        to_null_product_ids: list[int] = []

        # دقت: دیگر در این حلقه تغییر در دیتابیس یا سینک انجام نمی‌شود
        for row in raw_rows:
            p: Product = row["product"]
            cand_list = row.get("candidates") or []

            if not cand_list:
                continue

            if has_scraper in ("1", "true") and not any(
                c.get("source") == "scraper" for c in cand_list
            ):
                continue
            if has_coworker in ("1", "true") and not any(
                c.get("source") == "coworker" for c in cand_list
            ):
                continue

            if coworker_user_id:
                uid = int(coworker_user_id)
                if not any(
                    (c.get("source") == "coworker")
                    and (c.get("extra", {}).get("owner_id") == uid)
                    for c in cand_list
                ):
                    continue

            candidate_records = getattr(p, "candidate_list", [])
            candidate_status_map = {
                (c.source, c.source_ref or ""): c.status for c in candidate_records
            }

            for c in cand_list:
                source = c.get("source", "")
                source_ref = str(c.get("source_ref") or "")
                c["status"] = candidate_status_map.get((source, source_ref), "pending")
                c["decided_at"] = next(
                    (
                        cr.decided_at.isoformat()
                        for cr in candidate_records
                        if cr.source == source and cr.source_ref == source_ref
                    ),
                    None,
                )

            latest_logs = getattr(p, "latest_log", [])
            last_log = latest_logs[0] if latest_logs else None
            if last_log:
                st = _status_from_last_action(last_log.action)
                # چک می‌کنیم کاندید جدید بعد از آخرین لاگ وجود دارد یا نه
                try:
                    has_new_candidate = any(
                        c.get("extra", {}).get("created_at")
                        and isinstance(c["extra"]["created_at"], str)
                        and datetime.fromisoformat(c["extra"]["created_at"])
                        > last_log.created_at
                        for c in cand_list
                    )
                except Exception:
                    has_new_candidate = False
                if has_new_candidate:
                    st = "pending"
            else:
                st = "pending"

            approved_candidate = None
            if last_log and st == "approved":
                for idx, c in enumerate(cand_list):
                    log_source = last_log.source or ""
                    og_ref = str(last_log.source_ref or "")
                    cand_source = c.get("source", "") or ""
                    cand_ref = str(c.get("source_ref", "") or "")
                    if log_source == cand_source and og_ref == cand_ref:
                        approved_candidate = {"index": idx, **c}
                        break
                    elif last_log.final_price and Decimal(
                        str(last_log.final_price)
                    ) == Decimal(str(c["final_price"])):
                        approved_candidate = {"index": idx, **c}
                        break

            if status_filter != "all" and st != status_filter:
                continue

            # برای نمایش: اگر pending/rejected -> قیمت نمایش داده شده null است،
            # اما تغییر در DB انجام نمی‌شود. IDs را برای تسک پس‌زمینه جمع می‌کنیم.
            if st in ("pending", "rejected"):
                display_price = None
                to_null_product_ids.append(p.id)
            else:
                display_price = p.price

            site_name = getattr(p.site, "name", "") if p.site else ""
            is_important = site_name in important_sites

            results.append(
                {
                    "product": {
                        "id": p.id,
                        "name": p.name,
                        "price": display_price,
                        "image_url": getattr(p, "image_url", "") or "",
                        "site_id": p.site_id,
                        "site_name": site_name,
                        "brand_id": p.brand_id,
                        "important_for_us": is_important,
                    },
                    "candidates": cand_list,
                    "suggested_order": row.get("suggested_order"),
                    "review_status": st,
                    "approved_candidate": approved_candidate,
                }
            )

        # حالا اگر آیتمی نیاز به null و سینک دارد، آن‌ها را enqueue می‌کنیم (outside request)
        if to_null_product_ids:
            try:
                # enqueue background task (Celery)
                from webscrape.tasks.price_review_tasks import (
                    null_and_sync_products_bulk,
                )

                # فراخوانی delay صرفاً وقتی celery فعال باشد
                null_and_sync_products_bulk.delay(to_null_product_ids, request.user.id)
            except Exception:
                logger.exception("Failed to enqueue null_and_sync_products_bulk task")

        return Response(
            {"count": total, "page": page, "limit": limit, "results": results},
            status=200,
        )


class PriceReviewApproveAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        body = request.data
        candidate = body.get("candidate", {}) or {}
        source = (candidate.get("source") or "").strip()
        source_ref = (candidate.get("source_ref") or "").strip() or None

        base_price = Decimal(
            str(candidate.get("base_price") or candidate.get("final_price") or 0)
        )
        extra_percent = Decimal(str(body.get("extra_percent") or 0))
        # sync_to_site may be present, but we will always enqueue sync on server-side too.

        final_price = int(
            (base_price * (Decimal("1") + (extra_percent / Decimal("100")))).quantize(
                Decimal("1")
            )
        )

        task_id = None
        log_id = None

        with transaction.atomic():
            try:
                p = Product.objects.select_for_update().get(id=product_id)
            except Product.DoesNotExist:
                return Response({"detail": "Product not found"}, status=404)

            candidate_obj, created = PriceReviewCandidate.objects.get_or_create(
                product_id=product_id,
                source=source,
                source_ref=source_ref,
                defaults={
                    "base_price": int(base_price),
                    "final_price": final_price,
                    "adjustment_percent": float(extra_percent),
                    "status": "approved",
                    "decided_by": request.user,
                    "decided_at": timezone.now(),
                },
            )
            if not created:
                candidate_obj.status = "approved"
                candidate_obj.base_price = int(base_price)
                candidate_obj.final_price = final_price
                candidate_obj.adjustment_percent = float(extra_percent)
                candidate_obj.decided_by = request.user
                candidate_obj.decided_at = timezone.now()
                candidate_obj.save()

            # update product price fields
            p.use_company_price = (
                False
                if hasattr(p, "use_company_price")
                else getattr(p, "use_company_price", False)
            )
            p.regular_price = final_price
            p.sale_price = (
                None if hasattr(p, "sale_price") else getattr(p, "sale_price", None)
            )
            p.discount_percent = (
                None
                if hasattr(p, "discount_percent")
                else getattr(p, "discount_percent", None)
            )
            p.price = final_price
            p.save()

            # inventory logic based on source
            try:
                if source == "scraper":
                    if hasattr(p, "stock"):
                        p.stock = 1
                        p.save(update_fields=["stock"])
                    elif hasattr(p, "is_in_stock"):
                        p.is_in_stock = True
                        p.save(update_fields=["is_in_stock"])
                elif source == "coworker":
                    try:
                        list_id = int(source_ref) if source_ref else None
                        if list_id:
                            pi = (
                                PartnerInventoryItem.objects.filter(list_id=list_id)
                                .order_by("-updated_at")
                                .select_related("list", "list__owner")
                                .first()
                            )
                            if not pi:
                                transaction.set_rollback(True)
                                return Response(
                                    {"detail": "Coworker inventory item not found"},
                                    status=400,
                                )
                            if not getattr(pi, "is_available", True):
                                transaction.set_rollback(True)
                                return Response(
                                    {"detail": "Coworker inventory not available"},
                                    status=400,
                                )
                            if hasattr(p, "stock"):
                                p.stock = int(getattr(pi, "quantity", 1) or 1)
                            if hasattr(p, "is_in_stock"):
                                p.is_in_stock = bool(getattr(pi, "is_available", True))
                            p.save(
                                update_fields=[
                                    f for f in ("stock", "is_in_stock") if hasattr(p, f)
                                ]
                            )
                    except ValueError:
                        logger.exception(
                            "Invalid source_ref for coworker: %s", source_ref
                        )
            except Exception:
                logger.exception(
                    "Failed to set inventory after approval for product %s", p.id
                )

            # create approve log
            log = PriceReviewLog.objects.create(
                product=p,
                action="approve",
                actor=request.user,
                source=source,
                source_ref=source_ref,
                base_price=int(base_price),
                adjustment_percent=float(extra_percent),
                final_price=final_price,
            )
            log_id = log.id

            # always enqueue apply_and_sync_price to keep WP in sync
            def _enqueue():
                try:
                    from webscrape.tasks.price_review_tasks import apply_and_sync_price

                    task = apply_and_sync_price.delay(
                        p.id, final_price, request.user.id, log.id
                    )
                    nonlocal task_id
                    task_id = task.id
                except Exception:
                    logger.exception(
                        "Failed to enqueue apply_and_sync_price for product %s", p.id
                    )

            transaction.on_commit(_enqueue)

        if task_id:
            PriceReviewLog.objects.create(
                product_id=product_id,
                action="sync_start",
                actor=request.user,
                task_id=task_id,
            )

        return Response(
            {
                "ok": True,
                "product_id": product_id,
                "final_price": final_price,
                "task_id": task_id,
                "log_id": log_id,
            },
            status=200,
        )


class PriceReviewRejectAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        body = request.data
        source = (body.get("source") or "").strip()
        source_ref = (body.get("source_ref") or "").strip() or None

        with transaction.atomic():
            try:
                product = Product.objects.select_for_update().get(id=product_id)
            except Product.DoesNotExist:
                return Response({"detail": "Product not found"}, status=404)

            candidate_obj, created = PriceReviewCandidate.objects.get_or_create(
                product_id=product_id,
                source=source,
                source_ref=source_ref,
                defaults={
                    "base_price": 0,
                    "final_price": 0,
                    "adjustment_percent": 0,
                    "status": "rejected",
                    "decided_by": request.user,
                    "decided_at": timezone.now(),
                },
            )
            if not created:
                candidate_obj.status = "rejected"
                candidate_obj.decided_by = request.user
                candidate_obj.decided_at = timezone.now()
                candidate_obj.save()

            # تنظیم تمام فیلدهای قیمت به null در DB
            product.price = None
            product.regular_price = None
            product.sale_price = None
            product.discount_percent = None
            product.save()

            # لاگ برای رد
            PriceReviewLog.objects.create(
                product=product,
                action="rejected",
                actor=request.user,
                source=source,
                source_ref=source_ref,
                final_price=None,
            )

            # سینک با ووکامرس در پس‌زمینه
            def _enqueue():
                from webscrape.tasks.price_review_tasks import apply_and_sync_price

                task = apply_and_sync_price.delay(
                    product.id, None, request.user.id, None
                )
                PriceReviewLog.objects.create(
                    product_id=product_id,
                    action="sync_start",
                    actor=request.user,
                    task_id=task.id,
                )

            transaction.on_commit(_enqueue)

        return Response({"ok": True}, status=200)


class PriceReviewApprovedListAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _jalali_to_range(self, jdate: str, end_of_day: bool = False):
        import jdatetime

        y, m, d = [int(x) for x in jdate.replace("-", "/").split("/")[:3]]
        g = jdatetime.date(y, m, d).togregorian()
        if end_of_day:
            dt = timezone.make_aware(datetime(g.year, g.month, g.day, 23, 59, 59))
        else:
            dt = timezone.make_aware(datetime(g.year, g.month, g.day, 0, 0, 0))
        return dt

    def get(self, request):
        from webscrape.serializers.price_review_serializers import ProductLiteSerializer

        q = (request.query_params.get("q") or "").strip()
        brand_id = request.query_params.get("brand_id")
        category_id = request.query_params.get("category_id")
        source = (request.query_params.get("source") or "").lower()
        coworker_user_id = request.query_params.get("coworker_user_id")
        uid = int(coworker_user_id) if coworker_user_id else None

        j_from = request.query_params.get("j_from")
        j_to = request.query_params.get("j_to")

        limit = max(min(int(request.query_params.get("limit") or 20), 100), 1)
        page = max(int(request.query_params.get("page") or 1), 1)

        logs = PriceReviewLog.objects.filter(action="approve").select_related(
            "product__brand", "product__site"
        )
        if q:
            logs = logs.filter(product__name__icontains=q)
        if brand_id:
            logs = logs.filter(product__brand_id=brand_id)
        if category_id:
            logs = logs.filter(product__categories__id=category_id)
        if source in ("coworker", "scraper"):
            logs = logs.filter(source=source)
        if uid:
            logs = logs.filter(source="coworker")
            list_ids = PartnerInventoryList.objects.filter(owner_id=uid).values_list(
                "id", flat=True
            )
            logs = logs.filter(source_ref__in=[str(x) for x in list_ids])
        if j_from:
            logs = logs.filter(
                created_at__gte=self._jalali_to_range(j_from, end_of_day=False)
            )
        if j_to:
            logs = logs.filter(
                created_at__lte=self._jalali_to_range(j_to, end_of_day=True)
            )

        logs = logs.order_by("-created_at").distinct()

        total = logs.count()
        start = (page - 1) * limit
        end = start + limit
        page_logs = list(logs[start:end])

        results = []
        for lg in page_logs:
            p = lg.product
            coworker = None
            if lg.source == "coworker" and lg.source_ref:
                try:
                    lst = PartnerInventoryList.objects.select_related("owner").get(
                        id=int(lg.source_ref)
                    )
                    coworker = {
                        "user_id": lst.owner_id,
                        "username": lst.owner.username,
                        "list_id": lst.id,
                        "title": lst.title,
                    }
                except Exception:
                    coworker = None

            results.append(
                {
                    "approved_at": lg.created_at.isoformat(),
                    "final_price": int(lg.final_price or 0),
                    "source": lg.source,
                    "coworker": coworker,
                    "product": ProductLiteSerializer(p).data,
                    "site_name": getattr(p.site, "name", "") if p.site_id else "",
                }
            )

        return Response(
            {"count": total, "page": page, "limit": limit, "results": results},
            status=200,
        )


class PriceReviewCoworkersAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        distinct = (request.query_params.get("distinct") or "").lower() in (
            "1",
            "true",
            "yes",
        )
        if distinct:
            return Response(_distinct_owners(), status=200)

        lists = PartnerInventoryList.objects.select_related("owner").filter(
            is_active=True
        )
        payload = [
            {
                "user_id": lst.owner_id,
                "username": lst.owner.username,
                "list_id": lst.id,
                "title": lst.title,
            }
            for lst in lists
        ]
        return Response(payload, status=200)


class PriceReviewSitesAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(_sites_connected_active_with_price_selector(), status=200)


class PriceReviewCandidateListAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        product_id = request.query_params.get("product_id")
        status_filter = (request.query_params.get("status") or "all").lower()

        qs = PriceReviewCandidate.objects.select_related("product")
        if product_id:
            qs = qs.filter(product_id=int(product_id))
        if status_filter in ("pending", "approved", "rejected"):
            qs = qs.filter(status=status_filter)

        results = []
        for c in qs.order_by("-created_at"):
            results.append(
                {
                    "id": c.id,
                    "product_id": c.product_id,
                    "product_name": c.product.name if c.product else "",
                    "source": c.source,
                    "source_ref": c.source_ref,
                    "base_price": float(c.base_price),
                    "final_price": float(c.final_price),
                    "adjustment_percent": float(c.adjustment_percent),
                    "status": c.status,
                    "created_at": c.created_at.isoformat(),
                    "decided_by": c.decided_by.username if c.decided_by else None,
                    "decided_at": c.decided_at.isoformat() if c.decided_at else None,
                }
            )

        return Response({"count": qs.count(), "results": results}, status=200)


class PriceReviewCandidateApproveAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id):
        candidate_data = request.data.get("candidate")
        extra_percent = Decimal(str(request.data.get("extra_percent", 0)))
        try:
            candidate = PriceReviewCandidate.objects.select_for_update().get(
                product_id=product_id,
                source=candidate_data["source"],
                source_ref=candidate_data.get("source_ref"),
            )
        except PriceReviewCandidate.DoesNotExist:
            return Response({"detail": "Candidate not found"}, status=404)

        if candidate.status == "approved":
            return Response({"detail": "Already approved"}, status=400)

        with transaction.atomic():
            candidate.status = "approved"
            candidate.decided_by = request.user
            candidate.decided_at = timezone.now()
            candidate.save()

            product = candidate.product
            final_price_decimal = Decimal(str(candidate.final_price)) * (
                Decimal("1") + extra_percent / Decimal("100")
            )
            # تبدیل به int (یا quantize مناسب) — اینجا با integer ساده ذخیره می‌کنیم
            final_price = int(final_price_decimal.quantize(Decimal("1")))
            product.price = final_price
            product.regular_price = final_price
            product.sale_price = None
            product.discount_percent = None
            product.save()

        return Response(
            {"ok": True, "candidate_id": candidate.id, "final_price": product.price}
        )


class PriceReviewCandidateRejectAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id):
        candidate_data = request.data
        try:
            candidate = PriceReviewCandidate.objects.select_for_update().get(
                product_id=product_id,
                source=candidate_data["source"],
                source_ref=candidate_data.get("source_ref"),
            )
        except PriceReviewCandidate.DoesNotExist:
            return Response({"detail": "Candidate not found"}, status=404)

        candidate.status = "rejected"
        candidate.decided_by = request.user
        candidate.decided_at = timezone.now()
        candidate.save()

        return Response({"ok": True, "candidate_id": candidate.id})
