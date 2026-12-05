"""Flight route links and Travelpayouts Data API v3 price gauge (issue #5, phase 5-A & 5-B)."""
from datetime import date, datetime, timezone
from urllib.parse import parse_qs, urlparse

import pytest

from app import db
from app.airports import DEST_AIRPORTS, ORIGIN_AIRPORTS, flight_search
from app.flight_prices import (
    build_affiliate_url,
    build_flight_price_view,
    default_search_dates,
    near_departure_months,
    round_display_fare,
    stay_band_for_country,
    summarize_realistic_offers,
    summarize_travelpayouts_offers,
)
from app.seed_data import DESTINATION_MAP, DESTINATIONS, ORIGIN_COUNTRIES, ORIGIN_MAP


def test_every_destination_and_origin_is_mapped():
    assert {d["id"] for d in DESTINATIONS} == set(DEST_AIRPORTS)
    assert {o["code"] for o in ORIGIN_COUNTRIES} == set(ORIGIN_AIRPORTS)
    for entry in [*DEST_AIRPORTS.values(), *ORIGIN_AIRPORTS.values()]:
        assert len(entry["code"]) == 3 and entry["code"].isupper() and entry["label"]


def test_origin_airport_matches_origin_city():
    for origin in ORIGIN_COUNTRIES:
        assert origin["city_ko"] in ORIGIN_AIRPORTS[origin["code"]]["label"] or (
            origin["code"] == "US-W" and ORIGIN_AIRPORTS["US-W"]["code"] == "LAX")


def test_link_is_google_flights_with_route_and_origin_currency():
    today = date(2026, 12, 4)
    result = flight_search(DESTINATION_MAP["jp-tokyo"], ORIGIN_MAP["KR"], today=today)
    url = urlparse(result["google_flights_url"])
    assert (url.scheme, url.netloc, url.path) == ("https", "www.google.com", "/travel/flights")
    assert parse_qs(url.query) == {
        "q": ["Flights to TYO from SEL on 2026-12-05 through 2026-12-08"],
        "hl": ["ko"],
        "curr": ["KRW"],
    }
    assert result["origin"]["code"] == "SEL" and result["destination"]["code"] == "TYO"

    bkk = flight_search(DESTINATION_MAP["th-bangkok"], ORIGIN_MAP["KR"], today=today)
    assert parse_qs(urlparse(bkk["google_flights_url"]).query)["q"] == [
        "Flights to BKK from SEL on 2026-12-05 through 2026-12-09"
    ]
    par = flight_search(DESTINATION_MAP["fr-paris"], ORIGIN_MAP["KR"], today=today)
    assert parse_qs(urlparse(par["google_flights_url"]).query)["q"] == [
        "Flights to PAR from SEL on 2026-12-05 through 2026-12-12"
    ]


@pytest.mark.parametrize("dest_id, origin", [("kr-seoul", "KR"), ("jp-tokyo", "JP"), ("us-la", "US-W"), ("gb-london", "GB")])
def test_same_city_has_no_flight(dest_id, origin):
    assert flight_search(DESTINATION_MAP[dest_id], ORIGIN_MAP[origin]) is None


def test_interlaken_points_to_zurich_with_note():
    result = flight_search(DESTINATION_MAP["ch-interlaken"], ORIGIN_MAP["KR"])
    assert result["destination"]["code"] == "ZRH" and "기차" in result["destination"]["note"]


def test_summarize_travelpayouts_offers_extracts_cheapest_direct_and_quartiles():
    payload = {
        "success": True,
        "currency": "krw",
        "data": [
            {"price": 340000, "transfers": 0, "return_transfers": 0, "airline": "ke", "link": "/search/SEL1001TYO15011?t=KE"},
            {"price": 280000, "transfers": 1, "return_transfers": 1, "airline": "7c", "link": "/search/SEL1101TYO16011?t=7C"},
            {"price": 360000, "transfers": 0, "return_transfers": 0, "airline": "oz", "link": "/search/SEL1201TYO17011?t=OZ"},
            {"price": 400000, "transfers": 0, "return_transfers": 0, "airline": "jl", "link": "https://evil.example/phish"},
            {"price": 0, "transfers": 0},
        ],
    }
    summary = summarize_travelpayouts_offers(payload)
    assert summary is not None
    assert summary["min_price"] == 280000
    assert summary["direct_min_price"] == 340000
    assert summary["median_price"] == 350000
    assert summary["sample_count"] == 4
    assert summary["transfers"] == 1
    assert summary["airline"] == "7C"
    assert summary["affiliate_path"] == "/search/SEL1101TYO16011?t=7C"


