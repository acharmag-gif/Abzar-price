from django.urls import path
from webscrape.controllers import torob_controller
from webscrape.controllers import woo_controller

urlpatterns = [
    path('scrapetorob/', torob_controller.torob_scrape_view),
    path('connect/',woo_controller.get_products),
]
