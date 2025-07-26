from rest_framework import serializers
from webscrape.models.Selector_models import SelectorConfig

class SelectorConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = SelectorConfig
        fields = ['id', 'shop_name', 'url_pattern', 'title_selector', 'price_selector']
