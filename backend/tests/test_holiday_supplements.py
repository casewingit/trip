"""Official holiday supplements and corrections (issue #8)."""
from datetime import date

import pytest

from app import db
from app.holiday_supplements import SOURCES, SUPPLEMENTS, SUPPRESS, merged_feed
from app.holidays import city_holidays
from app.seed_data import DESTINATION_MAP

TODAY = date(2026, 11, 30)


def upcoming(dest_id, stored=()):
    dest = DESTINATION_MAP[dest_id]
    return city_holidays(dest, merged_feed(dest["country_code"], list(stored)), TODAY)


def test_every_entry_is_well_formed_and_sourced():
    for country, rows in SUPPLEMENTS.items():
        url, label = SOURCES[country]
        assert url.startswith("https://") and label
        dates = [r["date"] for r in rows]
        assert len(dates) == len(set(dates)), f"duplicate date in {country}"
        for r in rows:
            date.fromisoformat(r["date"])
            assert r["country"] == country and r["name_ko"] and r["name"]


@pytest.mark.parametrize("country, iso, weekday", [
    ("TH", "2027-02-22", 0), ("TH", "2027-05-03", 0), ("TH", "2027-10-25", 0), ("TH", "2027-12-06", 0),
    ("TW", "2027-03-01", 0), ("TW", "2027-04-30", 4), ("TW", "2027-12-24", 4), ("TW", "2026-12-25", 4),
    ("GU", "2027-07-05", 0), ("GU", "2027-12-24", 4), ("GU", "2027-12-31", 4), ("GU", "2027-03-01", 0),
])
def test_substitute_days_fall_on_the_published_weekday(country, iso, weekday):
    assert iso in {r["date"] for r in SUPPLEMENTS[country]}
    assert date.fromisoformat(iso).weekday() == weekday


def test_unsupported_countries_now_have_holidays():
    for dest_id in ("th-bangkok", "th-chiangmai", "tw-taipei", "ae-dubai", "gu-guam"):
        assert upcoming(dest_id), dest_id
    assert upcoming("my-kotakinabalu") == []  # not covered yet


def test_long_breaks_collapse_into_one_item():
    taipei = upcoming("tw-taipei")
    assert [(h["date"], h.get("end_date"), h["name_ko"]) for h in taipei[:3]] == [
        ("2026-12-25", None, "제헌기념일"),
        ("2027-01-01", None, "개국기념일 (새해 첫날)"),
        ("2027-02-04", "2027-02-10", "춘절 연휴"),
    ]


def test_supplement_replaces_feed_entry_on_same_date():
    nager = [{"date": "2027-02-06", "name": "Chinese New Year (Spring Festival)", "localName": "春节",
              "global": True, "counties": [], "types": ["Public"]}]
    spring = [h for h in upcoming("cn-shanghai", nager) if h["name_ko"] == "춘절 연휴"]
    assert spring == [{"date": "2027-02-05", "end_date": "2027-02-13", "localName": "春节",
                       "name": "春节", "name_ko": "춘절 연휴"}]


def test_philippines_drops_unofficial_all_saints_eve():
    assert "2027-10-31" in SUPPRESS["PH"]
    feed = merged_feed("PH", [{"date": "2027-10-31", "name": "All Saints' Day Eve", "global": True}])
    assert all(h["date"] != "2027-10-31" for h in feed)
    assert any(h["date"] == "2027-11-02" for h in feed)


def test_bali_gets_nyepi_and_tentative_eid():
    names = {h["date"]: h["name_ko"] for h in SUPPLEMENTS["ID"]}
    assert names["2027-03-08"].startswith("녜피")
    assert names["2027-03-10"].endswith("(예정)")


def test_api_fills_unsupported_country_and_cites_source(api):
    db.upsert_holidays("TH", [], "unsupported")
    r = api.get("/api/trip", params={"to": "th-bangkok"}).json()
    assert r["holidays_state"] == "has_events" and r["holidays"]
    assert r["holidays_source"]["url"].startswith("https://www.bot.or.th/")
    db.upsert_holidays("MY", [], "unsupported")
    r = api.get("/api/trip", params={"to": "my-kotakinabalu"}).json()
    assert r["holidays_state"] == "unsupported" and r["holidays_source"] is None
