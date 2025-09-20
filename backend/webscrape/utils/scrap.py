# webscrape/utils/price_utils.py
import re

def persian_to_english_digits(s: str) -> str:
    if not s:
        return ""
    mapping = str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")
    return s.translate(mapping)

def parse_price(price_str: str) -> int:
    """
    تبدیل قیمت ورودی (فارسی/انگلیسی/با کلمات اضافی) → عدد صحیح تومن
    """
    if not price_str:
        return 0

    text = str(price_str).strip()

    # حذف کلمات و علائم اضافی
    text = re.sub(r"(تومان|ريال|ریال|ناموجود|,|\(|\)|\+)", " ", text)

    # تبدیل اعداد فارسی → انگلیسی
    text = persian_to_english_digits(text)

    # حذف جداکننده اعشاری
    text = text.replace("٫", "").replace(".", "")

    # فقط عدد نگه داریم
    digits = re.sub(r"[^0-9]", "", text)

    if not digits:
        return 0

    try:
        return int(digits)
    except Exception:
        return 0
