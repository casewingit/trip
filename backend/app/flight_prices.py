"""Travelpayouts (Aviasales) Data API v3 realistic flight price summary and gauge logic (issue #5, phase 5-B).

Official affiliate data API (cached round-trip fares across upcoming dates).
Uses near-term departures (+1 to +30 days), regional stay-length bands, and lower-quartile (p25)
to median price ranges with apple-to-apple comparisons against annual p25 or rolling daily p25 history.
No scraping, no fabricated fares when unconfigured, and tokens are never logged.
"""

from __future__ import annotations

import math
import os
from datetime import date, datetime, timedelta
from statistics import median
from typing import Any
from urllib.parse import quote
from zoneinfo import ZoneInfo

TRAVELPAYOUTS_ENDPOINT = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates"
AVIASALES_BASE = "https://www.aviasales.com"
MIN_HISTORY_DAYS = 7
LOW_THRESHOLD_PCT = -10
HIGH_THRESHOLD_PCT = 10

NEAR_MIN_LEAD_DAYS = 1
NEAR_MAX_LEAD_DAYS = 30
RELAXED_MIN_NIGHTS = 2
RELAXED_MAX_NIGHTS = 21
MIN_BAND_SAMPLES = 3

SHORT_HAUL_COUNTRIES = frozenset({"JP", "TW", "HK", "CN"})
MEDIUM_HAUL_COUNTRIES = frozenset({"VN", "TH", "SG", "PH", "ID", "MY", "GU", "AE"})


def stay_band_for_country(country_code: str | None) -> tuple[int, int, str]:
    """Return (min_nights, max_nights, Korean label) based on Korean traveler stay norms."""
    code = (country_code or "").upper()
    if code in SHORT_HAUL_COUNTRIES:
        return (2, 5, "2~5박")
    if code in MEDIUM_HAUL_COUNTRIES:
        return (3, 7, "3~7박")
    return (5, 14, "5~14박")


def default_search_dates(country_code: str | None, today: date | None = None) -> tuple[str, str]:
    """Return tomorrow-anchored (depart_iso, return_iso) dates based on regional stay norms."""
    base = today or datetime.now(ZoneInfo("Asia/Seoul")).date()
    code = (country_code or "").upper()
    lead_days = NEAR_MIN_LEAD_DAYS
    if code in SHORT_HAUL_COUNTRIES:
        nights = 3
    elif code in MEDIUM_HAUL_COUNTRIES:
        nights = 4
    else:
        nights = 7
    depart = base + timedelta(days=lead_days)
    ret = depart + timedelta(days=nights)
    return depart.isoformat(), ret.isoformat()


def near_departure_months(today: date) -> list[str]:
    """Unique YYYY-MM strings covering today+1d through today+30d."""
    start = today + timedelta(days=NEAR_MIN_LEAD_DAYS)
    end = today + timedelta(days=NEAR_MAX_LEAD_DAYS)
    months: list[str] = []
    cur_y, cur_m = start.year, start.month
    while (cur_y, cur_m) <= (end.year, end.month):
        months.append(f"{cur_y:04d}-{cur_m:02d}")
        if cur_m == 12:
            cur_y, cur_m = cur_y + 1, 1
        else:
            cur_m += 1
    return months


def window_month_label(today: date, stay_label: str) -> str:
    """Human-readable departure + stay label, e.g. '12~1월 출발, 2~5박 왕복'."""
    start = today + timedelta(days=NEAR_MIN_LEAD_DAYS)
    end = today + timedelta(days=NEAR_MAX_LEAD_DAYS)
    if start.month == end.month:
        month_part = f"{start.month}월 출발"
    else:
        month_part = f"{start.month}~{end.month}월 출발"
    return f"{month_part}, {stay_label} 왕복"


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


def _parse_iso_date(value: Any) -> date | None:
    if not isinstance(value, str) or len(value) < 10:
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def build_affiliate_url(affiliate_path: str | None, marker: str | None) -> str | None:
    path = _safe_affiliate_path(affiliate_path)
    clean_marker = (marker or "").strip()
    if not path or not clean_marker:
        return None
    sep = "&" if "?" in path else "?"
    return f"{AVIASALES_BASE}{path}{sep}marker={quote(clean_marker, safe='')}"


