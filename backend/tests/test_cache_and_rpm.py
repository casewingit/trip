"""Tests for morning cache-first serving, stale fallback, RPM limiting, freshness metadata, and 6 new cities (#27)."""

from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta, timezone

import httpx
import pytest

from app import db, main, sync_service
from app.holidays import city_holidays
from app.rate_limit import CooldownTracker, SlidingWindowRateLimiter
from app.seed_data import DESTINATION_MAP


def _seed_weather(dest_id: str, temp: float = 18.5, fetched_at: str | None = None) -> None:
    db.upsert_weather(
        dest_id,
        {"temperature_2m": temp, "weather_code": 1, "relative_humidity_2m": 55, "wind_speed_10m": 8},
        [{"date": "2026-12-02", "weather_code": 1, "temp_max": temp + 3, "temp_min": temp - 4, "precip_prob": 10, "uv_max": 3}],
        {"us_aqi": 35, "pm2_5": 8.0, "pm10": 15.0},
    )
    if fetched_at:
        with db.get_conn() as conn:
            conn.execute("UPDATE weather_snapshots SET fetched_at = ? WHERE destination_id = ?", (fetched_at, dest_id))
        db.bump_cache_version()


def _seed_fx(krw_rate: float = 1400.0, fetched_at: str | None = None) -> None:
    db.upsert_exchange_rates({"USD": 1.0, "KRW": krw_rate, "JPY": 150.0, "AUD": 1.5, "CNY": 7.2, "VND": 25000.0, "THB": 34.0, "MYR": 4.4}, "Tue, 02 Dec 2026 00:00:01 +0000")
    if fetched_at:
        with db.get_conn() as conn:
            conn.execute("UPDATE exchange_rates SET fetched_at = ? WHERE base_code = 'USD'", (fetched_at,))
        db.bump_cache_version()


def test_response_cache_hits_and_invalidates_on_db_write(api):
    _seed_weather("jp-tokyo", temp=12.0)
    r1 = api.get("/api/trip", params={"to": "jp-tokyo", "from": "KR"})
    assert r1.status_code == 200
    assert r1.headers["x-tripwiki-cache"] == "MISS"
    assert "stale-while-revalidate" in r1.headers["cache-control"]
    assert r1.json()["weather"]["current"]["temperature_2m"] == 12.0

    r2 = api.get("/api/trip", params={"to": "jp-tokyo", "from": "KR"})
    assert r2.status_code == 200
    assert r2.headers["x-tripwiki-cache"] == "HIT"

    # Updating SQLite bumps cache version so the next read serves fresh data immediately.
    _seed_weather("jp-tokyo", temp=15.0)
    r3 = api.get("/api/trip", params={"to": "jp-tokyo", "from": "KR"})
    assert r3.headers["x-tripwiki-cache"] == "MISS"
    assert r3.json()["weather"]["current"]["temperature_2m"] == 15.0

    b1 = api.get("/api/bootstrap")
    b2 = api.get("/api/bootstrap")
    assert b1.headers["x-tripwiki-cache"] == "MISS"
    assert b2.headers["x-tripwiki-cache"] == "HIT"
    assert b2.json()["sync"]["cache_mode"] == "morning_cache"


def test_holiday_sync_error_preserves_last_good_cache(api, monkeypatch):
    soon = (date.today() + timedelta(days=20)).isoformat()
    db.upsert_holidays(
        "MY",
        [{"date": soon, "name": "National Day", "localName": "Hari Kebangsaan", "global": True, "counties": [], "types": ["Public"]}],
        "has_events",
    )
    monkeypatch.setattr(sync_service, "DESTINATIONS", [DESTINATION_MAP["my-kualalumpur"]])

    async def run_failed_fetch():
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(503))) as client:
            return await sync_service.fetch_public_holidays(client, asyncio.Semaphore(1))

    assert asyncio.run(run_failed_fetch()) == 0
    payload = api.get("/api/trip", params={"to": "my-kualalumpur", "from": "KR"}).json()
    assert payload["holidays_state"] == "has_events"
    assert len(payload["holidays"]) == 1
    assert payload["holidays"][0]["date"] == soon


