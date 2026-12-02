"""Phase 3C practical guide contract tests across all 40 destinations."""
from app.city_guides import CITY_GUIDES
from app.seed_data import DESTINATION_MAP


def test_all_40_cities_have_complete_guides_without_middle_dots():
    assert set(CITY_GUIDES) == set(DESTINATION_MAP)
    for slug, guide in CITY_GUIDES.items():
        assert guide["as_of"], f"{slug} missing as_of"
        assert len(guide["airport_transfers"]) >= 1
        assert len(guide["price_anchors"]) == 4
        assert len(guide["local_pitfalls"]) >= 2
        assert len(guide["faqs"]) == 3
        assert "·" not in str(guide), f"Middle dot found in guide for {slug}"


def test_trip_api_and_ssr_include_city_guide(api):
    for slug in ("jp-tokyo", "gb-london", "id-bali", "ae-dubai"):
        payload = api.get("/api/trip", params={"to": slug, "from": "KR"}).json()
        guide = payload["city_guide"]
        assert guide and len(guide["price_anchors"]) == 4 and len(guide["faqs"]) == 3

        html = api.get(f"/city/{slug}").text
        assert "공항 이동과 체감 물가" in html
        assert guide["airport_transfers"][0]["airport"] in html
        assert guide["faqs"][0]["q"] in html
        assert "FAQPage" not in html
        assert "·" not in html


def test_open_meteo_commercial_endpoint_switch(monkeypatch):
    from app import sync_service

    monkeypatch.delenv("OPEN_METEO_API_KEY", raising=False)
    url, params = sync_service._open_meteo_endpoint("forecast")
    assert url == "https://api.open-meteo.com/v1/forecast" and params == {}

    monkeypatch.setenv("OPEN_METEO_API_KEY", "test-commercial-key")
    url, params = sync_service._open_meteo_endpoint("forecast")
    aqi_url, aqi_params = sync_service._open_meteo_endpoint("aqi")
    assert url == "https://customer-api.open-meteo.com/v1/forecast" and params == {"apikey": "test-commercial-key"}
    assert aqi_url == "https://customer-air-quality-api.open-meteo.com/v1/air-quality" and aqi_params == {"apikey": "test-commercial-key"}
