# config/settings.py
from pathlib import Path
from datetime import timedelta
import environ
from corsheaders.defaults import default_headers
from celery.schedules import crontab
import os


BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(
    DEBUG=(bool, False),
    CORS_ALLOW_ALL_ORIGINS=(bool, False),
)
env.read_env(BASE_DIR / ".env")

# -------- Core / Security --------
SECRET_KEY = env("SECRET_KEY", default="change-me")
DEBUG = env.bool("DEBUG", default=True)
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "*"])

# -------- Apps --------
INSTALLED_APPS = [
    # Django
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt",
    "django_celery_beat",  # Beat schedule در Postgres
    # Local apps
    "webscrape",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    # CORS باید قبل از Common/CSRFMiddleware باشد
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# -------- Database (Postgres via .env) --------
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("DATABASE_NAME", default="fainal_db"),
        "USER": env("DATABASE_USER", default="fainal_user"),
        "PASSWORD": env("DATABASE_PASSWORD", default="secretpassword"),
        "HOST": env("DATABASE_HOST", default="db"),
        "PORT": env("DATABASE_PORT", default="5432"),
    }
}

# -------- Auth / Passwords --------
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
AUTH_USER_MODEL = "webscrape.CustomUser"

# -------- I18N / TZ --------
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Tehran"
USE_I18N = True
USE_TZ = True

# -------- Static --------
STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# -------- DRF / JWT --------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
}
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=720),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": False,
    "BLACKLIST_AFTER_ROTATION": False,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# -------- CORS / CSRF (from .env) --------
CORS_ALLOW_ALL_ORIGINS = env.bool("CORS_ALLOW_ALL_ORIGINS", default=DEBUG)

# اگر allow_all خاموش است، لیست ORIGINS از env گرفته می‌شود
if not CORS_ALLOW_ALL_ORIGINS:
    CORS_ALLOWED_ORIGINS = env.list(
        "CORS_ALLOWED_ORIGINS",
        default=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ],
    )

CSRF_TRUSTED_ORIGINS = env.list(
    "CSRF_TRUSTED_ORIGINS",
    default=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
)

CORS_ALLOW_HEADERS = list(default_headers) + ["cache-control"]
CORS_ALLOW_CREDENTIALS = False  # JWT در Header است، کوکی نداریم

# -------- Cache (Redis) --------
REDIS_HOST = env("REDIS_HOST", default="redis")
REDIS_PORT = env("REDIS_PORT", default="6379")

CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": f"redis://{REDIS_HOST}:{REDIS_PORT}/1",
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            "SERIALIZER": "django_redis.serializers.json.JSONSerializer",
        },
        "TIMEOUT": 60,
    }
}

# -------- Celery (Broker/Result روی Redis) --------
CELERY_BROKER_URL = f"redis://{REDIS_HOST}:{REDIS_PORT}/0"
CELERY_RESULT_BACKEND = f"redis://{REDIS_HOST}:{REDIS_PORT}/0"
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_TIMEZONE = TIME_ZONE

# Beat: ذخیره در Postgres (از طریق django_celery_beat)
CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"

# برنامه‌های زمان‌بندی (می‌توانی بعداً به PeriodicTask در DB منتقل کنی)
CELERY_BEAT_SCHEDULE = {
    "expire-mirror-pendings-nightly": {
        "task": "webscrape.tasks.mirror_tasks.expire_old_pendings_task",
        "schedule": crontab(hour=3, minute=0),  # هر روز 03:00 به وقت تهران
    },
    "expire-candidates-daily": {
        "task": "price_review.expire_candidates_daily",
        "schedule": 60 * 60 * 24,  # روزی یکبار
    },
    "cleanup-rejected-candidates": {
        "task": "price_review.cleanup_rejected_candidates",
        "schedule": 60 * 60 * 24,  # روزی یکبار
    },
}


CELERY_BEAT_SCHEDULE.update(
    {
        "purge-price-review-logs-daily": {
            "task": "webscrape.tasks.cleanup_tasks.purge_price_review_logs",
            "schedule": 24 * 60 * 60,  # روزی یکبار
        },
    }
)

FTS_CONFIG = "persian"  # همون کانفیگ که ساختی (unaccent + simple)
FTS_MAX_LIMIT = 200