def test_sliding_window_limiter_and_cooldown_unit():
    now = [100.0]
    limiter = SlidingWindowRateLimiter(clock=lambda: now[0])
    assert limiter.allow("k", 2, 60.0).allowed is True
    assert limiter.allow("k", 2, 60.0).allowed is True
    denied = limiter.allow("k", 2, 60.0)
    assert denied.allowed is False and denied.retry_after == 60
    now[0] += 61.0
    assert limiter.allow("k", 2, 60.0).allowed is True

    cd = CooldownTracker(clock=lambda: now[0])
    assert cd.check("w:tokyo", 180.0) == (True, 0)
    cd.mark("w:tokyo")
    ok, wait = cd.check("w:tokyo", 180.0)
    assert ok is False and wait == 180
    now[0] += 181.0
    assert cd.check("w:tokyo", 180.0) == (True, 0)


def test_realtime_refresh_cooldown_and_rpm_fallback_to_cache(api, monkeypatch):
    _seed_weather("jp-tokyo", temp=10.0)
    _seed_fx(krw_rate=1380.0)
    monkeypatch.setenv("REALTIME_REFRESH_RPM", "10")
    monkeypatch.setenv("REALTIME_CLIENT_RPM", "2")
    monkeypatch.setenv("REALTIME_COOLDOWN_SEC", "180")

    calls = {"weather": 0, "fx": 0}

    async def fake_weather(dest):
        calls["weather"] += 1
        _seed_weather(dest["id"], temp=14.0)
        return True

    async def fake_fx():
        calls["fx"] += 1
        _seed_fx(krw_rate=1420.0)
        return True

    monkeypatch.setattr(main, "refresh_destination_weather", fake_weather)
    monkeypatch.setattr(main, "refresh_exchange_rates", fake_fx)

    # 1) First weather refresh succeeds
    r1 = api.post("/api/trip/refresh", params={"to": "jp-tokyo", "from": "KR", "scope": "weather"})
    assert r1.status_code == 200
    body1 = r1.json()
    assert body1["refresh"]["status"] == "refreshed"
    assert body1["briefing"]["weather"]["current"]["temperature_2m"] == 14.0
    assert calls["weather"] == 1

    # 2) Immediate second weather refresh hits cooldown and returns cached briefing without upstream call
    r2 = api.post("/api/trip/refresh", params={"to": "jp-tokyo", "from": "KR", "scope": "weather"})
    assert r2.status_code == 200
    body2 = r2.json()
    assert body2["refresh"]["status"] == "cooldown"
    assert body2["refresh"]["retry_after_sec"] > 0
    assert body2["briefing"]["weather"]["current"]["temperature_2m"] == 14.0
    assert calls["weather"] == 1

    # 3) Different target (fx) consumes 2nd client RPM slot
    r3 = api.post("/api/trip/refresh", params={"to": "jp-tokyo", "from": "KR", "scope": "fx"})
    assert r3.status_code == 200
    assert r3.json()["refresh"]["status"] == "refreshed"
    assert calls["fx"] == 1

    # 4) Third distinct target within 1 minute hits client RPM limit (2/min) -> graceful cache fallback
    _seed_weather("cn-beijing", temp=3.0)
    r4 = api.post("/api/trip/refresh", params={"to": "cn-beijing", "from": "KR", "scope": "weather"})
    assert r4.status_code == 200
    body4 = r4.json()
    assert body4["refresh"]["status"] == "rate_limited"
    assert body4["briefing"]["weather"]["current"]["temperature_2m"] == 3.0
    assert calls["weather"] == 1


def test_realtime_refresh_global_rpm_and_upstream_failure_preserve_cache(api, monkeypatch):
    _seed_weather("vn-hanoi", temp=22.0)
    _seed_weather("au-melbourne", temp=19.0)
    monkeypatch.setenv("REALTIME_REFRESH_RPM", "1")
    monkeypatch.setenv("REALTIME_CLIENT_RPM", "5")
    monkeypatch.setenv("REALTIME_COOLDOWN_SEC", "0")

    async def fail_weather(_dest):
        return False

    monkeypatch.setattr(main, "refresh_destination_weather", fail_weather)

    # First call hits upstream failure -> still returns HTTP 200 with existing cached weather
    r1 = api.post(
        "/api/trip/refresh",
        params={"to": "vn-hanoi", "from": "KR", "scope": "weather"},
        headers={"x-forwarded-for": "198.51.100.1"},
    )
    assert r1.status_code == 200
    assert r1.json()["refresh"]["status"] == "fallback_cache"
    assert r1.json()["briefing"]["weather"]["current"]["temperature_2m"] == 22.0

    # Second call from a different client IP exceeds global RPM (1/min) -> cache fallback
    r2 = api.post(
        "/api/trip/refresh",
        params={"to": "au-melbourne", "from": "KR", "scope": "weather"},
        headers={"x-forwarded-for": "198.51.100.2"},
    )
    assert r2.status_code == 200
    assert r2.json()["refresh"]["status"] == "rate_limited"
    assert r2.json()["briefing"]["weather"]["current"]["temperature_2m"] == 19.0


