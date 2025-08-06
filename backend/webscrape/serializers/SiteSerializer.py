from rest_framework import serializers
from ..models import Site


class SiteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Site
        fields = [
            "id",
            "name",
            "domain",
            "consumer_key",
            "consumer_secret",
            "is_active",
            "is_reference"
        ]
