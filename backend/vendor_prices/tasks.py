from celery import shared_task

@shared_task
def ping_vendor_selected_products(vendor_id: int) -> str:
    return f"ok: {vendor_id}"
