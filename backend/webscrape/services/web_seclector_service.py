# webscrape/services.py

from ..models.Selector_models import SelectorConfig

class SelectorConfigService:

    @staticmethod
    def list_all():
        return SelectorConfig.objects.all()

    @staticmethod
    def create(data):
        return SelectorConfig.objects.create(**data)

    @staticmethod
    def get_by_id(pk):
        try:
            return SelectorConfig.objects.get(pk=pk)
        except SelectorConfig.DoesNotExist:
            return None

    @staticmethod
    def update(pk, data):
        obj = SelectorConfigService.get_by_id(pk)
        if not obj:
            return None
        for attr, value in data.items():
            setattr(obj, attr, value)
        obj.save()
        return obj

    @staticmethod
    def delete(pk):
        obj = SelectorConfigService.get_by_id(pk)
        if not obj:
            return False
        obj.delete()
        return True
