"""City-level holiday filtering and Korean display names (issue #4)."""
import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from app import db
from app.holidays import MAX_UPCOMING, city_holidays, korean_name
from app.seed_data import DESTINATION_MAP

TODAY = date(2026, 11, 30)
FIXTURE = Path(__file__).parent / "fixtures" / "nager_holiday_names_2026_2027.json"


def h(day, name, local=None, *, counties=None, types=("Public",)):
    return {"date": day, "name": name, "localName": local or name,
            "global": counties is None, "counties": list(counties or []), "types": list(types)}


def names(dest_id, rows):
    return [x["name"] for x in city_holidays(DESTINATION_MAP[dest_id], rows, TODAY)]


# Shapes copied from Nager.Date NextPublicHolidays responses (2026-11-30).
DE = [h("2026-12-25", "Christmas Day", "Erster Weihnachtstag"),
      h("2027-01-06", "Epiphany", "Heilige Drei Könige", counties=["DE-BW", "DE-BY", "DE-ST"]),
      h("2027-03-08", "International Women's Day", "Internationaler Frauentag", counties=["DE-BE", "DE-MV"]),
      h("2027-06-03", "Corpus Christi", "Fronleichnam", counties=["DE-BW", "DE-BY", "DE-HE", "DE-NW"])]
CH = [h("2026-12-08", "Immaculate Conception", "Mariä Empfängnis", counties=["CH-UR", "CH-OW"]),
      h("2026-12-26", "St. Stephen's Day", "Stephanstag", counties=["CH-ZH", "CH-BE"]),
      h("2026-12-31", "Restoration of the Republic", "Restauration de la République", counties=["CH-GE"]),
      h("2026-12-26", "St. Stephen's Day", "Stephanstag", counties=["CH-FR"], types=["Observance"])]
US = [h("2027-03-26", "Good Friday", counties=["US-CT", "US-HI", "US-NJ"]),
      h("2027-02-12", "Lincoln's Birthday", counties=["US-NY"], types=["Observance"]),
      h("2027-10-11", "Columbus Day", types=["Bank"])]


def test_drops_other_state_holidays_keeps_own():
    assert names("de-frankfurt", DE) == ["Christmas Day", "Corpus Christi"]


def test_canton_filter_and_non_public_types():
    assert names("ch-interlaken", CH) == ["St. Stephen's Day"]


def test_us_cities_differ_by_state():
    assert names("us-newyork", US) == []
    assert names("us-hawaii", US) == ["Good Friday"]


def test_city_without_subdivision_sees_only_nationwide():
    rows = [h("2026-12-08", "Immaculate Conception", counties=["IT-32"]), h("2026-12-25", "Christmas Day", "Natale")]
    assert names("it-rome", rows) == ["Christmas Day"]


def test_regional_only_holiday_kept_for_barcelona():
    rows = [h("2026-12-26", "St. Stephen's Day", "Feast of Saint Stephen", counties=["ES-CT"])]
    assert city_holidays(DESTINATION_MAP["es-barcelona"], rows, TODAY)[0]["name_ko"] == "성 스테파노 축일"


def test_limit_applies_after_filtering_and_skips_past():
    regional = [h(f"2026-12-{d:02d}", f"Regional {d}", counties=["DE-BY"]) for d in range(1, 10)]
    national = [h(f"2027-01-{d:02d}", f"National {d}") for d in range(1, 10)]
    past = [h("2026-11-29", "Yesterday")]
    result = names("de-frankfurt", past + regional + national)
    assert result == [f"National {d}" for d in range(1, MAX_UPCOMING + 1)]


def test_legacy_rows_without_scope_fields_still_show():
    rows = [{"date": "2026-12-25", "localName": "Christmas", "name": "Christmas Day"}]
    assert names("de-frankfurt", rows) == ["Christmas Day"]


def test_korean_names_and_fallback():
    assert korean_name("JP", "The Emperor's Birthday") == "일왕 탄생일"
    assert korean_name("GB", "St. Stephen's Day") == "박싱 데이"
    assert korean_name("DE", "St. Stephen's Day") == "성탄절 둘째 날"
    assert korean_name("KR", "Liberation Day") == "광복절"
    assert korean_name("IT", "Liberation Day") == "해방기념일"
    assert korean_name("TR", "Eid al-Adha First Day (Tentative Date)") == "쿠르반 바이람 1일차 (예정)"
    assert korean_name("JP", "Brand New Holiday") is None


def test_every_known_holiday_name_is_translated():
    """All holidays Nager.Date lists for our cities in 2026-2027 have a Korean name.

    A new or renamed holiday fails here; add it to holidays.NAME_KO/COUNTRY_NAME_KO.
    """
    pairs = json.loads(FIXTURE.read_text())
    assert len(pairs) > 200
    assert [p for p in pairs if not korean_name(*p)] == []


def test_api_returns_korean_name_and_keeps_contract(api):
    soon = (date.today() + timedelta(days=30)).isoformat()
    db.upsert_holidays("JP", [h(soon, "The Emperor's Birthday", "天皇誕生日")], "has_events")
    r = api.get("/api/trip", params={"to": "jp-tokyo"}).json()
    assert r["holidays_state"] == "has_events"
    assert r["holidays"] == [{"date": soon, "localName": "天皇誕生日", "name": "The Emperor's Birthday",
                              "name_ko": "일왕 탄생일"}]


def test_api_reports_confirmed_empty_when_nothing_applies_to_city(api):
    soon = (date.today() + timedelta(days=30)).isoformat()
    db.upsert_holidays("US", [h(soon, "Good Friday", counties=["US-HI"])], "has_events")
    assert api.get("/api/trip", params={"to": "us-newyork"}).json()["holidays_state"] == "confirmed_empty"
    assert api.get("/api/trip", params={"to": "us-hawaii"}).json()["holidays_state"] == "has_events"
