# webscrape/controllers/price_review_controller.py
# -*- coding: utf-8 -*-
from __future__ import annotations

from typing import Any, Optional
from decimal import Decimal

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
)
from webscrape.serializers.price_review_serializers import (
    ProductWithCandidatesSerializer,
)
from webscrape.services.price_review_service import load_products_with_candidates
from webscrape.tasks.price_review_tasks import apply_and_sync_price


# ------------------------- helpers -------------------------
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
    return [{"user_id": r["owner_id"], "username": r["owner__username"]} for r in owners]


def _sites_connected_active_with_price_selector() -> list[dict[str, Any]]:
    """
    فقط سایت‌هایی که:
      - active هستند
      - connected هستند (اگر فیلد is_connected وجود داشته باشد)
      - ترب نیستند
      - «سلکتور قیمت» دارند (روی یکی از رابطه‌های selector_configs / selectors و یکی از فیلدهای رایج price)
    """
    qs = Site.objects.all()

    # active
    if hasattr(Site, "is_active"):
        qs = qs.filter(is_active=True)

    # connected (اگر در مدل باشد)
    if hasattr(Site, "is_connected"):
        qs = qs.filter(is_connected=True)

    # حذف ترب
    if hasattr(Site, "domain"):
        qs = qs.exclude(domain__icontains="torob")

    # وجود relation سلکتورها
    price_q = Q()
    has_any_selector_rel = False

    # حالت 1: selector_configs
    try:
        # فیلدهای رایج برای قیمت
        price_q |= Q(selector_configs__price_selector__isnull=False) & ~Q(
            selector_configs__price_selector=""
        )
        price_q |= Q(selector_configs__special_price_selector__isnull=False) & ~Q(
            selector_configs__special_price_selector=""
        )
        price_q |= Q(selector_configs__sale_price_selector__isnull=False) & ~Q(
            selector_configs__sale_price_selector=""
        )
        has_any_selector_rel = True
    except Exception:
        pass

    # حالت 2: selectors
    try:
        price_q |= Q(selectors__price_selector__isnull=False) & ~Q(
            selectors__price_selector=""
        )
        price_q |= Q(selectors__special_price_selector__isnull=False) & ~Q(
            selectors__special_price_selector=""
        )
        price_q |= Q(selectors__sale_price_selector__isnull=False) & ~Q(
            selectors__sale_price_selector=""
        )
        has_any_selector_rel = True
    except Exception:
        pass

    if has_any_selector_rel:
        qs = qs.filter(price_q).distinct()

    qs = qs.order_by("name")

    return [{"id": s.id, "name": s.name, "domain": getattr(s, "domain", "")} for s in qs]


# --------------------------- APIs ---------------------------
class PriceReviewRuleProfilesAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from webscrape.services.rule_profiles import PROFILES
        data = [{"key": p.key, "title": p.title, "description": p.description} for p in PROFILES]
        return Response(data, status=200)


class PriceReviewSyncStatusAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        task_id = request.query_params.get("task_id")
        if not task_id:
            return Response({"detail": "task_id is required"}, status=400)
        from celery.result import AsyncResult
        res = AsyncResult(task_id)
        return Response(
            {"task_id": task_id, "state": res.state, "ready": res.ready(), "successful": res.successful()},
            status=200,
        )


