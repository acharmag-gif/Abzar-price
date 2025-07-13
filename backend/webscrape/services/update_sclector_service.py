from webscrape.models.domin import SiteSelector

def update_site_selector(selector_id: int, data: dict):
    try:
        selector = SiteSelector.objects.get(pk=selector_id)
    except SiteSelector.DoesNotExist:
        return None, 'Selector not found'

    valid_fields = ['domain', 'title_selector', 'price_selector']
    for field in valid_fields:
        if field in data:
            setattr(selector, field, data[field])

    selector.save()
    return selector, None
