"""Flight route links and Travelpayouts Data API v3 price gauge (issue #5, phase 5-A & 5-B)."""
from datetime import date
from urllib.parse import parse_qs, urlparse

import pytest

from app import db
from app.airports import DEST_AIRPORTS, ORIGIN_AIRPORTS, flight_search
from app.flight_prices import (
    build_affiliate_url,
    build_flight_price_view,
    default_search_dates,
    near_departure_months,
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
        "2026-12-04",
        {
            "min_price": 260000,
            "median_price": 350000,
            "p25_price": 294000,
            "p75_price": 390000,
            "annual_p25_price": 342000,
            "window_label": "12~1월 출발, 2~5박 왕복",
            "sample_count": 24,
            "direct_min_price": 318000,
            "transfers": 0,
            "airline": "7C",
            "affiliate_path": "/search/SEL1512TYO19121?t=7C",
            "sample_depart_date": "2026-12-15",
            "sample_return_date": "2026-12-19",
        },
    )
    r = api.get("/api/trip", params={"to": "jp-tokyo", "from": "KR"}).json()
    price = r["flight_search"]["price"]
    assert price["state"] == "available"
    assert price["today_price"] == 294000
    assert price["price_low"] == 294000
    assert price["price_high"] == 350000
    assert price["typical_price"] == 342000
    assert price["baseline_kind"] == "annual_p25"
    assert price["window_label"] == "12~1월 출발, 2~5박 왕복"
    assert price["status"] == "low"
    assert price["status_label"] == "평균보다 14% 저렴"
    assert price["affiliate_url"] == "https://www.aviasales.com/search/SEL1512TYO19121?t=7C&marker=54321"
    expected_dep, expected_ret = default_search_dates("JP")
    assert f"on+{expected_dep}+through+{expected_ret}" in r["flight_search"]["google_flights_url"]

    ssr_html = api.get("/city/jp-tokyo").text
    assert "294,000~350,000원" in ssr_html and "평균보다 14% 저렴" in ssr_html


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


def test_summarize_realistic_offers_excludes_far_future_and_unrealistic_stays():
    today = date(2026, 12, 4)
    # Near-term realistic Paris stays (5-14 nights, +1..+30d) + 2-night outlier & >30d offer to exclude.
    near_rows = [
        {"price": 820000, "departure_at": "2026-12-11T10:00:00+09:00", "return_at": "2026-12-13T10:00:00+09:00", "transfers": 1, "airline": "CA", "link": "/search/SEL1112PAR13121?t=CA"},
        {"price": 1180000, "departure_at": "2026-12-10T10:00:00+09:00", "return_at": "2026-12-18T10:00:00+09:00", "transfers": 0, "airline": "KE", "link": "/search/SEL1012PAR18121?t=KE"},
        {"price": 1240000, "departure_at": "2026-12-18T10:00:00+09:00", "return_at": "2026-12-26T10:00:00+09:00", "transfers": 0, "airline": "AF", "link": "/search/SEL1812PAR26121?t=AF"},
        {"price": 1320000, "departure_at": "2026-12-26T10:00:00+09:00", "return_at": "2027-01-03T10:00:00+09:00", "transfers": 1, "airline": "LH", "link": "/search/SEL2612PAR03011?t=LH"},
        {"price": 1450000, "departure_at": "2027-01-02T10:00:00+09:00", "return_at": "2027-01-12T10:00:00+09:00", "transfers": 0, "airline": "OZ", "link": "/search/SEL0201PAR12011?t=OZ"},
        {"price": 950000, "departure_at": "2027-01-18T10:00:00+09:00", "return_at": "2027-01-28T10:00:00+09:00", "transfers": 0, "airline": "OZ", "link": "/search/SEL1801PAR28011?t=OZ"},
    ]
    # Annual includes cheap May 2027 off-peak offers that must NOT hijack today's near-term price.
    annual_rows = [
        {"price": 900000, "departure_at": "2027-05-10T10:00:00+09:00", "return_at": "2027-05-18T10:00:00+09:00", "transfers": 1, "airline": "TK", "link": "/search/SEL1005PAR18051?t=TK"},
        {"price": 980000, "departure_at": "2027-05-15T10:00:00+09:00", "return_at": "2027-05-24T10:00:00+09:00", "transfers": 0, "airline": "AF", "link": "/search/SEL1505PAR24051?t=AF"},
        {"price": 1080000, "departure_at": "2027-06-02T10:00:00+09:00", "return_at": "2027-06-11T10:00:00+09:00", "transfers": 0, "airline": "KE", "link": "/search/SEL0206PAR11061?t=KE"},
        {"price": 1150000, "departure_at": "2027-09-10T10:00:00+09:00", "return_at": "2027-09-18T10:00:00+09:00", "transfers": 0, "airline": "KE", "link": "/search/SEL1009PAR18091?t=KE"},
    ]
    summary = summarize_realistic_offers(near_rows, annual_rows, today=today, country_code="FR")
    assert summary is not None
    # 2-night 820k outlier, >30d Jan 18 offer, AND May 2027 off-peak must all be excluded from near-term p25..median.
    assert summary["p25_price"] == 1225000
    assert summary["median_price"] == 1280000
    assert summary["annual_p25_price"] == 960000
    # Affiliate link points to realistic near-term offer closest to p25 (Dec 18-26).
    assert summary["affiliate_path"] == "/search/SEL1812PAR26121?t=AF"
    assert summary["window_label"] == "12~1월 출발, 5~14박 왕복"

    # Comparing near-term p25 (1,225,000) vs annual p25 (960,000) honestly classifies peak winter as HIGH!
    view = build_flight_price_view(
        [{**summary, "observed_date": "2026-12-04", "fetched_at": "2026-12-04T00:00:00+00:00"}],
        currency="KRW",
        token_configured=True,
        marker="815074",
        today="2026-12-04",
        country_code="FR",
    )
    assert view["price_low"] == 1225000
    assert view["price_high"] == 1280000
    assert view["status"] == "high"
    assert view["diff_pct"] == 28
    assert view["status_label"] == "평균보다 28% 비쌈"
    assert view["baseline_kind"] == "annual_p25"
    assert view["baseline_label"] == "연간 평균 시세"