def test_affiliate_url_requires_safe_search_path_and_marker():
    assert build_affiliate_url("/search/SEL1101TYO16011?t=7C", "12345") == (
        "https://www.aviasales.com/search/SEL1101TYO16011?t=7C&marker=12345"
    )
    assert build_affiliate_url("/search/SEL1101TYO16011", "12345") == (
        "https://www.aviasales.com/search/SEL1101TYO16011?marker=12345"
    )
    assert build_affiliate_url("/search/SEL1101TYO16011?t=7C", "") is None
    assert build_affiliate_url("https://evil.example/search/x", "12345") is None


@pytest.mark.parametrize(
    "today, typical, expected_status, low_bound, high_bound",
    [
        (290000, 350000, "low", 6, 33),
        (345000, 350000, "typical", 34, 66),
        (420000, 350000, "high", 67, 94),
    ],
)
def test_price_gauge_status_matches_zone(today, typical, expected_status, low_bound, high_bound):
    view = build_flight_price_view(
        [{
            "observed_date": "2026-12-01",
            "fetched_at": "2026-12-01T00:00:00+00:00",
            "min_price": today,
            "median_price": typical,
            "sample_count": 20,
            "direct_min_price": today,
            "transfers": 0,
            "airline": "KE",
            "affiliate_path": "/search/SEL1001TYO15011?t=KE",
        }],
        currency="KRW",
        token_configured=True,
        marker="99999",
    )
    assert view["state"] == "available"
    assert view["status"] == expected_status
    assert low_bound <= view["gauge_position"] <= high_bound
    assert view["baseline_kind"] == "upcoming_samples"
    assert view["affiliate_url"].endswith("&marker=99999")


def test_price_gauge_uses_history_baseline_after_seven_days():
    rows = [
        {
            "observed_date": f"2026-12-{10 - i:02d}",
            "fetched_at": "2026-12-10T00:00:00+00:00",
            "min_price": 260000 if i == 0 else 350000,
            "median_price": 400000,
            "sample_count": 15,
            "direct_min_price": 260000,
            "transfers": 0,
            "airline": "KE",
            "affiliate_path": None,
        }
        for i in range(8)
    ]
    view = build_flight_price_view(rows, currency="KRW", token_configured=True, marker="")
    assert view["baseline_kind"] == "history_days"
    assert view["baseline_count"] == 8
    assert view["typical_price"] == 350000
    assert view["status"] == "low"
    assert view["diff_pct"] == -26
    assert view["affiliate_url"] is None


def test_api_exposes_not_configured_without_fabricated_fares(api, monkeypatch):
    monkeypatch.delenv("TRAVELPAYOUTS_API_TOKEN", raising=False)
    monkeypatch.delenv("TRAVELPAYOUTS_MARKER", raising=False)
    r = api.get("/api/trip", params={"to": "fr-paris", "from": "US"}).json()
    fs = r["flight_search"]
    assert fs["origin"]["code"] == "NYC" and fs["destination"]["code"] == "PAR"
    assert "curr=USD" in fs["google_flights_url"]
    assert fs["price"]["state"] == "not_configured"
    assert "today_price" not in fs["price"]
    assert api.get("/api/trip", params={"to": "kr-seoul", "from": "KR"}).json()["flight_search"] is None


