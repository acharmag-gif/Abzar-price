from django.urls import path
from webscrape.controllers import woo_controller, torob_controller
from ..controllers.product_controller import get_filtered_products_controller

urlpatterns = [
    path('sync-woocommerce-products/', woo_controller.WooCommerceSyncAPIView.as_view(), name='sync_wc_products'),
    path('scrapetorob/', torob_controller.torob_scrape_view),
    path('all-products/', get_filtered_products_controller, name='api-products'),
]
