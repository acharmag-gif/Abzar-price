# webscrape/services/offer_ingest_service.py
from decimal import Decimal
from django.utils import timezone
from webscrape.models import PriceReviewCandidate, Product

def ingest_offer(product: Product, source: str, source_ref: str, base_price: Decimal, metadata: dict | None = None):
    """
    ورودی واحد برای ذخیره پیشنهاد قیمت (به جای Offer قدیمی).
    همه‌چیز میره توی PriceReviewCandidate.
    """
    final_price = base_price  # فعلاً adjustment خاصی نداره

    candidate = PriceReviewCandidate.objects.create(
        product=product,
        source=source,
        source_ref=source_ref,
        base_price=base_price,
        final_price=final_price,
        metadata=metadata or {},
        status="pending",
        expires_at=timezone.now() + timezone.timedelta(days=14),
    )
    return candidate
