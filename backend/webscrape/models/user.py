from django.db import models
from django.contrib.auth.models import AbstractUser

class User(AbstractUser):
    # اگر بخوای فیلد خاصی اضافه کنی اینجا
    pass

class Store(models.Model):
    name = models.CharField(max_length=100, default="admin")  # اضافه کردن مقدار پیش‌فرض
    domain = models.URLField()
    selector_name = models.CharField(max_length=200)
    selector_price = models.CharField(max_length=200)

    def __str__(self):
        return self.name

