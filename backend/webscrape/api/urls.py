from django.urls import path
from webscrape.controllers import woo_controller, torob_controller
from webscrape.controllers.product_controller import get_filtered_products_controller
from webscrape.controllers.singel_Product import get_product_detail_controller
from webscrape.controllers.update_product_controller import ProductUpdateAndSyncAPIView
from webscrape.controllers.woo_scraping_controller import ProductScrapeAPIView
from webscrape.controllers.web_seclector_controller import (
    SelectorConfigListCreateAPIView,
    SelectorConfigRetrieveUpdateDestroyAPIView
)
from webscrape.controllers.company_price_controller import CompanyPriceListViewSet
from webscrape.controllers.brand_controller import BrandViewSet  # مطمئن شوید مسیر import درست است

# Brand URLs
brand_list = BrandViewSet.as_view({
    'get': 'list',
    'post': 'create',
})

brand_detail = BrandViewSet.as_view({
    'get': 'retrieve',
    'put': 'update',
    'patch': 'partial_update',
    'delete': 'destroy',
})

# Company Price List URLs
company_price_list = CompanyPriceListViewSet.as_view({
    'get': 'list',
    'post': 'create',
})

company_price_detail = CompanyPriceListViewSet.as_view({
    'get': 'retrieve',
    'put': 'update',
    'patch': 'partial_update',
    'delete': 'destroy',
})

company_price_create_with_products = CompanyPriceListViewSet.as_view({
    'post': 'create_with_products',
})

urlpatterns = [
    path('Get-woocommerce-products/', woo_controller.WooCommerceSyncAPIView.as_view(), name='sync_wc_products'),
    path('scrapetorob/', torob_controller.torob_scrape_view),
    path('all-products/', get_filtered_products_controller, name='api-products'),
    path('products/<int:pk>/', get_product_detail_controller, name='product-detail'),
    path('products/<int:pk>/update-sync/', ProductUpdateAndSyncAPIView.as_view(), name='product-update-sync'),
    path("scrape/", ProductScrapeAPIView.as_view(), name='product-scrape'),
    path('selector/configs/', SelectorConfigListCreateAPIView.as_view(), name='selector-list-create'),
    path('selector/configs/<int:pk>/', SelectorConfigRetrieveUpdateDestroyAPIView.as_view(), name='selector-rud'),

    # Brand URLs
    path('brands/', brand_list, name='brand-list-create'),
    path('brands/<int:pk>/', brand_detail, name='brand-detail'),

    # Company Price List URLs
    path('company-price-lists/', company_price_list, name='company-price-list-create-or-list'),
    path('company-price-lists/create-with-products/', company_price_create_with_products, name='company-price-create-with-products'),
    path('company-price-lists/<int:pk>/', company_price_detail, name='company-price-detail'),
]
