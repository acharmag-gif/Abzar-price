from django.urls import path
from vendor_prices.controllers.vendor_prices_controllers import VendorPriceListCreateView

urlpatterns = [
    path("vendor-price-lists/",VendorPriceListCreateView.as_view(),name="vendor-price-list-create",)
    ]
