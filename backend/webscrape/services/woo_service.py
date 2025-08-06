# your_project/your_app/services/woo_service.py

from decimal import Decimal
from django.db import transaction
from ..models import Product, Category, Brand, Tag, ProductPriceHistory, ReferenceProduct
from ..models import Offer

def parse_price(price_str):
    if not price_str:
        return Decimal("0")
    # تمیز کردن رشته قیمت از کاراکترهای غیرعددی
    return Decimal(str(price_str).replace(",", "").replace("٫", "").replace(" ", ""))

def get_or_create_category(cat_data, site):
    woo_id = cat_data.get("id")
    obj, _ = Category.objects.get_or_create(
        site=site,
        woo_id=woo_id,
        defaults={
            "name": cat_data.get("name", ""),
            "slug": cat_data.get("slug", ""),
        },
    )
    return obj

def get_or_create_brand(brand_data, site):
    woo_id = brand_data.get("id")
    obj, _ = Brand.objects.get_or_create(
        site=site,
        woo_id=woo_id,
        defaults={
            "name": brand_data.get("name", ""),
            "slug": brand_data.get("slug", ""),
        },
    )
    return obj

def get_or_create_tag(tag_data, site):
    woo_id = tag_data.get("id")
    obj, _ = Tag.objects.get_or_create(
        site=site,
        woo_id=woo_id,
        defaults={
            "name": tag_data.get("name", ""),
            "slug": tag_data.get("slug", ""),
        },
    )
    return obj

def product_has_changes(product, data):
    # بررسی اینکه آیا مقادیر جدید با مقادیر موجود در مدل فرق دارند یا خیر
    if product.name != data.get("name"): return True
    if product.permalink != data.get("permalink"): return True
    if product.type != data.get("type"): return True
    if product.sku != data.get("sku"): return True
    if product.price != parse_price(data.get("price")): return True
    if product.regular_price != parse_price(data.get("regular_price")): return True
    if product.stock_status != data.get("stock_status", ""): return True
    stock_quantity = data.get("stock_quantity") if data.get("stock_quantity") is not None else 0
    if product.stock_quantity != stock_quantity: return True
    image_url = data.get("images", [{}])[0].get("src", "") if data.get("images") else ""
    if product.image_url != image_url: return True
    if product.status != data.get("status"): return True
    return False

def save_product(product_data, site):
    if product_data.get("status") != "publish":
        return None

    woo_id = product_data.get("id")
    try:
        product = Product.objects.get(site=site, woo_id=woo_id)
        if product_has_changes(product, product_data):
            product.name = product_data.get("name")
            product.permalink = product_data.get("permalink")
            product.type = product_data.get("type")
            product.sku = product_data.get("sku")
            product.price = parse_price(product_data.get("price"))
            product.regular_price = parse_price(product_data.get("regular_price"))
            product.stock_status = product_data.get("stock_status", "")
            product.stock_quantity = product_data.get("stock_quantity") or 0
            product.image_url = product_data.get("images", [{}])[0].get("src", "") if product_data.get("images") else ""
            product.status = product_data.get("status")
            product.save()
    except Product.DoesNotExist:
        product = Product.objects.create(
            site=site,
            woo_id=woo_id,
            name=product_data.get("name"),
            permalink=product_data.get("permalink"),
            type=product_data.get("type"),
            sku=product_data.get("sku"),
            price=parse_price(product_data.get("price")),
            regular_price=parse_price(product_data.get("regular_price")),
            stock_status=product_data.get("stock_status", ""),
            stock_quantity=product_data.get("stock_quantity") or 0,
            image_url=product_data.get("images", [{}])[0].get("src", "") if product_data.get("images") else "",
            status=product_data.get("status"),
        )

    if "categories" in product_data:
        categories = [get_or_create_category(cat, site) for cat in product_data["categories"]]
        product.categories.set(categories)

    if "brands" in product_data and product_data["brands"]:
        brand_obj = get_or_create_brand(product_data["brands"][0], site)
        product.brand = brand_obj
        product.save()

    if "tags" in product_data:
        tags = [get_or_create_tag(tag, site) for tag in product_data["tags"]]
        product.tags.set(tags)

    return product

def save_price_history(product, price_str):
    price = parse_price(price_str)
    last_price_entry = ProductPriceHistory.objects.filter(product=product).order_by("-recorded_at").first()
    if not last_price_entry or last_price_entry.price != price:
        ProductPriceHistory.objects.create(product=product, price=price)

def save_offer(product, shop_name, price):
    price = parse_price(price)
    Offer.objects.create(product=product, shop_name=shop_name, price=price)

def process_product_data(product_data, offers_data=[], site=None):
    if site is None:
        raise ValueError("پارامتر site برای ذخیره محصول الزامی است.")
    
    # برای اطمینان از یکپارچگی داده‌ها از atomic transaction استفاده می‌کنیم.
    with transaction.atomic():
        # 1. ذخیره یا به‌روزرسانی محصول در دیتابیس
        product = save_product(product_data, site)
        if not product:
            return None

        # 2. ذخیره تاریخچه قیمت
        price_str = product_data.get("price")
        if price_str:
            save_price_history(product, price_str)

        # 3. ذخیره آفرها
        for offer in offers_data:
            shop_name = offer.get("shop_name")
            price = offer.get("price")
            if shop_name and price:
                save_offer(product, shop_name, price)

        # 4. منطق جدید برای اتصال به ReferenceProduct
        if product.sku:
            try:
                # تلاش برای پیدا کردن ReferenceProduct بر اساس SKU
                reference = ReferenceProduct.objects.get(sku=product.sku)
                # اگر ReferenceProduct پیدا شد، محصول را به آن متصل کن
                # این شرط از به‌روزرسانی‌های غیرضروری جلوگیری می‌کند
                if product.reference != reference:
                    product.reference = reference
                    product.save(update_fields=['reference'])
            except ReferenceProduct.DoesNotExist:
                # اگر ReferenceProduct با این SKU وجود نداشت، product.reference مقدار None خواهد داشت.
                # در صورت نیاز می‌توان در اینجا یک ReferenceProduct جدید ساخت، اما با توجه به اینکه 
                # WooCommerceSyncAPIView سایت‌های مرجع را می‌سازد، نیازی به این کار نیست.
                pass

    return product