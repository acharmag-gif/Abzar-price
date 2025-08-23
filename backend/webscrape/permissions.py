from rest_framework.permissions import BasePermission

class IsVendor(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and getattr(request.user, "role", None) == "vendor"

class IsAdminOrSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and getattr(request.user, "role", None) in ("admin", "superadmin")

class IsVendorOrAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and getattr(request.user, "role", None) in ("vendor", "admin", "superadmin")

class IsOwnerOrAdmin(BasePermission):
    message = "شما به این منبع دسترسی ندارید."

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user.is_authenticated:
            return False
        role = getattr(user, "role", None)
        if role in ("admin", "superadmin"):
            return True
        if hasattr(obj, "owner"):
            return obj.owner_id == user.id
        if hasattr(obj, "list"):
            return getattr(obj.list, "owner_id", None) == user.id
        return False
