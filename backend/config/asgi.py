# config/asgi.py
import os
from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.auth import AuthMiddlewareStack

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# اول فقط http application رو بساز
django_asgi_app = get_asgi_application()

# بعداً ایمپورت کن (lazy import تا مشکل AppRegistryNotReady حل بشه)
import webscrape.routing

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": AuthMiddlewareStack(
        URLRouter(webscrape.routing.websocket_urlpatterns)
    ),
})