class PriceReviewProductsAPIView(APIView):
    """
    فهرست اصلی با فیلترها:
      q, profile, page, limit
      status: pending|approved|rejected|all
      brand_id, category_id, site_id
      coworker_user_id
      has_scraper(1/true), has_coworker(1/true)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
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

        qs = Product.objects.all().select_related("brand", "reference", "site")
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

        raw_rows = load_products_with_candidates(
            products,
            profile_key=profile_key,
            source=None,
            brand_id=int(brand_id) if brand_id else None,
            category_ids=[int(category_id)] if category_id else None,
            site_id=int(site_id) if site_id else None,
            skip_products_without_candidates=False,
        )

        product_ids = [row["product"].id for row in raw_rows]
        last_logs = (
            PriceReviewLog.objects.filter(product_id__in=product_ids)
            .order_by("product_id", "-created_at")
            .values("product_id", "action")
        )
        last_by_product: dict[int, str] = {}
        for r in last_logs:
            pid = r["product_id"]
            if pid not in last_by_product:
                last_by_product[pid] = r["action"] or ""

        results: list[dict[str, Any]] = []
        for row in raw_rows:
            p: Product = row["product"]
            cand_list = row.get("candidates") or []
            if not cand_list:
                continue

            if has_scraper in ("true", "1") and not any(c.get("source") == "scraper" for c in cand_list):
                continue
            if has_coworker in ("true", "1") and not any(c.get("source") == "coworker" for c in cand_list):
                continue

            if coworker_user_id:
                uid = int(coworker_user_id)
                if not any((c.get("source") == "coworker") and (c.get("extra", {}).get("owner_id") == uid) for c in cand_list):
                    continue

            st = _status_from_last_action(last_by_product.get(p.id))
            if status_filter != "all" and st != status_filter:
                continue

            results.append({
                "product": {
                    "id": p.id,
                    "name": p.name,
                    "price": p.price or p.regular_price or 0,
                    "image_url": getattr(p, "image_url", "") or "",
                    "site_id": p.site_id,
                    "site_name": getattr(p.site, "name", "") if p.site_id else "",
                    "brand_id": p.brand_id,
                },
                "candidates": cand_list,
                "suggested_order": row["suggested_order"],
                "review_status": st,
            })

        return Response({"count": total, "page": page, "limit": limit, "results": results}, status=200)


class PriceReviewApproveAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        body = request.data
        source = (body.get("source") or "").strip()
        source_ref = (body.get("source_ref") or "").strip() or None
        base_price = int(body.get("base_price") or 0)
        extra_percent = Decimal(str(body.get("extra_percent") or 0))
        sync_to_site = bool(body.get("sync_to_site") or False)

        final_price = int(Decimal(base_price) * (Decimal("1") + (extra_percent / Decimal("100"))))

        task_id = None
        log_id = None

        with transaction.atomic():
            try:
                p = Product.objects.select_for_update().get(id=product_id)
            except Product.DoesNotExist:
                return Response({"detail": "Product not found"}, status=404)

            p.use_company_price = False
            p.regular_price = final_price
            p.sale_price = None
            p.discount_percent = Decimal("0.00")
            p.save()

            log = PriceReviewLog.objects.create(
                product=p,
                action="approve",
                actor=request.user,
                source=source,
                source_ref=source_ref,
                base_price=base_price,
                adjustment_percent=extra_percent,
                final_price=final_price,
            )
            log_id = log.id

            if sync_to_site:
                def _enqueue():
                    task = apply_and_sync_price.delay(p.id, final_price, request.user.id, log.id)
                    nonlocal task_id
                    task_id = task.id
                transaction.on_commit(_enqueue)

        if task_id:
            PriceReviewLog.objects.create(
                product_id=product_id,
                action="sync_start",
                actor=request.user,
                task_id=task_id,
            )

        return Response({"ok": True, "product_id": product_id, "final_price": final_price, "task_id": task_id, "log_id": log_id}, status=200)


class PriceReviewRejectAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, product_id: int):
        try:
            product = Product.objects.get(id=product_id)
        except Product.DoesNotExist:
            return Response({"detail": "Product not found"}, status=404)

        PriceReviewLog.objects.create(
            product=product,
            action="rejected",
            actor=request.user,
        )
        return Response({"ok": True}, status=200)


class PriceReviewApprovedListAPIView(APIView):
    """
    لیست تأییدها (گزارش)
    """
    permission_classes = [permissions.IsAuthenticated]

    def _jalali_to_range(self, jdate: str, end_of_day: bool = False):
        import jdatetime
        y, m, d = [int(x) for x in jdate.replace("-", "/").split("/")[:3]]
        g = jdatetime.date(y, m, d).togregorian()
        if end_of_day:
            dt = timezone.make_aware(timezone.datetime(g.year, g.month, g.day, 23, 59, 59))
        else:
            dt = timezone.make_aware(timezone.datetime(g.year, g.month, g.day, 0, 0, 0))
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

        logs = PriceReviewLog.objects.filter(action="approve").select_related("product__brand", "product__site")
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
            list_ids = PartnerInventoryList.objects.filter(owner_id=uid).values_list("id", flat=True)
            logs = logs.filter(source_ref__in=[str(x) for x in list_ids])
        if j_from:
            logs = logs.filter(created_at__gte=self._jalali_to_range(j_from, end_of_day=False))
        if j_to:
            logs = logs.filter(created_at__lte=self._jalali_to_range(j_to, end_of_day=True))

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
                    lst = PartnerInventoryList.objects.select_related("owner").get(id=int(lg.source_ref))
                    coworker = {"user_id": lst.owner_id, "username": lst.owner.username, "list_id": lst.id, "title": lst.title}
                except Exception:
                    coworker = None

            results.append({
                "approved_at": lg.created_at.isoformat(),
                "final_price": int(lg.final_price or 0),
                "source": lg.source,
                "coworker": coworker,
                "product": ProductLiteSerializer(p).data,
                "site_name": getattr(p.site, "name", "") if p.site_id else "",
            })

        return Response({"count": total, "page": page, "limit": limit, "results": results}, status=200)


class PriceReviewCoworkersAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        distinct = (request.query_params.get("distinct") or "").lower() in ("1", "true", "yes")
        if distinct:
            return Response(_distinct_owners(), status=200)

        lists = PartnerInventoryList.objects.select_related("owner").filter(is_active=True)
        payload = [{"user_id": lst.owner_id, "username": lst.owner.username, "list_id": lst.id, "title": lst.title} for lst in lists]
        return Response(payload, status=200)


class PriceReviewSitesAPIView(APIView):
    """
    فقط سایت‌های Connected و Active که «selector قیمت» دارند (بدون ترب)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(_sites_connected_active_with_price_selector(), status=200)
