from django.urls import path
from webscrape.controllers import torob_controller
from webscrape.controllers.site_selector_controller import create_or_update_selector
from webscrape.controllers.wordpress_dynamic_controller import scrape_url
from webscrape.controllers.update_sclector_controller import SiteSelectorUpdateAPIView

urlpatterns = [
    path('scrapetorob/', torob_controller.torob_scrape_view),
    path('selectors/', create_or_update_selector, name='create_or_update_selector'),
    path('scrape/', scrape_url, name='scrape_url'),
    path('selectors/<int:pk>/', SiteSelectorUpdateAPIView.as_view(), name='update_selector'),
]
