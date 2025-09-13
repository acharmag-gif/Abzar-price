# -*- coding: utf-8 -*-
from django.urls import path, include
from rest_framework.routers import DefaultRouter

# --- Controllers / Views ---
from webscrape.controllers import woo_controller, torob_controller

# Products / Reference
from webscrape.controllers.product_controller import (
    get_filtered_products_controller,
    get_filtered_product_ids_controller,
)
from webscrape.controllers.singel_Product import get_product_detail_controller

# Update & Sync
from webscrape.controllers.update_product_controller import (
    ProductUpdateSyncAPIView,
    ProductUpdateSyncByIdAPIView,
)

# Scraping
from webscrape.controllers.woo_scraping_controller import ProductScrapeAPIView

# Selector configs
from webscrape.controllers.web_seclector_controller import (
    SelectorConfigListCreateAPIView,
    SelectorConfigRetrieveUpdateDestroyAPIView,
)

# Company price
from webscrape.controllers.company_price_controller import (
    add_company_price_view,
    update_company_price_view,
    get_company_prices_by_brand,
)

# Brands & Sites
from webscrape.controllers.brand_controller import get_brands
from webscrape.controllers.site_controller import (
    SiteListCreateAPIView,
    SiteRetrieveUpdateDestroyAPIView,
)

# Reference product(s)
from webscrape.controllers.product_reference_controller import (
    get_reference_products_controller,
)

# Accounts / Auth
from webscrape.controllers.accounts_controller import (
    SignupView,
    CreateAdminUserView,
    CustomTokenObtainPairView,
    SafeTokenRefreshView,
    UserProfileView,
    ProtectedResourceView,
    ListUsersView,
)

# SKU / users
from webscrape.controllers.sku_controller import get_reference_by_sku
from webscrape.controllers.UpdateUserRole_controller import UpdateUserView

# Partner inventory
from webscrape.controllers.partner_inventory_controller import (
    PartnerInventoryListViewSet,
    PartnerInventoryItemViewSet,
    ReferenceSearchView,
    ReferenceSearchIdsView,
)

# Mirror
from webscrape.controllers.mirror_controller import (
    MirrorBindingViewSet,
    MirrorPendingChangeViewSet,
    MirrorChangeLogViewSet,
)

# Bulk operations
from webscrape.controllers.bulk_operations_controller import (
    BulkProductActionsAPIView as BulkUpdateView,
    TaskStatusView,
)

# Categories
from webscrape.controllers.category_controller import get_categories

from webscrape.controllers.price_review_controller import (
    PriceReviewRuleProfilesAPIView,
    PriceReviewSyncStatusAPIView,
    PriceReviewProductsAPIView,
    PriceReviewApproveAPIView,
    PriceReviewRejectAPIView,
    PriceReviewApprovedListAPIView,
    PriceReviewCoworkersAPIView,
    PriceReviewSitesAPIView,
)

# --- DRF Router ---
router = DefaultRouter()

# Partner inventory
router.register(r"partner-lists", PartnerInventoryListViewSet, basename="partner-list")
router.register(r"partner-items", PartnerInventoryItemViewSet, basename="partner-item")

# Mirror
router.register(r"mirror/bindings", MirrorBindingViewSet, basename="mirror-bindings")
router.register(r"mirror/pendings", MirrorPendingChangeViewSet, basename="mirror-pendings")
router.register(r"mirror/logs", MirrorChangeLogViewSet, basename="mirror-logs")

