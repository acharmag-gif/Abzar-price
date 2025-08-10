from rest_framework.permissions import BasePermission
from webscrape.models import CustomUser
from rest_framework.permissions import BasePermission


class IsVendor(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "vendor"


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "admin"


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "superadmin"


class IsSuperAdminOrVendor(BasePermission):
    """
    Allows access only to 'superadmin', 'admin', or the vendor themselves.
    """

    def has_permission(self, request, view):
        user = request.user
        # Check if user is authenticated and has one of the allowed roles
        if not user.is_authenticated:
            return False

        if user.role in ["superadmin", "admin"]:
            return True

        # Check if the user is a vendor and is the same as the one in the URL
        if user.role == "vendor" and "vendor_id" in view.kwargs:
            try:
                # Assuming your CustomUser has a field or relation to Vendor
                # You might need to adjust this part based on your model relations
                # e.g., user.vendor.id == view.kwargs['vendor_id']
                # For this example, let's assume CustomUser has a direct link
                return user.id == int(view.kwargs["vendor_id"])
            except (ValueError, AttributeError):
                return False

        return False
