# vendor_prices/api/urls.py
from rest_framework.routers import DefaultRouter
from vendor_prices.views.vendor_selected_product_viewset import VendorSelectedProductViewSet
from vendor_prices.views.price_list_viewsets import (
    PriceListVendorViewSet,
)

router = DefaultRouter()
router.register('vendor-selected-products', VendorSelectedProductViewSet, basename='vendor-selected-products')
router.register('pricelistsvendor', PriceListVendorViewSet, basename='pricelistsvendor')

urlpatterns = router.urls
