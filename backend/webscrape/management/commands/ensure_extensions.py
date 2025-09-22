# -*- coding: utf-8 -*-
from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = "Ensure required Postgres extensions (like unaccent) are installed"

    def handle(self, *args, **opts):
        with connection.cursor() as cursor:
            cursor.execute("CREATE EXTENSION IF NOT EXISTS unaccent SCHEMA public;")
        self.stdout.write(self.style.SUCCESS("✅ Ensured Postgres extension: unaccent"))
