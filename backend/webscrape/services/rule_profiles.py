# -*- coding: utf-8 -*-
from __future__ import annotations
from dataclasses import dataclass
from decimal import Decimal

@dataclass(frozen=True)
class RuleProfile:
    key: str
    title: str
    description: str
    prefer_coworker: bool = True
    max_delta_pct: Decimal = Decimal("25")
    prefer_lower_price: bool = True
    min_scraper_confidence: int = 60

PROFILES: list[RuleProfile] = [
    RuleProfile(
        key="low_delta",
        title="اختلاف کم",
        description="قیمت‌های نزدیک به قیمت فعلی سایت اولویت دارند؛ تمرکز روی همکار.",
        prefer_coworker=True, max_delta_pct=Decimal("12"),
        prefer_lower_price=False, min_scraper_confidence=70
    ),
    RuleProfile(
        key="balanced",
        title="متعادل",
        description="تعادل بین اختلاف قیمت و اعتبار منبع.",
        prefer_coworker=True, max_delta_pct=Decimal("20"),
        prefer_lower_price=True, min_scraper_confidence=60
    ),
    RuleProfile(
        key="high_delta",
        title="اختلاف بالا",
        description="پذیرش اختلاف‌های بالاتر برای رسیدن به قیمت رقابتی‌تر.",
        prefer_coworker=False, max_delta_pct=Decimal("35"),
        prefer_lower_price=True, min_scraper_confidence=50
    ),
    RuleProfile(
        key="scraper_only",
        title="فقط ربات",
        description="تمرکز روی پیشنهاد ربات وقتی همکار قیمتی ندارد.",
        prefer_coworker=False, max_delta_pct=Decimal("25"),
        prefer_lower_price=True, min_scraper_confidence=65
    ),
]
