"""Daily morning data collector for weather, FX, travel advisories, and holidays."""

from __future__ import annotations

import asyncio
import logging
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any
from zoneinfo import ZoneInfo

import httpx

from . import db
from .airports import DEST_AIRPORTS, ORIGIN_AIRPORTS
from .flight_prices import (
    MIN_BAND_SAMPLES,
    TRAVELPAYOUTS_ENDPOINT,
    near_departure_months,
    summarize_realistic_offers,
)
from .seed_data import DESTINATIONS

logger = logging.getLogger("trip.sync")

_sync_lock = asyncio.Lock()

USER_AGENT = "TripWikiBot/1.0 (+https://tripwiki.wingcraft.co)"


def _open_meteo_endpoint(kind: str) -> tuple[str, dict[str, str]]:
    api_key = os.getenv("OPEN_METEO_API_KEY", "").strip()
    if kind == "aqi":
        base = "https://customer-air-quality-api.open-meteo.com/v1/air-quality" if api_key else "https://air-quality-api.open-meteo.com/v1/air-quality"
    else:
        base = "https://customer-api.open-meteo.com/v1/forecast" if api_key else "https://api.open-meteo.com/v1/forecast"
    return base, ({"apikey": api_key} if api_key else {})


async def fetch_destination_weather(
    client: httpx.AsyncClient, dest: dict[str, Any], sem: asyncio.Semaphore
) -> bool:
    async with sem:
        try:
            forecast_url, auth_params = _open_meteo_endpoint("forecast")
            weather_resp = await client.get(
                forecast_url,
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
                    **auth_params,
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
                aqi_url, aqi_auth = _open_meteo_endpoint("aqi")
                aqi_resp = await client.get(
                    aqi_url,
                    params={
                        "latitude": dest["lat"],
                        "longitude": dest["lon"],
                        "current": "us_aqi,european_aqi,pm2_5,pm10",
                        "timezone": dest["timezone"],
                        **aqi_auth,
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
            if d["country_code"] in ("US", "GU"):
                continue  # US State Dept covers foreign destinations only.
            advisory_name = d.get("us_advisory_name", d["country_name_en"]).lower()
            name_to_codes.setdefault(advisory_name, set()).add(d["country_code"])

        for alias in ("turkey", "türkiye", "turkiye"):
            name_to_codes.setdefault(alias, set()).add("TR")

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

    return count


MOFA_ENDPOINTS = {
    'mofa': 'TravelAlarmService0404/getTravelAlarm0404List',
    'mofa_special': 'SptravelWarningServiceV2/getSptravelWarningListV2',
}


async def _mofa_rows(client, code, provider, key):
    """Read a whole country before publishing. Both documented JSON envelopes occur."""
    rows = []
    expected = None
    seen = set()
    for page in range(1, 101):
        response = await client.get('https://apis.data.go.kr/1262000/' + MOFA_ENDPOINTS[provider], params={
            'ServiceKey': key, 'returnType': 'JSON', 'numOfRows': 100, 'pageNo': page,
            'cond[country_iso_alp2::EQ]': code,
        })
        response.raise_for_status()
        envelope = response.json()
        root = envelope.get('response', envelope)
        header = root.get('header', root)
        if str(header.get('resultCode', '0')) not in ('0', '00', '0000'):
            raise ValueError('provider returned an error')
        body = root.get('body', root)
        total = int(body.get('matchCount', body.get('totalCount', -1)))
        if total < 0 or (expected is not None and total != expected) or int(body.get('pageNo', page)) != page:
            raise ValueError('incomplete or changing snapshot')
        expected = total
        if 'data' in body:
            batch = body['data']
        else:
            items = body.get('items')
            batch = items.get('item', []) if isinstance(items, dict) else items
        if batch in (None, '') and total == 0:
            batch = []
        if isinstance(batch, dict):
            batch = [batch]
        if not isinstance(batch, list):
            raise ValueError('malformed page')
        for row in batch:
            if row.get('country_iso_alp2') != code:
                raise ValueError('unexpected country')
            fingerprint = tuple(sorted((k, str(v)) for k, v in row.items()))
            if fingerprint in seen:
                raise ValueError('duplicate page/row')
            seen.add(fingerprint)
            rows.append(row)
        if len(rows) == total:
            return rows
        if not batch or len(rows) > total:
            break
    raise ValueError('incomplete pagination')


async def fetch_mofa_advisories(client: httpx.AsyncClient) -> None:
    key = os.environ.get('MOFA_API_KEY', '').strip()
    if not key:
        return
    for code in sorted({d['country_code'] for d in DESTINATIONS}):
        for provider in MOFA_ENDPOINTS:
            try:
                rows = await _mofa_rows(client, code, provider, key)
            except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
                # Never log the URL/exception: query contains a service key.
                logger.warning('Incomplete %s snapshot for %s', provider, code)
                rows = None
            db.save_advisory_feed(code, provider, rows)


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
                    if not isinstance(raw, list) or not all(isinstance(h, dict) and h.get("date") for h in raw):
                        raise ValueError("invalid holiday data")
                    # Keep every upcoming entry with its scope; city filtering and
                    # the 5-item limit happen per destination in holidays.city_holidays.
                    trimmed = [
                        {
                            "date": h.get("date"),
                            "localName": h.get("localName"),
                            "name": h.get("name"),
                            "global": h.get("global", True),
                            "counties": h.get("counties") or [],
                            "types": h.get("types") or [],
                        }
                        for h in raw
                    ]
                    db.upsert_holidays(code, trimmed, "has_events" if trimmed else "confirmed_empty")
                    return True
                elif resp.status_code in (204, 404):
                    db.upsert_holidays(code, [], "unsupported")
                    return False
            except Exception as exc:
                logger.warning("Holiday fetch failed for %s: %s", code, exc)
            db.upsert_holidays(code, [], "unavailable", preserve_existing_on_error=True)
            return False

    results = await asyncio.gather(*(_one(c) for c in unique_codes))
    ok_count = sum(1 for r in results if r)
    return ok_count


async def fetch_flight_prices(
    client: httpx.AsyncClient, sem: asyncio.Semaphore
) -> int:
    """Fetch direct-first near-term (+1..+30d) and annual round-trip snapshots from Travelpayouts v3."""
    token = os.environ.get("TRAVELPAYOUTS_API_TOKEN", "").strip()
    if not token:
        return 0

    origin_code = ORIGIN_AIRPORTS["KR"]["code"]
    currency = "KRW"
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    observed_date = today.isoformat()
    months = near_departure_months(today)

    # Map each unique destination airport code to its country code for regional stay-length bands.
    code_to_country: dict[str, str] = {}
    for dest in DESTINATIONS:
        airport = DEST_AIRPORTS.get(dest["id"])
        if airport and airport["code"] != origin_code:
            code_to_country.setdefault(airport["code"], dest["country_code"])

    async def _query(
        dest_code: str,
        departure_at: str | None,
        *,
        direct: bool,
    ) -> list[Any]:
        params: dict[str, Any] = {
            "origin": origin_code,
            "destination": dest_code,
            "currency": currency.lower(),
            "one_way": "false",
            "direct": "true" if direct else "false",
            "sorting": "price",
            "limit": 1000,
            "unique": "false",
        }
        if departure_at:
            params["departure_at"] = departure_at
        resp = await client.get(
            TRAVELPAYOUTS_ENDPOINT,
            params=params,
            headers={"X-Access-Token": token},
        )
        if resp.status_code != 200:
            logger.warning(
                "Flight price fetch returned HTTP %s for %s->%s (%s, direct=%s)",
                resp.status_code,
                origin_code,
                dest_code,
                departure_at or "annual",
                direct,
            )
            return []
        payload = resp.json()
        if not isinstance(payload, dict) or payload.get("success") is False:
            return []
        rows = payload.get("data")
        return rows if isinstance(rows, list) else []

    async def _one(dest_code: str, country_code: str) -> bool:
        async with sem:
            try:
                direct_near: list[Any] = []
                for ym in months:
                    direct_near.extend(await _query(dest_code, ym, direct=True))
                direct_annual = await _query(dest_code, None, direct=True)
                summary = summarize_realistic_offers(
                    direct_near,
                    direct_annual,
                    today=today,
                    country_code=country_code,
                    prefer_direct=True,
                )
                # Fall back to all flights (direct + <=1 stop preferred) only when direct near-term supply is sparse.
                if not summary or summary.get("near_sample_count", 0) < MIN_BAND_SAMPLES:
                    all_near: list[Any] = list(direct_near)
                    for ym in months:
                        all_near.extend(await _query(dest_code, ym, direct=False))
                    all_annual = [*direct_annual, *(await _query(dest_code, None, direct=False))]
                    summary = summarize_realistic_offers(
                        all_near,
                        all_annual,
                        today=today,
                        country_code=country_code,
                        prefer_direct=True,
                    )
                if not summary:
                    logger.info("Flight price empty for %s->%s", origin_code, dest_code)
                    return False
                db.upsert_flight_price_snapshot(
                    origin_code, dest_code, currency, observed_date, summary
                )
                return True
            except (httpx.HTTPError, ValueError, TypeError, KeyError):
                # Never log request/exception details that could carry headers.
                logger.warning("Flight price fetch failed for %s->%s", origin_code, dest_code)
                return False

    results = await asyncio.gather(
        *(_one(code, country) for code, country in sorted(code_to_country.items()))
    )
    return sum(1 for ok in results if ok)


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
            await fetch_mofa_advisories(client)
            holidays_ok = await fetch_public_holidays(client, sem)
            flights_ok = await fetch_flight_prices(client, sem)

        flights_total = len({
            info["code"]
            for info in DEST_AIRPORTS.values()
            if info["code"] != ORIGIN_AIRPORTS["KR"]["code"]
        })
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
            "Sync complete: status=%s weather=%d/%d fx=%s advisories=%d holidays=%d flights=%d/%d",
            status,
            weather_ok,
            len(DESTINATIONS),
            fx_ok,
            advisories_ok,
            holidays_ok,
            flights_ok,
            flights_total,
        )
        return {
            "status": status,
            "weather_ok": weather_ok,
            "weather_total": len(DESTINATIONS),
            "fx_ok": fx_ok,
            "advisories_ok": advisories_ok,
            "holidays_ok": holidays_ok,
            "flights_ok": flights_ok,
            "flights_total": flights_total,
        }


async def refresh_destination_weather(dest: dict[str, Any]) -> bool:
    """On-demand single-city weather refresh; preserves existing SQLite cache on failure."""
    timeout = httpx.Timeout(12.0, connect=6.0)
    headers = {"User-Agent": USER_AGENT}
    sem = asyncio.Semaphore(1)
    async with httpx.AsyncClient(timeout=timeout, headers=headers, follow_redirects=True) as client:
        return await fetch_destination_weather(client, dest, sem)


async def refresh_exchange_rates() -> bool:
    """On-demand FX refresh; preserves existing SQLite cache on failure."""
    timeout = httpx.Timeout(12.0, connect=6.0)
    headers = {"User-Agent": USER_AGENT}
    async with httpx.AsyncClient(timeout=timeout, headers=headers, follow_redirects=True) as client:
        return await fetch_exchange_rates(client)


def is_db_stale(max_age_hours: float = 18.0) -> bool:
    latest = db.get_latest_sync_log()
    if not latest or latest.get("status") not in ("success", "partial"):
        return True
    if len(db.get_all_weather_summary()) < len(DESTINATIONS):
        return True
    if os.environ.get("TRAVELPAYOUTS_API_TOKEN", "").strip() and db.needs_flight_p75_upgrade():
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
