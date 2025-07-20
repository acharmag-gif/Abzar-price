from django.urls import path
from webscrape.controllers import woo_controller, torob_controller
from ..controllers.product_controller import get_filtered_products_controller
from ..controllers.singel_Product import get_product_detail_controller
from ..controllers.update_product_controller import ProductUpdateAndSyncAPIView

urlpatterns = [
    path('Get-woocommerce-products/', woo_controller.WooCommerceSyncAPIView.as_view(), name='sync_wc_products'),
    path('scrapetorob/', torob_controller.torob_scrape_view),
    path('all-products/', get_filtered_products_controller, name='api-products'),
    path('products/<int:pk>/', get_product_detail_controller, name='product-detail'),
    path('products/<int:pk>/update-sync/', ProductUpdateAndSyncAPIView.as_view(), name='product-update-sync'),
]