def _extract_valid_offers(rows: list[Any]) -> list[dict[str, Any]]:
    valid: list[dict[str, Any]] = []
    seen: set[tuple[Any, ...]] = set()
    for row in rows:
        if not isinstance(row, dict):
            continue
        raw_price = row.get("price")
        if isinstance(raw_price, bool) or not isinstance(raw_price, (int, float)):
            continue
        price = round(raw_price)
        if price <= 0:
            continue
        dep = _parse_iso_date(row.get("departure_at"))
        ret = _parse_iso_date(row.get("return_at"))
        nights = (ret - dep).days if (dep and ret and ret > dep) else None
        key = (price, dep, ret, row.get("airline"), row.get("transfers"), row.get("link"))
        if key in seen:
            continue
        seen.add(key)
        valid.append({**row, "_price": price, "_depart": dep, "_return": ret, "_nights": nights})
    return valid


def _filter_by_stay(offers: list[dict[str, Any]], min_nights: int, max_nights: int) -> list[dict[str, Any]]:
    strict = [
        o for o in offers
        if o["_nights"] is not None and min_nights <= o["_nights"] <= max_nights
    ]
    if len(strict) >= MIN_BAND_SAMPLES:
        return strict
    relaxed = [
        o for o in offers
        if o["_nights"] is not None and RELAXED_MIN_NIGHTS <= o["_nights"] <= RELAXED_MAX_NIGHTS
    ]
    if relaxed:
        return relaxed
    # Offers without return_at metadata (e.g. minimal fixtures) fall back cleanly.
    return strict or offers


def _is_direct_offer(offer: dict[str, Any]) -> bool:
    return offer.get("transfers") == 0 and (offer.get("return_transfers") in (0, None))


def _summarize_pool(pool: list[dict[str, Any]], *, pick_closest_to_p25: bool) -> dict[str, Any] | None:
    if not pool:
        return None
    ordered = sorted(pool, key=lambda r: r["_price"])
    prices = [r["_price"] for r in ordered]
    p25 = _percentile(prices, 0.25)
    p75 = _percentile(prices, 0.75)
    med = round(median(prices))

    if pick_closest_to_p25:
        rep = min(
            ordered,
            key=lambda r: (abs(r["_price"] - p25), 0 if _is_direct_offer(r) else 1, r["_price"]),
        )
    else:
        rep = ordered[0]

    direct_prices = [r["_price"] for r in ordered if _is_direct_offer(r)]
    transfers = rep.get("transfers")
    if isinstance(transfers, bool) or not isinstance(transfers, int) or transfers < 0:
        transfers = None
    airline = rep.get("airline")
    if not isinstance(airline, str) or not airline.strip():
        airline = None
    else:
        airline = airline.strip().upper()[:8]

    return {
        "min_price": prices[0],
        "median_price": med,
        "p25_price": p25,
        "p75_price": p75,
        "sample_count": len(prices),
        "direct_min_price": direct_prices[0] if direct_prices else None,
        "transfers": transfers,
        "airline": airline,
        "affiliate_path": _safe_affiliate_path(rep.get("link")),
        "sample_depart_date": rep["_depart"].isoformat() if rep.get("_depart") else None,
        "sample_return_date": rep["_return"].isoformat() if rep.get("_return") else None,
    }


def summarize_travelpayouts_offers(payload: dict[str, Any]) -> dict[str, Any] | None:
    """Summarize a single raw Travelpayouts v3/prices_for_dates response (legacy helper)."""
    if not isinstance(payload, dict) or payload.get("success") is False:
        return None
    rows = payload.get("data")
    if not isinstance(rows, list):
        return None
    valid = _extract_valid_offers(rows)
    return _summarize_pool(valid, pick_closest_to_p25=False)


