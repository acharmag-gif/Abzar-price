# vendor_prices/api/urls.py
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from vendor_prices.views.price_list_viewsets import PriceListVendorViewSet
from vendor_prices.views.price_list_item_viewset import PriceListItemViewSet
from vendor_prices.views.vendor_selected_product_viewset import VendorSelectedProductViewSet

router = DefaultRouter()
router.register(r'pricelistsvendor', PriceListVendorViewSet, basename='pricelistsvendor')
router.register(r'price-list-item', PriceListItemViewSet, basename='price-list-item')
router.register(r'vendor-selected-products', VendorSelectedProductViewSet, basename='vendor-selected-products')

urlpatterns = [
    path('', include(router.urls)),
]
