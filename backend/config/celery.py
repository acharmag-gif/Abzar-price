# config/celery.py
from __future__ import annotations
import os
from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("config")

# فقط broker/result/timezone را از settings بگیر؛ namespace=CELERY
app.config_from_object("django.conf:settings", namespace="CELERY")


app.conf.beat_schedule = {
    "reject-expired-candidates-daily": {
        "task": "webscrape.tasks.price_review_tasks.reject_expired_candidates",
        "schedule": crontab(hour=0, minute=0),  # روزانه نیمه‌شب
    },
}

app.conf.beat_schedule = {
    "expire-candidates-every-night": {
        "task": "expire_old_candidates",
        "schedule": crontab(hour=2, minute=0),  # هر شب ساعت ۲
    },
}


# اتودیسکاور همه‌ی tasks.py ها در اپ‌ها
app.autodiscover_tasks()
