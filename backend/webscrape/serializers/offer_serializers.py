# serializers/offer_serializers.py

from rest_framework import serializers
from ..models.offer_models import Offer


class OfferSerializer(serializers.ModelSerializer):
    class Meta:
        model = Offer
        fields = ['shop_name', 'price', 'product_name', 'url', 'created_at']