def summarize_realistic_offers(
    near_rows: list[Any],
    annual_rows: list[Any],
    *,
    today: date,
    country_code: str | None = None,
) -> dict[str, Any] | None:
    """Summarize near-term (+1..+30d, regional stay band) p25..median fare alongside annual p25 baseline."""
    min_nights, max_nights, stay_label = stay_band_for_country(country_code)
    start_date = today + timedelta(days=NEAR_MIN_LEAD_DAYS)
    end_date = today + timedelta(days=NEAR_MAX_LEAD_DAYS)

    near_valid = _extract_valid_offers(near_rows)
    annual_valid = _extract_valid_offers(annual_rows)

    # Combine near + annual rows when selecting near-term departures in case annual payload holds extra near dates.
    combined_near = [
        o for o in _extract_valid_offers([*near_rows, *annual_rows])
        if o["_depart"] is not None and start_date <= o["_depart"] <= end_date
    ]
    near_pool = _filter_by_stay(combined_near, min_nights, max_nights) if combined_near else []

    annual_pool = _filter_by_stay(annual_valid or near_valid, min_nights, max_nights) if (annual_valid or near_valid) else []
    annual_summary = _summarize_pool(annual_pool, pick_closest_to_p25=True) if annual_pool else None

    if near_pool:
        summary = _summarize_pool(near_pool, pick_closest_to_p25=True)
        window_label = window_month_label(today, stay_label)
    elif annual_summary:
        # Rare route with zero cached near-term offers: fall back cleanly to stay-filtered annual pool.
        summary = dict(annual_summary)
        window_label = f"향후 일정, {stay_label} 왕복"
    else:
        return None

    assert summary is not None
    summary["annual_p25_price"] = annual_summary["p25_price"] if annual_summary else summary["p25_price"]
    summary["window_label"] = window_label
    return summary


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
    country_code: str | None = None,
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
    today_price = int(latest.get("p25_price") or latest.get("min_price") or 0)
    if today_price <= 0:
        return {
            "state": "unavailable" if token_configured else "not_configured",
            "provider": "Travelpayouts (Aviasales)",
            "currency": currency,
        }
    raw_median = int(latest.get("median_price") or 0)
    price_low = today_price
    price_high = raw_median if raw_median > price_low else price_low

    valid_history_p25 = [
        int(r.get("p25_price") or r.get("min_price") or 0)
        for r in history_rows
        if int(r.get("p25_price") or r.get("min_price") or 0) > 0
    ]
    annual_p25 = int(latest.get("annual_p25_price") or 0)

    if len(valid_history_p25) >= MIN_HISTORY_DAYS:
        typical_price = round(median(valid_history_p25))
        baseline_kind = "history_days"
        baseline_count = len(valid_history_p25)
        baseline_label = f"최근 {baseline_count}일 평균 시세"
    elif annual_p25 > 0:
        typical_price = annual_p25
        baseline_kind = "annual_p25"
        baseline_count = int(latest.get("sample_count") or 1)
        baseline_label = "연간 평균 시세"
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

    dep_date = _parse_iso_date(latest.get("sample_depart_date"))
    ret_date = _parse_iso_date(latest.get("sample_return_date"))
    today_obj = date.fromisoformat(today_str)
    if dep_date and ret_date and dep_date >= today_obj and ret_date > dep_date:
        valid_depart_iso, valid_return_iso = dep_date.isoformat(), ret_date.isoformat()
    else:
        valid_depart_iso, valid_return_iso = None, None

    window_label = latest.get("window_label")
    if not window_label and country_code:
        _, _, stay_label = stay_band_for_country(country_code)
        obs_date = _parse_iso_date(latest.get("observed_date")) or today_obj
        window_label = window_month_label(obs_date, stay_label)

    return {
        "state": "available",
        "provider": "Travelpayouts (Aviasales)",
        "currency": currency,
        "observed_date": latest["observed_date"],
        "fetched_at": latest["fetched_at"],
        "is_stale": is_stale,
        "window_label": window_label,
        "depart_date": valid_depart_iso,
        "return_date": valid_return_iso,
        "today_price": today_price,
        "price_low": price_low,
        "price_high": price_high,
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
