# webscrape/migrations/0025_fast_name_fts.py
from django.db import migrations

class Migration(migrations.Migration):
    # چون CONCURRENTLY داریم، باید atomic=False باشد
    atomic = False

    dependencies = [
        ("webscrape", "0024_enable_persian_fts"),  # حتماً بعد از 0024 اجرا شود
    ]

    operations = [
        # اطمینان از وجود اکستنشن‌ها
        migrations.RunSQL(
            sql="CREATE EXTENSION IF NOT EXISTS unaccent;",
            reverse_sql="-- no-op",
        ),
        migrations.RunSQL(
            sql="CREATE EXTENSION IF NOT EXISTS pg_trgm;",
            reverse_sql="-- no-op",
        ),

        # ساخت wrapper کاملاً IMMUTABLE برای unaccent
        migrations.RunSQL(
            sql="""
            CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
            RETURNS text
            LANGUAGE sql
            IMMUTABLE
            PARALLEL SAFE
            RETURNS NULL ON NULL INPUT
            AS $$ SELECT unaccent('public.unaccent', $1) $$;
            """,
            reverse_sql="DROP FUNCTION IF EXISTS public.immutable_unaccent(text);",
        ),

        # ایندکس GIN برای FTS فقط روی name (با کانفیگ persian)
        migrations.RunSQL(
            sql="""
            CREATE INDEX CONCURRENTLY IF NOT EXISTS webscrape_product_name_fts_gin
            ON webscrape_product
            USING GIN (to_tsvector('persian', immutable_unaccent(coalesce(name, ''))));
            """,
            reverse_sql="DROP INDEX CONCURRENTLY IF EXISTS webscrape_product_name_fts_gin;",
        ),

        # ایندکس GIN trigram برای LIKE/ILIKE سریع (fallback)
        migrations.RunSQL(
            sql="""
            CREATE INDEX CONCURRENTLY IF NOT EXISTS webscrape_product_name_trgm_gin
            ON webscrape_product
            USING GIN (immutable_unaccent(coalesce(name, '')) gin_trgm_ops);
            """,
            reverse_sql="DROP INDEX CONCURRENTLY IF EXISTS webscrape_product_name_trgm_gin;",
        ),

        # ایندکس برای جستجوی case-insensitive با prefix (lower(name) LIKE 'x%')
        migrations.RunSQL(
            sql="""
            CREATE INDEX CONCURRENTLY IF NOT EXISTS webscrape_product_name_lower_btree
            ON webscrape_product (lower(name));
            """,
            reverse_sql="DROP INDEX CONCURRENTLY IF EXISTS webscrape_product_name_lower_btree;",
        ),
    ]