def test_api_and_ssr_expose_stored_flight_price_snapshot(api, monkeypatch):
    monkeypatch.setenv("TRAVELPAYOUTS_API_TOKEN", "dummy-token")
    monkeypatch.setenv("TRAVELPAYOUTS_MARKER", "54321")
    db.upsert_flight_price_snapshot(
        "SEL",
        "TYO",
        "KRW",
        "2026-12-05",
        {
            "min_price": 310000,
            "median_price": 365000,
            "p25_price": 335000,
            "p75_price": 394812,
            "annual_p25_price": 294000,
            "annual_p75_price": 342174,
            "window_label": "12~1월 출발, 2~5박 왕복",
            "sample_count": 48,
            "direct_min_price": 310000,
            "transfers": 0,
            "airline": "KE",
            "affiliate_path": "/search/SEL1512TYO19121?t=KE",
            "sample_depart_date": "2026-12-15",
            "sample_return_date": "2026-12-19",
        },
    )
    r = api.get("/api/trip", params={"to": "jp-tokyo", "from": "KR"}).json()
    price = r["flight_search"]["price"]
    assert price["state"] == "available"
    assert price["today_price"] == 394812
    assert "price_low" not in price and "price_high" not in price
    assert price["typical_price"] == 342174
    assert price["baseline_kind"] == "annual_p75"
    assert price["window_label"] == "12~1월 출발, 2~5박 왕복"
    assert price["status"] == "high"
    assert price["status_label"] == "평균보다 15% 비쌈"
    assert price["affiliate_url"] == "https://www.aviasales.com/search/SEL1512TYO19121?t=KE&marker=54321"
    expected_dep, expected_ret = default_search_dates("JP")
    assert f"on+{expected_dep}+through+{expected_ret}" in r["flight_search"]["google_flights_url"]

    ssr_html = api.get("/city/jp-tokyo").text
    assert "약 395,000원" in ssr_html
    assert "연간 평균 시세 약 342,000원" in ssr_html
    assert "평균보다 15% 비쌈" in ssr_html
    assert "~" not in ssr_html.split("항공권 가격</h2>", 1)[1].split("</p>", 2)[1].split("시세", 1)[1]


def test_api_exposes_unavailable_when_configured_without_cached_route(api, monkeypatch):
    monkeypatch.setenv("TRAVELPAYOUTS_API_TOKEN", "dummy-token")
    monkeypatch.setenv("TRAVELPAYOUTS_MARKER", "54321")
    r = api.get("/api/trip", params={"to": "ch-interlaken", "from": "KR"}).json()
    price = r["flight_search"]["price"]
    assert price["state"] == "unavailable"
    assert price["currency"] == "KRW"
    assert "today_price" not in price


def test_regional_stay_bands_and_near_departure_months():
    assert stay_band_for_country("JP") == (2, 5, "2~5박")
    assert stay_band_for_country("TH") == (3, 7, "3~7박")
    assert stay_band_for_country("FR") == (5, 14, "5~14박")
    assert near_departure_months(date(2026, 12, 4)) == ["2026-12", "2027-01"]
    assert near_departure_months(date(2026, 12, 31)) == ["2027-01"]


