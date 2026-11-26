"""Daily morning data collector for weather, FX, travel advisories, and holidays."""

from __future__ import annotations

import asyncio
import logging
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any

import httpx

from . import db
from .seed_data import DESTINATIONS

logger = logging.getLogger("trip.sync")

_sync_lock = asyncio.Lock()

USER_AGENT = "WingcraftTripBot/1.0 (+https://trip.wingcraft.co)"


async def fetch_destination_weather(
    client: httpx.AsyncClient, dest: dict[str, Any], sem: asyncio.Semaphore
) -> bool:
    async with sem:
        try:
            weather_resp = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": dest["lat"],
                    "longitude": dest["lon"],
                    "current": (
                        "temperature_2m,relative_humidity_2m,apparent_temperature,"
                        "weather_code,wind_speed_10m,is_day"
                    ),
                    "daily": (
                        "weather_code,temperature_2m_max,temperature_2m_min,"
                        "precipitation_probability_max,uv_index_max,sunrise,sunset"
                    ),
                    "timezone": dest["timezone"],
                    "forecast_days": 7,
                },
            )
            weather_resp.raise_for_status()
            wdata = weather_resp.json()

            current = wdata.get("current", {})
            daily_raw = wdata.get("daily", {})
            dates = daily_raw.get("time", [])
            daily_list: list[dict[str, Any]] = []
            for i, d_str in enumerate(dates):
                daily_list.append(
                    {
                        "date": d_str,
                        "weather_code": _safe_idx(daily_raw.get("weather_code"), i),
                        "temp_max": _safe_idx(daily_raw.get("temperature_2m_max"), i),
                        "temp_min": _safe_idx(daily_raw.get("temperature_2m_min"), i),
                        "precip_prob": _safe_idx(
                            daily_raw.get("precipitation_probability_max"), i
                        ),
                        "uv_max": _safe_idx(daily_raw.get("uv_index_max"), i),
                        "sunrise": _safe_idx(daily_raw.get("sunrise"), i),
                        "sunset": _safe_idx(daily_raw.get("sunset"), i),
                    }
                )

            aqi_data: dict[str, Any] = {}
            try:
                aqi_resp = await client.get(
                    "https://air-quality-api.open-meteo.com/v1/air-quality",
                    params={
                        "latitude": dest["lat"],
                        "longitude": dest["lon"],
                        "current": "us_aqi,european_aqi,pm2_5,pm10",
                        "timezone": dest["timezone"],
                    },
                )
                if aqi_resp.status_code == 200:
                    aqi_data = aqi_resp.json().get("current", {})
            except Exception as exc:
                logger.warning("AQI fetch failed for %s: %s", dest["id"], exc)

            db.upsert_weather(dest["id"], current, daily_list, aqi_data)
            return True
        except Exception as exc:
            logger.warning("Weather fetch failed for %s: %s", dest["id"], exc)
            return False


def _safe_idx(arr: list[Any] | None, idx: int) -> Any:
    if not arr or idx >= len(arr):
        return None
    return arr[idx]


async def fetch_exchange_rates(client: httpx.AsyncClient) -> bool:
    try:
        resp = await client.get("https://open.er-api.com/v6/latest/USD")
        resp.raise_for_status()
        data = resp.json()
        rates = data.get("rates")
        if not isinstance(rates, dict) or not rates:
            return False
        db.upsert_exchange_rates(
            rates=rates,
            provider_updated_at=data.get("time_last_update_utc"),
            base_code="USD",
        )
        return True
    except Exception as exc:
        logger.warning("Exchange rates fetch failed: %s", exc)
        return False


async def fetch_us_travel_advisories(client: httpx.AsyncClient) -> int:
    """Fetch official US State Dept Travel Advisories RSS and match our countries."""
    count = 0
    try:
        resp = await client.get("https://travel.state.gov/_res/rss/TAsTWs.xml")
        resp.raise_for_status()
        root = ET.fromstring(resp.text)

        # Build lookup from lowercase country name -> set of country codes
        name_to_codes: dict[str, set[str]] = {}
        for d in DESTINATIONS:
            advisory_name = d.get("us_advisory_name", d["country_name_en"]).lower()
            name_to_codes.setdefault(advisory_name, set()).add(d["country_code"])

        level_pattern = re.compile(r"Level\s+(\d)\s*:", re.IGNORECASE)

        for item in root.findall(".//item"):
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()

            # Format is typically "Japan - Level 1: Exercise Normal Precautions"
            parts = title.split(" - ", 1)
            country_label = parts[0].strip().lower()
            matched_codes = name_to_codes.get(country_label)
            if not matched_codes:
                continue

            lvl_match = level_pattern.search(title)
            level_num = int(lvl_match.group(1)) if lvl_match else None

            for code in matched_codes:
                db.upsert_advisory(
                    country_code=code,
                    us_level=level_num,
                    us_title=title,
                    us_updated_at=pub_date,
                    us_link=link,
                )
                count += 1
    except Exception as exc:
        logger.warning("US travel advisories fetch failed: %s", exc)

    # Optional Korean MOFA OpenAPI enrichment if user configures MOFA_API_KEY
    mofa_key = os.environ.get("MOFA_API_KEY", "").strip()
    if mofa_key:
        try:
            unique_codes = sorted({d["country_code"] for d in DESTINATIONS})
            for code in unique_codes:
                r = await client.get(
                    "https://apis.data.go.kr/1262000/TravelAlarmService0404/getTravelAlarm0404List",
                    params={
                        "serviceKey": mofa_key,
                        "returnType": "JSON",
                        "numOfRows": 10,
                        "pageNo": 1,
                        "cond[country_iso_alp2::EQ]": code,
                    },
                )
                if r.status_code == 200:
                    payload = r.json()
                    items = payload.get("data") or []
                    if items:
                        first = items[0]
                        lvl = first.get("alarm_lvl")
                        remark = first.get("remark")
                        db.upsert_advisory(
                            country_code=code,
                            mofa_level=int(lvl) if str(lvl).isdigit() else None,
                            mofa_summary=remark,
                        )
        except Exception as exc:
            logger.warning("Optional MOFA API fetch failed: %s", exc)

    return count


