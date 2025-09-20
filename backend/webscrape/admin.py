from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import CustomUser
from webscrape.models import PartnerInventoryList, PartnerInventoryItem


admin.site.register(CustomUser, UserAdmin)


@admin.register(PartnerInventoryList)
class PartnerInventoryListAdmin(admin.ModelAdmin):
    list_display = ("id", "owner", "title", "is_active", "created_at")
    search_fields = ("owner__username", "title")


@admin.register(PartnerInventoryItem)
class PartnerInventoryItemAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "list",
        "reference",
        "regular_price",
        "sale_price",
        "price",   # ✅ جایگزین price
        "is_available",
        "is_active",
    )
    list_filter = ("is_active", "is_available")
    search_fields = ("reference__sku", "reference__name", "list__owner__username")
