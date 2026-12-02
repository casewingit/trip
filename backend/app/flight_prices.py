"""Travelpayouts (Aviasales) Data API v3 price summary and gauge logic (issue #5, phase 5-B).

Official affiliate data API (cached round-trip fares across upcoming dates).
No scraping, no fabricated fares when unconfigured, and tokens are never logged.
"""

from __future__ import annotations

import math
import os
from datetime import datetime
from statistics import median
from typing import Any
from urllib.parse import quote
from zoneinfo import ZoneInfo

TRAVELPAYOUTS_ENDPOINT = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates"
AVIASALES_BASE = "https://www.aviasales.com"
MIN_HISTORY_DAYS = 7
LOW_THRESHOLD_PCT = -10
HIGH_THRESHOLD_PCT = 10


def _percentile(sorted_vals: list[int], pct: float) -> int:
    if not sorted_vals:
        return 0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    idx = (len(sorted_vals) - 1) * pct
    lo = math.floor(idx)
    hi = math.ceil(idx)
    if lo == hi:
        return sorted_vals[lo]
    return round(sorted_vals[lo] + (sorted_vals[hi] - sorted_vals[lo]) * (idx - lo))


def _safe_affiliate_path(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    if not cleaned.startswith("/search/"):
        return None
    if any(ch in cleaned for ch in ("\r", "\n", " ")):
        return None
    return cleaned


def build_affiliate_url(affiliate_path: str | None, marker: str | None) -> str | None:
    path = _safe_affiliate_path(affiliate_path)
    clean_marker = (marker or "").strip()
    if not path or not clean_marker:
        return None
    sep = "&" if "?" in path else "?"
    return f"{AVIASALES_BASE}{path}{sep}marker={quote(clean_marker, safe='')}"


def summarize_travelpayouts_offers(payload: dict[str, Any]) -> dict[str, Any] | None:
    """Summarize raw Travelpayouts v3/prices_for_dates response into a daily route snapshot."""
    if not isinstance(payload, dict) or payload.get("success") is False:
        return None
    rows = payload.get("data")
    if not isinstance(rows, list):
        return None

    valid: list[dict[str, Any]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        raw_price = row.get("price")
        if isinstance(raw_price, bool) or not isinstance(raw_price, (int, float)):
            continue
        price = round(raw_price)
        if price <= 0:
            continue
        valid.append({**row, "_price": price})

    if not valid:
        return None

    valid.sort(key=lambda r: r["_price"])
    best = valid[0]
    prices = [r["_price"] for r in valid]
    direct_prices = [
        r["_price"]
        for r in valid
        if r.get("transfers") == 0 and (r.get("return_transfers") in (0, None))
    ]
    transfers = best.get("transfers")
    if isinstance(transfers, bool) or not isinstance(transfers, int) or transfers < 0:
        transfers = None
    airline = best.get("airline")
    if not isinstance(airline, str) or not airline.strip():
        airline = None
    else:
        airline = airline.strip().upper()[:8]

    return {
        "min_price": prices[0],
        "median_price": round(median(prices)),
        "p25_price": _percentile(prices, 0.25),
        "p75_price": _percentile(prices, 0.75),
        "sample_count": len(prices),
        "direct_min_price": direct_prices[0] if direct_prices else None,
        "transfers": transfers,
        "airline": airline,
        "affiliate_path": _safe_affiliate_path(best.get("link")),
    }


def _gauge_position(today_price: int, typical_price: int) -> int:
    """Map today/typical ratio into [6, 94] so -10%..+10% aligns with the middle 33..67 band."""
    if typical_price <= 0:
        return 50
    low_bound = typical_price * 0.70
    span = typical_price * 0.60
    raw = ((today_price - low_bound) / span) * 100.0
    return max(6, min(94, round(raw)))


def build_flight_price_view(
    history_rows: list[dict[str, Any]],
    *,
    currency: str,
    token_configured: bool | None = None,
    marker: str | None = None,
    today: str | None = None,
) -> dict[str, Any]:
    """Build API payload for the flight price & market-gauge module.

    ``history_rows`` must be ordered newest-first for the requested (origin, dest, currency).
    """
    if token_configured is None:
        token_configured = bool(os.environ.get("TRAVELPAYOUTS_API_TOKEN", "").strip())
    if marker is None:
        marker = os.environ.get("TRAVELPAYOUTS_MARKER", "").strip()

    if not history_rows:
        return {
            "state": "unavailable" if token_configured else "not_configured",
            "provider": "Travelpayouts (Aviasales)",
            "currency": currency,
        }

    latest = history_rows[0]
    today_price = int(latest["min_price"])
    if today_price <= 0:
        return {
            "state": "unavailable" if token_configured else "not_configured",
            "provider": "Travelpayouts (Aviasales)",
            "currency": currency,
        }

    valid_history = [int(r["min_price"]) for r in history_rows if int(r.get("min_price") or 0) > 0]
    if len(valid_history) >= MIN_HISTORY_DAYS:
        typical_price = round(median(valid_history))
        baseline_kind = "history_days"
        baseline_count = len(valid_history)
        baseline_label = f"최근 {baseline_count}일 평균 시세"
    else:
        typical_price = int(latest.get("median_price") or today_price)
        baseline_kind = "upcoming_samples"
        baseline_count = int(latest.get("sample_count") or 1)
        baseline_label = "향후 일정 평균 시세"

    diff_pct = round(((today_price - typical_price) / typical_price) * 100) if typical_price > 0 else 0
    if diff_pct <= LOW_THRESHOLD_PCT:
        status = "low"
        status_label = f"평균보다 {abs(diff_pct)}% 저렴"
    elif diff_pct >= HIGH_THRESHOLD_PCT:
        status = "high"
        status_label = f"평균보다 {diff_pct}% 비쌈"
    else:
        status = "typical"
        status_label = "평균 수준"

    direct_min = latest.get("direct_min_price")
    direct_min_int = int(direct_min) if isinstance(direct_min, int) and direct_min > 0 else None
    transfers = latest.get("transfers")
    is_direct = transfers == 0 if isinstance(transfers, int) else None

    today_str = today or datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
    is_stale = str(latest["observed_date"]) < today_str

    return {
        "state": "available",
        "provider": "Travelpayouts (Aviasales)",
        "currency": currency,
        "observed_date": latest["observed_date"],
        "fetched_at": latest["fetched_at"],
        "is_stale": is_stale,
        "today_price": today_price,
        "typical_price": typical_price,
        "diff_pct": diff_pct,
        "status": status,
        "status_label": status_label,
        "gauge_position": _gauge_position(today_price, typical_price),
        "baseline_kind": baseline_kind,
        "baseline_count": baseline_count,
        "baseline_label": baseline_label,
        "direct_min_price": direct_min_int,
        "is_direct": is_direct,
        "airline": latest.get("airline"),
        "affiliate_url": build_affiliate_url(latest.get("affiliate_path"), marker),
    }
