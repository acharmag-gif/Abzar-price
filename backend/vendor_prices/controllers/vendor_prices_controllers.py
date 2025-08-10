from rest_framework import generics, permissions
from rest_framework.exceptions import PermissionDenied
from webscrape.models import ReferenceProduct
from webscrape.serializers.ReferenceProductSerializer import ReferenceProductSerializer

class IsVendorOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and (
            request.user.role in ['vendor', 'admin', 'superadmin'] or request.user.is_superuser
        )

class ReferenceProductByVendorSiteListView(generics.ListAPIView):
    serializer_class = ReferenceProductSerializer
    permission_classes = [IsVendorOrAdmin]

    def get_queryset(self):
        user = self.request.user
        # فرض می‌کنیم user.sites وجود داره
        site_ids = user.sites.values_list('id', flat=True)

        # فیلتر محصولات ReferenceProduct که محصول اصلی‌شون به سایت‌های کاربر مرتبطه
        queryset = ReferenceProduct.objects.filter(main_product__site_id__in=site_ids).distinct()

        return queryset
