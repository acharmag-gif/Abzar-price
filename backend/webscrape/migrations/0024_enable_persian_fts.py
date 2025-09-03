# webscrape/migrations/0024_enable_persian_fts.py
from django.db import migrations

CREATE_UNACCENT_AND_PERSIAN = r"""
-- 1) افزونه unaccent
CREATE EXTENSION IF NOT EXISTS unaccent;

-- 2) کانفیگ persian اگر نبود
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_ts_config WHERE cfgname = 'persian') THEN
    CREATE TEXT SEARCH CONFIGURATION persian ( COPY = simple );
    ALTER TEXT SEARCH CONFIGURATION persian
      ALTER MAPPING FOR hword, hword_part, word WITH unaccent, simple;
  END IF;
END$$;

-- 3) فیلد search_vector ممکنه قبلاً اضافه شده باشد؛
--    ایندکس GIN اگر نبود، بساز.
CREATE INDEX IF NOT EXISTS webscrape_product_search_gin
ON webscrape_product
USING GIN (search_vector);
"""

# مقداردهی اولیه‌ی ساده‌ی search_vector فقط با name و sku و brand (بدون join سنگین):
# (join به brand فقط با یک subselect سبک؛ دسته/تگ را می‌سپاریم به تسک یا کامند بازسازی)
PRIME_SEARCH_VECTORS = r"""
UPDATE webscrape_product p SET search_vector =
  setweight(to_tsvector('persian', COALESCE(p.name, '')), 'A') ||
  setweight(to_tsvector('persian', COALESCE(p.sku,  '')), 'A') ||
  setweight(to_tsvector('persian',
    COALESCE((SELECT b.name FROM webscrape_brand b WHERE b.id = p.brand_id), '')
  ), 'B');
"""

class Migration(migrations.Migration):
    # ❗ این را با «آخرین» مایگریشن خودت هماهنگ کن؛ طبق لاگ شما 0023 آخرین است
    dependencies = [
        ('webscrape', '0023_companyprice_is_available_product_search_vector_and_more'),
    ]

    # چون CREATE INDEX معمولی است، نیازی به atomic=False نداریم.
    operations = [
        migrations.RunSQL(CREATE_UNACCENT_AND_PERSIAN, reverse_sql=""),
        migrations.RunSQL(PRIME_SEARCH_VECTORS, reverse_sql=""),
    ]
