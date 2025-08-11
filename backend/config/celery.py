# config/celery.py
import os
from celery import Celery

# نام پکیج تنظیمات جنگو رو درست بذار
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("config")

# تمام تنظیمات celery از settings با پیشوند CELERY_ خونده میشه
app.config_from_object("django.conf:settings", namespace="CELERY")

# اتودیسکاور همه tasks.py داخل اپ‌های نصب‌شده
app.autodiscover_tasks()

@app.task(bind=True)
def debug_task(self):
    print(f"Request: {self.request!r}")
