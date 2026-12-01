"""Flight route links and Travelpayouts Data API v3 price gauge (issue #5, phase 5-A & 5-B)."""
from urllib.parse import parse_qs, urlparse

import pytest

from app import db
from app.airports import DEST_AIRPORTS, ORIGIN_AIRPORTS, flight_search
from app.flight_prices import (
    build_affiliate_url,
    build_flight_price_view,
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
    result = flight_search(DESTINATION_MAP["jp-tokyo"], ORIGIN_MAP["KR"])
    url = urlparse(result["google_flights_url"])
    assert (url.scheme, url.netloc, url.path) == ("https", "www.google.com", "/travel/flights")
    assert parse_qs(url.query) == {"q": ["Flights to TYO from SEL"], "hl": ["ko"], "curr": ["KRW"]}
    assert result["origin"]["code"] == "SEL" and result["destination"]["code"] == "TYO"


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
        "2026-12-01",
        {
            "min_price": 294000,
            "median_price": 342000,
            "p25_price": 310000,
            "p75_price": 390000,
            "sample_count": 24,
            "direct_min_price": 318000,
            "transfers": 1,
            "airline": "7C",
            "affiliate_path": "/search/SEL1512TYO20121?t=7C",
        },
    )
    r = api.get("/api/trip", params={"to": "jp-tokyo", "from": "KR"}).json()
    price = r["flight_search"]["price"]
    assert price["state"] == "available"
    assert price["today_price"] == 294000
    assert price["typical_price"] == 342000
    assert price["status"] == "low"
    assert price["status_label"] == "평균보다 14% 저렴"
    assert price["affiliate_url"] == "https://www.aviasales.com/search/SEL1512TYO20121?t=7C&marker=54321"

    ssr_html = api.get("/city/jp-tokyo").text
    assert "294,000원" in ssr_html and "평균보다 14% 저렴" in ssr_html


def test_api_exposes_unavailable_when_configured_without_cached_route(api, monkeypatch):
    monkeypatch.setenv("TRAVELPAYOUTS_API_TOKEN", "dummy-token")
    monkeypatch.setenv("TRAVELPAYOUTS_MARKER", "54321")
    r = api.get("/api/trip", params={"to": "ch-interlaken", "from": "KR"}).json()
    price = r["flight_search"]["price"]
    assert price["state"] == "unavailable"
    assert price["currency"] == "KRW"
    assert "today_price" not in price
