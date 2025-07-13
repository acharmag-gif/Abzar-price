from django.db import models

class SiteSelector(models.Model):
    domain = models.CharField(max_length=255, unique=True)
    title_selector = models.CharField(max_length=255)
    price_selector = models.CharField(max_length=255)

    def __str__(self):
        return self.domain
