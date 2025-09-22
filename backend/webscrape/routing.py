# webscrape/routing.py
from django.urls import re_path
from webscrape.consumers import TorobScrapeConsumer

websocket_urlpatterns = [
    re_path(r"^ws/torob/$", TorobScrapeConsumer.as_asgi()),   # 👈 مسیر درست
]
