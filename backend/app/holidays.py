"""City-level public holiday view: regional filtering and Korean display names.

Nager.Date returns country-wide lists that also contain state/canton-only
holidays (``global: false`` + ``counties``). Each city maps to its ISO 3166-2
subdivision so only holidays that actually apply there are shown. Cities
without an entry only see nationwide holidays.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

MAX_UPCOMING = 5

# ISO 3166-2 subdivision used by Nager.Date ``counties`` for each city.
CITY_SUBDIVISIONS: dict[str, str] = {
    "us-newyork": "US-NY",
    "us-la": "US-CA",
    "us-hawaii": "US-HI",
    "gb-london": "GB-ENG",
    "de-frankfurt": "DE-HE",
    "es-barcelona": "ES-CT",
    "ch-interlaken": "CH-BE",
    "ca-vancouver": "CA-BC",
    "au-sydney": "AU-NSW",
    "au-melbourne": "AU-VIC",
    "nz-auckland": "NZ-AUK",
}

TENTATIVE_SUFFIX = " (Tentative Date)"

# Korean names keyed by Nager English ``name``; shared across countries.
NAME_KO: dict[str, str] = {
    "New Year's Day": "새해 첫날",
    "Christmas Eve": "크리스마스이브",
    "Christmas Day": "크리스마스",
    "Boxing Day": "박싱 데이",
    "St. Stephen's Day": "성 스테파노 축일",
    "Good Friday": "성금요일",
    "Maundy Thursday": "성목요일",
    "Holy Saturday": "성토요일",
    "Easter Sunday": "부활절",
    "Easter Monday": "부활절 월요일",
    "Ascension Day": "예수 승천일",
    "Whit Monday": "성령강림 월요일",
    "Corpus Christi": "성체 성혈 대축일",
    "Assumption": "성모 승천 대축일",
    "Assumption Day": "성모 승천 대축일",
    "All Saints Day": "모든 성인의 날",
    "All Saints' Day": "모든 성인의 날",
    "Immaculate Conception": "성모 무염시태 대축일",
    "Epiphany": "공현절",
    "Labour Day": "노동절",
    "International Workers Day": "노동절",
    "Independence Day": "독립기념일",
    "National Day": "국경일",
    "Republic Day": "공화국의 날",
    "Liberation Day": "해방기념일",
    "Constitution Day": "제헌절",
    "Thanksgiving": "추수감사절",
    "Thanksgiving Day": "추수감사절",
    "King's Birthday": "국왕 탄신일",
    "Anzac Day": "안작 데이",
    "Chinese New Year": "설날 (춘절)",
    "Lunar New Year": "설날",
    "Dragon Boat Festival": "단오절",
    "Mid-Autumn Festival": "중추절",
    "Buddha's Birthday": "부처님 오신 날",
    "Victory Day": "전승기념일",
}

# Country-specific names that differ from (or are missing in) NAME_KO.
COUNTRY_NAME_KO: dict[str, dict[str, str]] = {
    "JP": {
        "New Year's Day": "새해 첫날 (설날)",
        "Coming of Age Day": "성년의 날",
        "Foundation Day": "건국기념일",
        "The Emperor's Birthday": "일왕 탄생일",
        "Vernal Equinox Day": "춘분",
        "Shōwa Day": "쇼와의 날",
        "Constitution Memorial Day": "헌법기념일",
        "Greenery Day": "녹색의 날",
        "Children's Day": "어린이날",
        "Marine Day": "바다의 날",
        "Mountain Day": "산의 날",
        "Respect for the Aged Day": "경로의 날",
        "Autumnal Equinox Day": "추분",
        "Sports Day": "스포츠의 날",
        "Culture Day": "문화의 날",
        "Labour Thanksgiving Day": "근로감사의 날",
    },
    "CN": {
        "Chinese New Year (Spring Festival)": "춘절 (설날)",
        "National Day": "국경절",
    },
    "HK": {
        "Lunar New Year": "음력 설날",
        "Second day of Lunar New Year": "음력 설 둘째 날",
        "Third day of Lunar New Year": "음력 설 셋째 날",
        "Holy Saturday": "성금요일 다음 날",
        "Ching Ming Festival": "청명절",
        "Buddha's Birthday": "석가탄신일",
        "Hong Kong Special Administrative Region Establishment Day": "홍콩 특별행정구 수립 기념일",
        "Day following the Mid-Autumn Festival": "중추절 다음 날",
        "National Day": "중국 국경절",
        "Chung Yeung Festival": "중양절",
    },
    "KR": {
        "Independence Movement Day": "삼일절",
        "Children's Day": "어린이날",
        "Memorial Day": "현충일",
        "Liberation Day": "광복절",
        "Chuseok": "추석",
        "National Foundation Day": "개천절",
        "Hangul Day": "한글날",
        "Local Election Day": "지방선거일",
    },
    "VN": {
        "Reunification Day": "남부 해방 통일의 날",
    },
    "PH": {
        "Day of Valor": "용맹의 날",
        "Ninoy Aquino Day": "니노이 아키노의 날",
        "National Heroes Day": "국가 영웅의 날",
        "All Saints' Day Eve": "모든 성인의 날 전날",
        "Bonifacio Day": "보니파시오의 날",
        "Feast of the Immaculate Conception of Mary": "성모 무염시태 대축일",
        "Rizal Day": "리살의 날",
        "Last Day of The Year": "한 해의 마지막 날",
    },
    "SG": {
        "Hari Raya Puasa": "하리 라야 푸아사 (라마단 종료)",
        "Hari Raya Haji": "하리 라야 하지 (희생제)",
        "Vesak Day": "베삭 데이 (석가탄신일)",
        "Deepavali": "디파발리 (빛의 축제)",
    },
    "ID": {
        "Pancasila Day": "판차실라의 날",
    },
    "TR": {
        "Eid al-Fitr First Day": "라마단 바이람 1일차",
        "Eid al-Fitr Second Day": "라마단 바이람 2일차",
        "Eid al-Fitr Third Day": "라마단 바이람 3일차",
        "Eid al-Adha First Day": "쿠르반 바이람 1일차",
        "Eid al-Adha Second Day": "쿠르반 바이람 2일차",
        "Eid al-Adha Third Day": "쿠르반 바이람 3일차",
        "Eid al-Adha Fourth Day": "쿠르반 바이람 4일차",
        "National Independence & Children's Day": "국가주권과 어린이의 날",
        "Atatürk Commemoration & Youth Day": "아타튀르크 기념 및 청소년 체육의 날",
        "Democracy and National Unity Day": "민주주의와 국민 통합의 날",
        "Republic Day": "공화국 선포 기념일",
    },
    "US": {
        "Martin Luther King, Jr. Day": "마틴 루서 킹 데이",
        "Presidents Day": "대통령의 날",
        "Memorial Day": "메모리얼 데이 (현충일)",
        "Juneteenth National Independence Day": "준틴스 (노예해방 기념일)",
        "Columbus Day": "콜럼버스 데이",
        "Indigenous Peoples' Day": "원주민의 날",
        "Veterans Day": "재향군인의 날",
    },
    "CA": {
        "Family Day": "가족의 날",
        "Victoria Day": "빅토리아 데이",
        "Canada Day": "캐나다 데이",
        "British Columbia Day": "브리티시컬럼비아 데이",
        "National Day for Truth and Reconciliation": "진실과 화해의 날",
        "Remembrance Day": "현충일",
    },
    "GB": {
        "St. Stephen's Day": "박싱 데이",
        "Early May Bank Holiday": "5월 초 뱅크 홀리데이",
        "Spring Bank Holiday": "봄 뱅크 홀리데이",
        "Summer Bank Holiday": "여름 뱅크 홀리데이",
    },
    "AU": {
        "St. Stephen's Day": "박싱 데이",
        "Holy Saturday": "부활절 전날",
        "Australia Day": "호주의 날",
    },
    "NZ": {
        "Day after New Year's Day": "새해 다음 날",
        "Auckland Anniversary Day": "오클랜드 기념일",
        "Waitangi Day": "와이탕이 데이 (건국기념일)",
        "Matariki": "마타리키 (마오리 새해)",
    },
    "FR": {
        "Victory in Europe Day": "제2차 세계대전 전승기념일",
        "Bastille Day": "프랑스 혁명기념일",
        "Armistice Day": "제1차 세계대전 휴전기념일",
    },
    "DE": {
        "St. Stephen's Day": "성탄절 둘째 날",
        "German Unity Day": "독일 통일의 날",
    },
    "CH": {
        "St. Berchtold's Day": "베르히톨트의 날",
        "Swiss National Day": "스위스 건국기념일",
    },
    "CZ": {
        "St. Stephen's Day": "성탄절 둘째 날",
        "Liberation Day": "전승기념일",
        "Saints Cyril and Methodius Day": "성 키릴로스와 메토디오스의 날",
        "Jan Hus Day": "얀 후스 기념일",
        "St. Wenceslas Day": "성 바츨라프의 날",
        "Independent Czechoslovak State Day": "체코슬로바키아 독립기념일",
        "Struggle for Freedom and Democracy Day": "자유와 민주주의 투쟁의 날",
    },
    "ES": {
        "St. John's Day": "산 조안 (성 요한 축일)",
        "National Day of Catalonia": "카탈루냐의 날",
        "National Day of Spain": "스페인 국경일",
        "Constitution Day": "헌법의 날",
    },
    "IT": {
        "Assumption Day": "페라고스토 (성모 승천 대축일)",
        "St. Francis of Assisi's Day": "아시시의 성 프란치스코 축일",
    },
}


def korean_name(country_code: str, name: str | None) -> str | None:
    """Korean display name, or None so callers fall back to the English name."""
    if not name:
        return None
    base, tentative = name, False
    if base.endswith(TENTATIVE_SUFFIX):
        base, tentative = base[: -len(TENTATIVE_SUFFIX)], True
    ko = COUNTRY_NAME_KO.get(country_code, {}).get(base) or NAME_KO.get(base)
    if ko and tentative:
        ko += " (예정)"
    return ko


def applies_to_city(holiday: dict[str, Any], subdivision: str | None) -> bool:
    types = holiday.get("types")
    if types and "Public" not in types:
        return False
    if holiday.get("global", True):
        return True
    return bool(subdivision) and subdivision in (holiday.get("counties") or [])


def city_today(timezone: str | None) -> date:
    try:
        return datetime.now(ZoneInfo(timezone)).date() if timezone else date.today()
    except Exception:
        return date.today()


def city_holidays(
    dest: dict[str, Any], stored: list[dict[str, Any]], today: date | None = None
) -> list[dict[str, Any]]:
    """Upcoming holidays that apply to ``dest``, with ``name_ko`` added.

    Consecutive days sharing a Korean name (e.g. a 9-day Spring Festival break)
    collapse into one item with ``end_date``, so a long break uses one slot.
    """
    today_iso = (today or city_today(dest.get("timezone"))).isoformat()
    subdivision = CITY_SUBDIVISIONS.get(dest["id"])
    seen: set[tuple[str, str]] = set()
    result: list[dict[str, Any]] = []
    for h in sorted(stored, key=lambda h: h.get("date") or ""):
        day = h.get("date") or ""
        if day < today_iso or not applies_to_city(h, subdivision):
            continue
        key = (day, h.get("name") or h.get("localName") or "")
        if key in seen:
            continue
        seen.add(key)
        name_ko = h.get("name_ko") or korean_name(dest["country_code"], h.get("name"))
        last = result[-1] if result else None
        if last and name_ko and last["name_ko"] == name_ko and _next_day(last.get("end_date") or last["date"]) == day:
            last["end_date"] = day
            continue
        if len(result) >= MAX_UPCOMING:
            break
        result.append({
            "date": day,
            "localName": h.get("localName"),
            "name": h.get("name"),
            "name_ko": name_ko,
        })
    return result


def _next_day(iso: str) -> str:
    from datetime import timedelta
    return (date.fromisoformat(iso) + timedelta(days=1)).isoformat()
