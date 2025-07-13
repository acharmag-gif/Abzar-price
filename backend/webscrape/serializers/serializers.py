from rest_framework import serializers
from ..models.domin import SiteSelector

class SiteSelectorSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSelector
        fields = '__all__'