def test_freshness_metadata_marks_stale_snapshots_clearly(api, monkeypatch):
    old_ts = (datetime.now(timezone.utc) - timedelta(hours=36)).isoformat()
    _seed_weather("th-phuket", temp=29.0, fetched_at=old_ts)
    _seed_fx(krw_rate=1400.0)
    monkeypatch.setenv("TRAVELPAYOUTS_API_TOKEN", "dummy")
    db.upsert_flight_price_snapshot(
        "SEL",
        "HKT",
        "KRW",
        "2026-11-25",
        {
            "min_price": 410000,
            "median_price": 460000,
            "p25_price": 430000,
            "p75_price": 510000,
            "sample_count": 12,
            "direct_min_price": 450000,
            "transfers": 0,
            "airline": "KE",
            "affiliate_path": "/search/SEL1012HKT15121",
        },
    )

    data = api.get("/api/trip", params={"to": "th-phuket", "from": "KR"}).json()
    freshness = data["freshness"]
    assert freshness["mode"] == "morning_cache"
    assert freshness["items"]["weather"]["is_stale"] is True
    assert freshness["items"]["weather"]["source"] == "stale_cache"
    assert "이전 캐시 유지" in freshness["items"]["weather"]["label"]
    assert freshness["items"]["fx"]["is_stale"] is False
    assert freshness["items"]["fx"]["source"] == "daily_cache"
    assert data["flight_search"]["price"]["is_stale"] is True
    assert freshness["items"]["flight_price"]["is_stale"] is True
    assert "2026-11-25" in freshness["items"]["flight_price"]["label"]


@pytest.mark.parametrize(
    "slug, city_ko, airport_code",
    [
        ("cn-beijing", "베이징", "BJS"),
        ("vn-hanoi", "하노이", "HAN"),
        ("vn-hochiminh", "호치민", "SGN"),
        ("th-phuket", "푸켓", "HKT"),
        ("my-kualalumpur", "쿠알라룸푸르", "KUL"),
        ("au-melbourne", "멜버른", "MEL"),
    ],
)
def test_new_six_cities_api_and_ssr_contract(api, slug, city_ko, airport_code):
    data = api.get("/api/trip", params={"to": slug, "from": "KR"}).json()
    assert data["destination"]["city_name_ko"] == city_ko
    assert data["flight_search"]["destination"]["code"] == airport_code
    assert data["city_guide"]["as_of"] == "2026-12"
    assert len(data["city_guide"]["price_anchors"]) == 4
    assert len(data["city_guide"]["faqs"]) == 3
    assert data["freshness"]["items"]["weather"]["label"]

    html = api.get(f"/city/{slug}").text
    assert f"{city_ko} 여행 준비" in html
    assert "\u00b7" not in html


def test_melbourne_subdivision_filters_vic_holidays():
    rows = [
        {"date": "2027-03-08", "name": "Labour Day", "localName": "Labour Day", "global": False, "counties": ["AU-VIC"], "types": ["Public"]},
        {"date": "2027-10-04", "name": "Labour Day", "localName": "Labour Day", "global": False, "counties": ["AU-NSW"], "types": ["Public"]},
    ]
    mel = city_holidays(DESTINATION_MAP["au-melbourne"], rows, date(2027, 1, 1))
    syd = city_holidays(DESTINATION_MAP["au-sydney"], rows, date(2027, 1, 1))
    assert [x["date"] for x in mel] == ["2027-03-08"]
    assert [x["date"] for x in syd] == ["2027-10-04"]
