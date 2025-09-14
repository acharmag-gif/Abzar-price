# -*- coding: utf-8 -*-
from __future__ import annotations
from decimal import Decimal
from typing import Iterable

D = Decimal

def _to_dec_list(prices: Iterable[int|float|Decimal]) -> list[Decimal]:
    out: list[Decimal] = []
    for p in prices:
        if p is None:
            continue
        out.append(D(str(p)))
    return out

def detect_outliers_iqr(prices: Iterable[int|float|Decimal]):
    data = sorted(_to_dec_list(prices))
    n = len(data)
    if n < 4:
        return {"is_outlier": [False]*n, "low": None, "high": None}

    def q(tile: float) -> Decimal:
        pos = (n - 1) * float(tile)
        lower = int(pos)
        upper = min(lower + 1, n - 1)
        frac = D(str(pos - lower))
        return data[lower] + (data[upper] - data[lower]) * frac

    q1 = q(0.25)
    q3 = q(0.75)
    iqr = q3 - q1
    low = q1 + (iqr * D("-1.5"))
    high = q3 + (iqr * D("1.5"))

    flags = [(p < low or p > high) for p in data]
    return {"is_outlier": flags, "low": low, "high": high}
