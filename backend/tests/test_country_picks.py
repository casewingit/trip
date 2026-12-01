"""Country-specific must-have picks (Coupang Partners)."""
import json
from pathlib import Path

from app import main
from app.main import MAX_COUNTRY_PICKS, resolve_country_picks
from app.reliability import power_view
from app.seed_data import DESTINATIONS, ORIGIN_MAP

CONFIG_PATH = Path(__file__).resolve().parents[2] / "config" / "affiliates.json"
CONFIG = json.loads(CONFIG_PATH.read_text())


def test_every_destination_gets_three_linked_picks():
    for dest in DESTINATIONS:
        picks = resolve_country_picks(dest, CONFIG)
        if dest["country_code"] == "KR":
            assert picks == []
            continue
        assert len(picks) == MAX_COUNTRY_PICKS, dest["id"]
        for pick in picks:
            assert pick["url"].startswith("https://link.coupang.com/") and pick["hook"] and pick["why"]


def test_link_pending_items_never_show():
    config = json.loads(CONFIG_PATH.read_text())
    for item in config["gear_items"]:
        if item["id"] == "coin-purse":
            item["url"] = ""  # simulate a product whose Partners link is not set yet
    tokyo = next(d for d in DESTINATIONS if d["id"] == "jp-tokyo")
    picks = resolve_country_picks(tokyo, config)
    assert "coin-purse" not in {p["id"] for p in picks} and len(picks) == MAX_COUNTRY_PICKS


def test_adapter_pick_only_where_korean_plugs_do_not_fit():
    korea = ORIGIN_MAP["KR"]
    for dest in DESTINATIONS:
        if any(p["id"] == "multi-adapter" for p in resolve_country_picks(dest, CONFIG)):
            assert power_view(korea, dest)["pin_fit"] != "compatible", dest["id"]


def test_destination_override_wins():
    sapporo = next(d for d in DESTINATIONS if d["id"] == "jp-sapporo")
    tokyo = next(d for d in DESTINATIONS if d["id"] == "jp-tokyo")
    assert resolve_country_picks(sapporo, CONFIG) != resolve_country_picks(tokyo, CONFIG)


def test_api_exposes_picks(api, monkeypatch):
    monkeypatch.setattr(main, "CONFIG_PATH", CONFIG_PATH)
    r = api.get("/api/trip", params={"to": "fr-paris"}).json()
    assert [p["id"] for p in r["country_picks"]][0] == "anti-theft-bag"
    assert all(g.get("url") for g in r["recommended_gear"])


def test_travel_brands_use_account_links_and_city_copy(api, monkeypatch):
    monkeypatch.setattr(main, "CONFIG_PATH", CONFIG_PATH)
    tokyo = api.get("/api/trip", params={"to": "jp-tokyo"}).json()
    brands = {b["id"]: b for b in tokyo["travel_brands"]}
    assert set(brands) == {"klook", "airalo", "kiwitaxi", "aviasales"}
    assert all(b["url"].startswith("https://") and ".tpx.lv/" in b["url"] for b in brands.values())
    assert "도쿄" in brands["klook"]["title"] and "일본" in brands["airalo"]["title"]
    assert "Travelpayouts" in tokyo["travel_brands_disclosure"]
    interlaken = api.get("/api/trip", params={"to": "ch-interlaken"}).json()
    assert "취리히" in {b["id"]: b for b in interlaken["travel_brands"]}["kiwitaxi"]["title"]
    assert api.get("/api/trip", params={"to": "kr-seoul"}).json()["travel_brands"] == []
