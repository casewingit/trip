"""Flight price-tracking links (issue #5, phase 5-A): links only, no fares."""
from urllib.parse import parse_qs, urlparse

import pytest

from app.airports import DEST_AIRPORTS, ORIGIN_AIRPORTS, flight_search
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


def test_api_exposes_links_but_never_prices(api):
    r = api.get("/api/trip", params={"to": "fr-paris", "from": "US"}).json()
    fs = r["flight_search"]
    assert fs["origin"]["code"] == "NYC" and fs["destination"]["code"] == "PAR"
    assert "curr=USD" in fs["google_flights_url"]
    assert not any("price" in key or "fare" in key for key in fs)
    assert api.get("/api/trip", params={"to": "kr-seoul", "from": "KR"}).json()["flight_search"] is None
