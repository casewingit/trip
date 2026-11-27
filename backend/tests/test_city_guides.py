"""Phase 3C practical guide contract tests across all 34 destinations."""
from app.city_guides import CITY_GUIDES
from app.seed_data import DESTINATION_MAP


def test_all_34_cities_have_complete_guides_without_middle_dots():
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
