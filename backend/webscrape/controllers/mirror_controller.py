# -*- coding: utf-8 -*-
from rest_framework import viewsets, mixins, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.utils import timezone
from datetime import timedelta

from webscrape.models import MirrorBinding, MirrorPendingChange, MirrorChangeLog
from webscrape.serializers.mirror_serializers import (
    MirrorBindingSerializer, MirrorPendingChangeSerializer, MirrorChangeLogSerializer
)
from webscrape.services.mirror_service import (
    bind_reference, approve_pending, reject_pending, upsert_pending_from_partner_update, expire_stale_pendings
)

def _require_admin(user):
    role = getattr(user, "role", None)
    if role not in ("admin", "superadmin"):
        raise PermissionDenied("فقط ادمین/سوپرادمین مجاز است.")
    return role


class MirrorBindingViewSet(viewsets.GenericViewSet, mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin):
    permission_classes = [IsAuthenticated]
    queryset = MirrorBinding.objects.select_related("reference", "source_list").all()
    serializer_class = MirrorBindingSerializer

    def get_queryset(self):
        qs = self.queryset
        ref_id = self.request.query_params.get("reference_id")
        if ref_id:
            qs = qs.filter(reference_id=ref_id)
        src_list = self.request.query_params.get("source_list_id")
        if src_list:
            qs = qs.filter(source_list_id=src_list)
        enabled = self.request.query_params.get("enabled")
        if enabled is not None:
            qs = qs.filter(enabled=enabled in ("1","true","True","yes"))
        paused = self.request.query_params.get("paused")
        if paused is not None:
            qs = qs.filter(paused=paused in ("1","true","True","yes"))
        return qs.order_by("-updated_at")

    @action(detail=False, methods=["post"], url_path="bind")
    def bind(self, request):
        _require_admin(request.user)
        reference_id = request.data.get("reference_id")
        source_list_id = request.data.get("source_list_id")
        force = bool(request.data.get("force") in (True, "1", "true", "on"))
        if not reference_id or not source_list_id:
            raise ValidationError({"detail": "reference_id و source_list_id الزامی‌اند."})
        b = bind_reference(reference_id, source_list_id, force=force, actor=request.user)
        return Response(MirrorBindingSerializer(b).data, status=201)

    @action(detail=True, methods=["post"], url_path="pause")
    def pause(self, request, pk=None):
        _require_admin(request.user)
        b = self.get_object()
        b.paused = True
        b.save(update_fields=["paused", "updated_at"])
        MirrorChangeLog.objects.create(reference=b.reference, source_list=b.source_list, action="pause", actor=request.user)
        return Response(MirrorBindingSerializer(b).data)

    @action(detail=True, methods=["post"], url_path="resume")
    def resume(self, request, pk=None):
        _require_admin(request.user)
        b = self.get_object()
        b.paused = False
        b.enabled = True
        b.save(update_fields=["paused", "enabled", "updated_at"])
        MirrorChangeLog.objects.create(reference=b.reference, source_list=b.source_list, action="resume", actor=request.user)
        return Response(MirrorBindingSerializer(b).data)

    @action(detail=True, methods=["post"], url_path="force-detect")
    def force_detect(self, request, pk=None):
        _require_admin(request.user)
        b = self.get_object()
        pitem = b.source_list.items.filter(reference_id=b.reference_id).order_by("-updated_at").first()
        if not pitem:
            return Response({"detail": "آیتم متناظر در لیست همکار یافت نشد."}, status=404)
        pend = upsert_pending_from_partner_update(b.reference_id, pitem=pitem, gate_on_pending=False)
        if not pend:
            return Response({"detail": "تغییری یافت نشد."})
        return Response(MirrorPendingChangeSerializer(pend).data, status=201)


class MirrorPendingChangeViewSet(viewsets.GenericViewSet, mixins.ListModelMixin):
    permission_classes = [IsAuthenticated]
    queryset = MirrorPendingChange.objects.select_related("reference", "source_list").all()
    serializer_class = MirrorPendingChangeSerializer

    def get_queryset(self):
        _require_admin(self.request.user)
        qs = self.queryset
        status_q = self.request.query_params.get("status")
        if status_q:
            qs = qs.filter(status=status_q)
        ref_id = self.request.query_params.get("reference_id")
        if ref_id:
            qs = qs.filter(reference_id=ref_id)
        list_id = self.request.query_params.get("source_list_id")
        if list_id:
            qs = qs.filter(source_list_id=list_id)
        ordering = (self.request.query_params.get("ordering") or "-detected_at").strip()
        if ordering:
            qs = qs.order_by(ordering)
        return qs

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        _require_admin(request.user)
        pend = self.get_object()
        body = request.data or {}
        try:
            approve_pending(
                reference_id=pend.reference_id,
                actor=request.user,
                note=body.get("note"),
                override_regular_price=body.get("regular_price"),
                override_sale_price=body.get("sale_price"),
                override_discount_percent=body.get("discount_percent"),
                override_price=body.get("price"),
                override_is_available=body.get("is_available"),
            )
        except ValidationError:
            raise
        except Exception as e:
            raise ValidationError({"detail": f"approve failed: {e}"})
        return Response({"ok": True})

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        _require_admin(request.user)
        pend = self.get_object()
        reject_pending(pend.reference_id, actor=request.user, note=request.data.get("note") or "")
        return Response({"ok": True})

    @action(detail=False, methods=["post"], url_path="expire-now")
    def expire_now(self, request):
        _require_admin(request.user)
        expire_stale_pendings()
        return Response({"ok": True})


class MirrorChangeLogViewSet(viewsets.GenericViewSet, mixins.ListModelMixin):
    permission_classes = [IsAuthenticated]
    queryset = MirrorChangeLog.objects.select_related("reference", "source_list", "actor").all()
    serializer_class = MirrorChangeLogSerializer

    def get_queryset(self):
        _require_admin(self.request.user)
        qs = self.queryset
        ref = self.request.query_params.get("reference_id")
        if ref:
            qs = qs.filter(reference_id=ref)
        days = int(self.request.query_params.get("days") or 30)
        qs = qs.filter(created_at__gte=timezone.now() - timedelta(days=days))
        return qs.order_by("-created_at")