urlpatterns = [
    # --- Auth ---
    path("create-admin/", CreateAdminUserView.as_view(), name="create_admin_user"),
    path("signup/", SignupView.as_view(), name="signup"),
    path("login/", CustomTokenObtainPairView.as_view(), name="login"),
    path("token/refresh/", SafeTokenRefreshView.as_view(), name="token_refresh"),
    path("profile/", UserProfileView.as_view(), name="user_profile"),
    path("protected/", ProtectedResourceView.as_view(), name="protected_resource"),
    path("users/", ListUsersView.as_view(), name="list_users"),
    path("users/<int:id>/role/", UpdateUserView.as_view(), name="update-user-role"),

    # --- Products / Reference & IDs (Select-All) ---
    path("filtered-products/", get_filtered_products_controller.as_view(), name="filtered-products"),
    path("filtered-products/ids/", get_filtered_product_ids_controller.as_view(), name="filtered-products-ids"),
    path("products/<int:pk>/", get_product_detail_controller, name="product_detail"),

    # Update & Sync
    path("products/<int:id>/update-sync/", ProductUpdateSyncByIdAPIView.as_view(), name="product-update-sync-by-id"),
    path("products/update-sync/", ProductUpdateSyncAPIView.as_view(), name="product-update-sync"),

    # Reference by SKU / reference list
    path("reference-products/<str:sku>/", get_reference_by_sku, name="reference-by-sku"),
    path("products-reference/", get_reference_products_controller, name="products_reference"),

    # --- Scraping / Woo / Torob ---
    path("get-woocommerce-products/", woo_controller.WooCommerceSyncAPIView.as_view(), name="sync_wc_products"),
    path("scrapetorob/", torob_controller.torob_scrape_view, name="torob_scrape"),
    path("scrape/", ProductScrapeAPIView.as_view(), name="product_scrape"),

    # --- Selector configs ---
    path("selector/configs/", SelectorConfigListCreateAPIView.as_view(), name="selector_list_create"),
    path("selector/configs/<int:pk>/", SelectorConfigRetrieveUpdateDestroyAPIView.as_view(), name="selector_rud"),

    # --- Company prices ---
    path("company-price/", add_company_price_view, name="company_price_add"),
    path("company-price/<int:company_price_id>/", update_company_price_view, name="company_price_update"),
    path("company-price/brand/<int:brand_id>/", get_company_prices_by_brand, name="company_price_by_brand"),

    # --- Brands & Sites ---
    path("brands/", get_brands, name="get_brands"),
    path("sites/", SiteListCreateAPIView.as_view(), name="site_list_create"),
    path("sites/<int:pk>/", SiteRetrieveUpdateDestroyAPIView.as_view(), name="site_rud"),

    # --- Categories ---
    path("categories/", get_categories, name="get_categories"),

    # --- Bulk operations (includes select_all + non-reference by site_id) ---
    path("products/bulk/", BulkUpdateView.as_view(), name="products-bulk"),
    path("products/bulk/tasks/<str:task_id>/", TaskStatusView.as_view(), name="products-bulk-task-status"),

    # --- Extra search endpoints (partner inventory helpers) ---
    path("reference-search/", ReferenceSearchView.as_view(), name="reference-search"),
    path("reference-search/ids/", ReferenceSearchIdsView.as_view(), name="reference-search-ids"),
    
    # --- Price Review ---
    path("price-review/rule-profiles/", PriceReviewRuleProfilesAPIView.as_view(), name="price-review-rule-profiles"),
    path("price-review/sync-status/", PriceReviewSyncStatusAPIView.as_view(), name="price-review-sync-status"),
    path("price-review/products/", PriceReviewProductsAPIView.as_view(), name="price-review-products"),
    path("price-review/products/<int:product_id>/approve/", PriceReviewApproveAPIView.as_view(), name="price-review-approve"),
    path("price-review/products/<int:product_id>/reject/", PriceReviewRejectAPIView.as_view(), name="price-review-reject"),
    path("price-review/approved/", PriceReviewApprovedListAPIView.as_view(), name="price-review-approved"),
    path("price-review/coworkers/", PriceReviewCoworkersAPIView.as_view(), name="price-review-coworkers"),
    path("price-review/sites/", PriceReviewSitesAPIView.as_view(), name="price-review-sites"),

    # --- DRF routers ---
    path("", include(router.urls)),
]