def test_summarize_realistic_offers_prioritizes_direct_fresh_p75_and_excludes_layovers():
    today = date(2026, 12, 5)
    now_utc = datetime(2026, 12, 5, 5, 0, tzinfo=timezone.utc)
    fresh = "2026-12-04T12:00:00Z"
    stale = "2026-11-28T12:00:00Z"
    # Direct Tokyo offers (2-5 nights, +1..+30d) mixed with cheap Jeju layover, stale cache, 1-night outlier, and >30d fare.
    near_rows = [
        # Absurd 18.5h Jeju layover (must be excluded when >=3 direct offers exist)
        {"price": 325000, "departure_at": "2026-12-12T10:00:00+09:00", "return_at": "2026-12-16T10:00:00+09:00", "transfers": 1, "return_transfers": 0, "found_at": fresh, "airline": "ZE", "link": "/search/SEL1212TYO16121?t=ZE"},
        # 7-day-old stale direct lowball (must be excluded when >=3 fresh direct offers exist)
        {"price": 270000, "departure_at": "2026-12-10T10:00:00+09:00", "return_at": "2026-12-13T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "found_at": stale, "airline": "7C", "link": "/search/SEL1012TYO13121?t=7C"},
        # 1-night outlier (outside 2-5 nights)
        {"price": 250000, "departure_at": "2026-12-11T10:00:00+09:00", "return_at": "2026-12-12T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "found_at": fresh, "airline": "TW", "link": "/search/SEL1112TYO12121?t=TW"},
        # Four fresh direct realistic Tokyo offers -> p75 = 407,500
        {"price": 350000, "departure_at": "2026-12-09T10:00:00+09:00", "return_at": "2026-12-12T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "found_at": fresh, "airline": "7C", "link": "/search/SEL0912TYO12121?t=7C"},
        {"price": 380000, "departure_at": "2026-12-14T10:00:00+09:00", "return_at": "2026-12-17T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "found_at": fresh, "airline": "OZ", "link": "/search/SEL1412TYO17121?t=OZ"},
        {"price": 400000, "departure_at": "2026-12-20T10:00:00+09:00", "return_at": "2026-12-23T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "found_at": fresh, "airline": "KE", "link": "/search/SEL2012TYO23121?t=KE"},
        {"price": 430000, "departure_at": "2026-12-28T10:00:00+09:00", "return_at": "2027-01-01T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "found_at": fresh, "airline": "KE", "link": "/search/SEL2812TYO01011?t=KE"},
        # Beyond +30d (excluded from near window)
        {"price": 290000, "departure_at": "2027-01-20T10:00:00+09:00", "return_at": "2027-01-23T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "found_at": fresh, "airline": "7C", "link": "/search/SEL2001TYO23011?t=7C"},
    ]
    annual_rows = [
        {"price": 290000, "departure_at": "2027-03-10T10:00:00+09:00", "return_at": "2027-03-13T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "airline": "7C", "link": "/search/SEL1003TYO13031?t=7C"},
        {"price": 320000, "departure_at": "2027-05-15T10:00:00+09:00", "return_at": "2027-05-18T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "airline": "OZ", "link": "/search/SEL1505TYO18051?t=OZ"},
        {"price": 340000, "departure_at": "2027-06-02T10:00:00+09:00", "return_at": "2027-06-05T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "airline": "KE", "link": "/search/SEL0206TYO05061?t=KE"},
        {"price": 360000, "departure_at": "2027-09-10T10:00:00+09:00", "return_at": "2027-09-13T10:00:00+09:00", "transfers": 0, "return_transfers": 0, "airline": "KE", "link": "/search/SEL1009TYO13091?t=KE"},
    ]
    summary = summarize_realistic_offers(
        near_rows, annual_rows, today=today, country_code="JP", prefer_direct=True, now_utc=now_utc
    )
    assert summary is not None
    assert summary["transfers"] == 0
    assert summary["p75_price"] == 407500
    assert summary["annual_p75_price"] == 345000
    # Affiliate link picks realistic direct offer closest to p75 (KE 400k), NOT layover or stale cache!
    assert summary["affiliate_path"] == "/search/SEL2012TYO23121?t=KE"
    assert summary["window_label"] == "12~1월 출발, 2~5박 왕복"

    view = build_flight_price_view(
        [{**summary, "observed_date": "2026-12-05", "fetched_at": "2026-12-05T00:00:00+00:00"}],
        currency="KRW",
        token_configured=True,
        marker="815074",
        today="2026-12-05",
        country_code="JP",
    )
    assert view["today_price"] == 407500
    assert view["typical_price"] == 345000
    assert view["baseline_kind"] == "annual_p75"
    assert view["status"] == "high"
    assert view["diff_pct"] == 18
    assert view["status_label"] == "평균보다 18% 비쌈"
    assert view["is_direct"] is True


def test_round_display_fare_and_legacy_upgrade_detection(api):
    assert round_display_fare(394812, "KRW") == 395000
    assert round_display_fare(325400, "KRW") == 325000
    assert round_display_fare(39450, "JPY") == 39500
    assert round_display_fare(342.6, "USD") == 343

    assert db.needs_flight_p75_upgrade() is False
    # Legacy row without annual_p75_price triggers upgrade flag
    db.upsert_flight_price_snapshot(
        "SEL",
        "TYO",
        "KRW",
        "2026-12-04",
        {
            "min_price": 280000,
            "median_price": 330000,
            "p25_price": 325000,
            "p75_price": 340000,
            "annual_p25_price": 294000,
            "sample_count": 12,
        },
    )
    assert db.needs_flight_p75_upgrade() is True
    # Upgraded row clears upgrade flag
    db.upsert_flight_price_snapshot(
        "SEL",
        "TYO",
        "KRW",
        "2026-12-05",
        {
            "min_price": 350000,
            "median_price": 390000,
            "p25_price": 370000,
            "p75_price": 405000,
            "annual_p25_price": 310000,
            "annual_p75_price": 350000,
            "sample_count": 40,
        },
    )
    assert db.needs_flight_p75_upgrade() is False
