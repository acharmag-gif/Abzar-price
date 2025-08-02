from django.urls import path
from webscrape.controllers import woo_controller, torob_controller
from webscrape.controllers.product_controller import get_filtered_products_controller
from webscrape.controllers.singel_Product import get_product_detail_controller
from webscrape.controllers.update_product_controller import ProductUpdateAndSyncAPIView
from webscrape.controllers.woo_scraping_controller import ProductScrapeAPIView
from webscrape.controllers.web_seclector_controller import SelectorConfigListCreateAPIView,SelectorConfigRetrieveUpdateDestroyAPIView
from webscrape.controllers.company_price_controller import add_company_price_view,get_company_prices_by_brand
from webscrape.controllers.brand_controller import get_brands
from ..controllers.site_controller import SiteListCreateAPIView



urlpatterns = [
    path('Get-woocommerce-products/', woo_controller.WooCommerceSyncAPIView.as_view(), name='sync_wc_products'),
    path('scrapetorob/', torob_controller.torob_scrape_view),
    path('all-products/', get_filtered_products_controller, name='api-products'),
    path('products/<int:pk>/', get_product_detail_controller, name='product-detail'),
    path('products/<int:pk>/update-sync/', ProductUpdateAndSyncAPIView.as_view(), name='product-update-sync'),
    path("scrape/", ProductScrapeAPIView.as_view(), name='product-scrape'),
    path('selector/configs/', SelectorConfigListCreateAPIView.as_view(), name='selector-list-create'),
    path('selector/configs/<int:pk>/', SelectorConfigRetrieveUpdateDestroyAPIView.as_view(), name='selector-rud'),
    path('company-price/add/', add_company_price_view, name='add_company_price'),
    path('company-price/brand/<int:brand_id>/', get_company_prices_by_brand, name='get_company_prices_by_brand'),
    path('brands/', get_brands, name='get_brands'),
    path('api/sites/', SiteListCreateAPIView.as_view(), name='site-list-create'),
]
