from django.urls import re_path
from .consumers import TorobScrapeConsumer

websocket_urlpatterns = [
    re_path(r"ws/scrapetorob/$", TorobScrapeConsumer.as_asgi()),
]
