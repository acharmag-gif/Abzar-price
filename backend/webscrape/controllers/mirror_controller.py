# -*- coding: utf-8 -*-
from rest_framework import viewsets, mixins, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError

from webscrape.models import MirrorBinding, MirrorPendingChange, MirrorChangeLog
from webscrape.serializers.mirror_serializers import (
    MirrorBindingSerializer, MirrorPendingWithDiffSerializer, MirrorChangeLogSerializer
)
from webscrape.services.mirror_service import bind_reference, approve_pending, reject_pending

def _require_admin(user):
    role = getattr(user, "role", None)
    if role not in ("admin", "superadmin"):
        raise PermissionDenied("فقط ادمین/سوپرادمین مجاز است.")
    return role

class MirrorBindingViewSet(viewsets.GenericViewSet, mixins.ListModelMixin):
    permission_classes = [IsAuthenticated]
    serializer_class = MirrorBindingSerializer
    queryset = MirrorBinding.objects.select_related("reference","source_list")

    @action(detail=False, methods=["post"])
    def bind(self, request):
        _require_admin(request.user)
        reference_id   = request.data.get("reference_id")
        source_list_id = request.data.get("source_list_id")
        force          = bool(request.data.get("force"))
        if not reference_id or not source_list_id:
            raise ValidationError("reference_id و source_list_id الزامی‌اند.")
        b = bind_reference(reference_id=int(reference_id), source_list_id=int(source_list_id), force=force, actor=request.user)
        return Response(MirrorBindingSerializer(b).data)

class MirrorPendingViewSet(viewsets.GenericViewSet, mixins.ListModelMixin):
    permission_classes = [IsAuthenticated]
    serializer_class = MirrorPendingWithDiffSerializer

    def get_queryset(self):
        qs = MirrorPendingChange.objects.select_related("reference","source_list","decided_by")
        status_q = self.request.query_params.get("status")
        if status_q: qs = qs.filter(status=status_q)
        ordering = self.request.query_params.get("ordering") or "-detected_at"
        return qs.order_by(ordering)

    @action(detail=False, methods=["get"])
    def admin_count(self, request):
        _require_admin(request.user)
        cnt = MirrorPendingChange.objects.filter(status="pending").count()
        return Response({"pending_count": cnt})

    @action(detail=False, methods=["post"])
    def approve(self, request):
        _require_admin(request.user)
        ref_id = request.data.get("reference_id")
        if not ref_id: raise ValidationError("reference_id الزامی است.")
        approve_pending(reference_id=int(ref_id), actor=request.user)
        return Response({"ok": True})

    @action(detail=False, methods=["post"])
    def reject(self, request):
        _require_admin(request.user)
        ref_id = request.data.get("reference_id")
        note   = request.data.get("reason") or request.data.get("note") or ""
        if not ref_id: raise ValidationError("reference_id الزامی است.")
        reject_pending(reference_id=int(ref_id), actor=request.user, note=note)
        return Response({"ok": True})

class MirrorLogViewSet(viewsets.GenericViewSet, mixins.ListModelMixin):
    permission_classes = [IsAuthenticated]
    serializer_class = MirrorChangeLogSerializer
    queryset = MirrorChangeLog.objects.select_related("reference","source_list","actor").all().order_by("-created_at")
