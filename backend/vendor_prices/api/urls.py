# vendor_prices/api/urls.py
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from vendor_prices.views.price_list_viewsets import PriceListVendorViewSet
from vendor_prices.views.price_list_item_viewset import PriceListItemViewSet
from vendor_prices.views.vendor_selected_product_viewset import VendorSelectedProductViewSet
from vendor_prices.views.vendor_viewset import VendorViewSet

router = DefaultRouter()
router.register("pricelistsvendor", PriceListVendorViewSet, basename="pricelistsvendor")
router.register("pricelist-items", PriceListItemViewSet, basename="pricelist-items")
router.register("vendor-selected-products", VendorSelectedProductViewSet, basename="vendor-selected-products")
router.register("vendors", VendorViewSet, basename="vendors")

urlpatterns = [
    path("", include(router.urls)),
]
