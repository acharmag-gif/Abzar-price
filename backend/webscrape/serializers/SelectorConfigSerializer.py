# webscrape/serializers/SelectorConfigSerializer.py

from rest_framework import serializers
from ..models import SelectorConfig

class SelectorConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = SelectorConfig
        fields = ['id', 'shop_name', 'url_pattern', 'title_selector', 'price_selector', 'sale_price_selector']
        read_only_fields = ['id']