async def fetch_public_holidays(
    client: httpx.AsyncClient, sem: asyncio.Semaphore
) -> int:
    unique_codes = sorted({d["country_code"] for d in DESTINATIONS})
    ok_count = 0

    async def _one(code: str) -> bool:
        async with sem:
            try:
                resp = await client.get(
                    f"https://date.nager.at/api/v3/NextPublicHolidays/{code}"
                )
                if resp.status_code == 200:
                    raw = resp.json()
                    trimmed = [
                        {
                            "date": h.get("date"),
                            "localName": h.get("localName"),
                            "name": h.get("name"),
                        }
                        for h in raw[:5]
                    ]
                    db.upsert_holidays(code, trimmed)
                    return True
                elif resp.status_code in (204, 404):
                    db.upsert_holidays(code, [])
                    return False
            except Exception as exc:
                logger.warning("Holiday fetch failed for %s: %s", code, exc)
            return False

    results = await asyncio.gather(*(_one(c) for c in unique_codes))
    ok_count = sum(1 for r in results if r)
    return ok_count


async def sync_all_data(trigger_type: str = "scheduled") -> dict[str, Any]:
    """Run full daily morning collection into SQLite DB."""
    if _sync_lock.locked():
        return {"status": "already_running"}

    async with _sync_lock:
        logger.info("Starting daily trip data sync (trigger=%s)", trigger_type)
        log_id = db.start_sync_log(trigger_type, len(DESTINATIONS))
        errors: list[str] = []

        sem = asyncio.Semaphore(5)
        timeout = httpx.Timeout(20.0, connect=10.0)
        headers = {"User-Agent": USER_AGENT}

        async with httpx.AsyncClient(
            timeout=timeout, headers=headers, follow_redirects=True
        ) as client:
            weather_results = await asyncio.gather(
                *(fetch_destination_weather(client, d, sem) for d in DESTINATIONS)
            )
            weather_ok = sum(1 for r in weather_results if r)
            if weather_ok < len(DESTINATIONS):
                errors.append(f"weather:{weather_ok}/{len(DESTINATIONS)}")

            fx_ok = await fetch_exchange_rates(client)
            if not fx_ok:
                errors.append("fx:failed")

            advisories_ok = await fetch_us_travel_advisories(client)
            holidays_ok = await fetch_public_holidays(client, sem)

        status = "success" if (weather_ok > 0 and fx_ok) else "partial"
        db.finish_sync_log(
            log_id=log_id,
            status=status,
            weather_ok=weather_ok,
            fx_ok=fx_ok,
            advisories_ok=advisories_ok,
            holidays_ok=holidays_ok,
            error_summary=", ".join(errors) if errors else None,
        )
        logger.info(
            "Sync complete: status=%s weather=%d/%d fx=%s advisories=%d holidays=%d",
            status,
            weather_ok,
            len(DESTINATIONS),
            fx_ok,
            advisories_ok,
            holidays_ok,
        )
        return {
            "status": status,
            "weather_ok": weather_ok,
            "weather_total": len(DESTINATIONS),
            "fx_ok": fx_ok,
            "advisories_ok": advisories_ok,
            "holidays_ok": holidays_ok,
        }


def is_db_stale(max_age_hours: float = 18.0) -> bool:
    latest = db.get_latest_sync_log()
    if not latest or latest.get("status") not in ("success", "partial"):
        return True
    finished = latest.get("finished_at")
    if not finished:
        return True
    try:
        dt = datetime.fromisoformat(finished)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        age_hours = (datetime.now(timezone.utc) - dt).total_seconds() / 3600.0
        return age_hours > max_age_hours
    except Exception:
        return True
