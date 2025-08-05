import re
from decimal import Decimal
import logging

logger = logging.getLogger(__name__)

def parse_price(price_str):
    """تبدیل رشته قیمت به Decimal بدون کاراکترهای غیر عددی"""
    if not price_str:
        return None
    try:
        clean = re.sub(r'[^\d.]', '', price_str)
        if not clean:
            return None
        return Decimal(clean)
    except Exception as e:
        logger.error(f"parse_price error: {e}")
        return None
