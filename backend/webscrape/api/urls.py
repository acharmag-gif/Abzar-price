# -*- coding: utf-8 -*-
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from webscrape.controllers import woo_controller, torob_controller
from webscrape.controllers.product_controller import get_filtered_products_controller
from webscrape.controllers.singel_Product import get_product_detail_controller
from webscrape.controllers.update_product_controller import (
    ProductUpdateSyncAPIView,
    ProductUpdateSyncByIdAPIView,
)
from webscrape.controllers.woo_scraping_controller import ProductScrapeAPIView
from webscrape.controllers.web_seclector_controller import (
    SelectorConfigListCreateAPIView,
    SelectorConfigRetrieveUpdateDestroyAPIView,
)
from webscrape.controllers.company_price_controller import (
    add_company_price_view,
    get_company_prices_by_brand,
    update_company_price_view,
)
from webscrape.controllers.brand_controller import get_brands
from webscrape.controllers.site_controller import (
    SiteListCreateAPIView,
    SiteRetrieveUpdateDestroyAPIView,
)
from webscrape.controllers.product_reference_controller import (
    get_reference_products_controller,
)
from webscrape.controllers.accounts_controller import (
    SignupView,
    CreateAdminUserView,
    CustomTokenObtainPairView,
    SafeTokenRefreshView,
    UserProfileView,
    ProtectedResourceView,
    ListUsersView,
)
from webscrape.controllers.sku_controller import get_reference_by_sku
from webscrape.controllers.UpdateUserRole_controller import UpdateUserView
from webscrape.controllers.partner_inventory_controller import (
    PartnerInventoryListViewSet,
    PartnerInventoryItemViewSet,
    ReferenceSearchView,
    ReferenceSearchIdsView,
)
from webscrape.controllers.mirror_controller import (
    MirrorBindingViewSet,
    MirrorPendingChangeViewSet,
    MirrorChangeLogViewSet,
)
from webscrape.controllers.product_controller import get_filtered_products_controller
from webscrape.controllers.bulk_operations_controller import BulkUpdateView, TaskStatusView

router = DefaultRouter()

# Partner inventory
router.register(r"partner-lists", PartnerInventoryListViewSet, basename="partner-list")
router.register(r"partner-items", PartnerInventoryItemViewSet, basename="partner-item")

# Mirror
router.register(r"mirror/bindings", MirrorBindingViewSet, basename="mirror-bindings")
router.register(r"mirror/pendings", MirrorPendingChangeViewSet, basename="mirror-pendings")
router.register(r"mirror/logs", MirrorChangeLogViewSet, basename="mirror-logs")

urlpatterns = [
    # Auth
    path("create-admin/", CreateAdminUserView.as_view(), name="create_admin_user"),
    path("signup/", SignupView.as_view(), name="signup"),
    path("login/", CustomTokenObtainPairView.as_view(), name="login"),
    path("token/refresh/", SafeTokenRefreshView.as_view(), name="token_refresh"),
    path("profile/", UserProfileView.as_view(), name="user_profile"),
    path("protected/", ProtectedResourceView.as_view(), name="protected_resource"),
    path("users/", ListUsersView.as_view(), name="list_users"),
    path("users/<int:id>/role/", UpdateUserView.as_view(), name="update-user-role"),

    # Products
    path("products-reference/", get_reference_products_controller, name="products_reference"),
    path("products/<int:pk>/", get_product_detail_controller, name="product_detail"),
    path("products/<int:id>/update-sync/", ProductUpdateSyncByIdAPIView.as_view(), name="product-update-sync-by-id"),
    path("products/update-sync/", ProductUpdateSyncAPIView.as_view(), name="product-update-sync"),
    path("reference-products/<str:sku>/", get_reference_by_sku, name="reference-by-sku"),

    # Scraping
    path("get-woocommerce-products/", woo_controller.WooCommerceSyncAPIView.as_view(), name="sync_wc_products"),
    path("scrapetorob/", torob_controller.torob_scrape_view, name="torob_scrape"),
    path("scrape/", ProductScrapeAPIView.as_view(), name="product_scrape"),

    # Selector configs
    path("selector/configs/", SelectorConfigListCreateAPIView.as_view(), name="selector_list_create"),
    path("selector/configs/<int:pk>/", SelectorConfigRetrieveUpdateDestroyAPIView.as_view(), name="selector_rud"),

    # Company prices
    path("company-price/", add_company_price_view, name="add_company_price"),
    path("company-price/brand/<int:brand_id>/", get_company_prices_by_brand, name="get_company_prices_by_brand"),
    path("company-price/<int:company_price_id>/", update_company_price_view, name="update_company_price"),

    # Brands & Sites
    path("brands/", get_brands, name="get_brands"),
    path("sites/", SiteListCreateAPIView.as_view(), name="site_list_create"),
    path("sites/<int:pk>/", SiteRetrieveUpdateDestroyAPIView.as_view(), name="site_rud"),

    # Filtered products
    path("filtered-products/", get_filtered_products_controller.as_view(), name="filtered-products"),

    # Bulk operations
    path("bulk-update/", BulkUpdateView.as_view(), name="bulk-update"),
    path("task-status/<str:task_id>/", TaskStatusView.as_view(), name="task-status"),

    # Routers (DRF)
    path("", include(router.urls)),

    # Extra search endpoints
    path("reference-search/", ReferenceSearchView.as_view(), name="reference-search"),
    path("reference-search/ids/", ReferenceSearchIdsView.as_view(), name="reference-search-ids"),
]