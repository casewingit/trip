"""Airport mapping and outbound flight price-tracking links (issue #5, phase 5-A).

Only plain hyperlinks the visitor clicks are produced. No fares are fetched,
scraped or displayed here; a price feed needs an official API with
commercial terms first (phase 5-B).

Multi-airport cities use IATA metropolitan codes (e.g. TYO = NRT + HND) so the
search covers every airport in that city.
"""

from __future__ import annotations

from datetime import date
from typing import Any
from urllib.parse import urlencode

from .flight_prices import default_search_dates

# Destination id -> IATA city/airport code, Korean label, optional caveat.
DEST_AIRPORTS: dict[str, dict[str, str]] = {
    "jp-tokyo": {"code": "TYO", "label": "도쿄 (나리타, 하네다)"},
    "jp-osaka": {"code": "OSA", "label": "오사카 (간사이 등)"},
    "jp-fukuoka": {"code": "FUK", "label": "후쿠오카"},
    "jp-sapporo": {"code": "SPK", "label": "삿포로 (신치토세)"},
    "jp-okinawa": {"code": "OKA", "label": "오키나와 (나하)"},
    "tw-taipei": {"code": "TPE", "label": "타이베이 (타오위안, 쑹산)"},
    "hk-hongkong": {"code": "HKG", "label": "홍콩"},
    "cn-shanghai": {"code": "SHA", "label": "상하이 (푸둥, 훙차오)"},
    "cn-beijing": {"code": "BJS", "label": "베이징 (서우두, 다싱)"},
    "vn-danang": {"code": "DAD", "label": "다낭"},
    "vn-nhatrang": {"code": "CXR", "label": "나트랑 (깜라인)"},
    "vn-phuquoc": {"code": "PQC", "label": "푸꾸옥"},
    "vn-hanoi": {"code": "HAN", "label": "하노이 (노이바이)"},
    "vn-hochiminh": {"code": "SGN", "label": "호치민 (탄손녓)"},
    "th-bangkok": {"code": "BKK", "label": "방콕 (수완나품, 돈므앙)"},
    "th-chiangmai": {"code": "CNX", "label": "치앙마이"},
    "th-phuket": {"code": "HKT", "label": "푸켓"},
    "sg-singapore": {"code": "SIN", "label": "싱가포르 (창이)"},
    "ph-cebu": {"code": "CEB", "label": "세부 (막탄)"},
    "id-bali": {"code": "DPS", "label": "발리 (응우라라이)"},
    "my-kotakinabalu": {"code": "BKI", "label": "코타키나발루"},
    "my-kualalumpur": {"code": "KUL", "label": "쿠알라룸푸르"},
    "fr-paris": {"code": "PAR", "label": "파리 (샤를 드골, 오를리)"},
    "gb-london": {"code": "LON", "label": "런던 (히스로, 개트윅 등)"},
    "it-rome": {"code": "ROM", "label": "로마 (피우미치노 등)"},
    "es-barcelona": {"code": "BCN", "label": "바르셀로나 (엘프라트)"},
    "ch-interlaken": {"code": "ZRH", "label": "취리히",
                      "note": "인터라켄은 공항이 없어 취리히 공항 기준입니다. 공항에서 기차로 약 2시간 걸립니다."},
    "cz-prague": {"code": "PRG", "label": "프라하"},
    "de-frankfurt": {"code": "FRA", "label": "프랑크푸르트"},
    "tr-istanbul": {"code": "IST", "label": "이스탄불"},
    "us-newyork": {"code": "NYC", "label": "뉴욕 (JFK, 뉴어크 등)"},
    "us-la": {"code": "LAX", "label": "로스앤젤레스"},
    "us-hawaii": {"code": "HNL", "label": "호놀룰루"},
    "gu-guam": {"code": "GUM", "label": "괌"},
    "ca-vancouver": {"code": "YVR", "label": "밴쿠버"},
    "au-sydney": {"code": "SYD", "label": "시드니"},
    "au-melbourne": {"code": "MEL", "label": "멜버른 (툴라마린)"},
    "nz-auckland": {"code": "AKL", "label": "오클랜드"},
    "ae-dubai": {"code": "DXB", "label": "두바이"},
    "kr-seoul": {"code": "SEL", "label": "서울 (인천, 김포)"},
}

# Origin selector code -> representative departure city (the origin's city_ko).
ORIGIN_AIRPORTS: dict[str, dict[str, str]] = {
    "KR": {"code": "SEL", "label": "서울 (인천, 김포)"},
    "US": {"code": "NYC", "label": "뉴욕 (JFK, 뉴어크 등)"},
    "US-W": {"code": "LAX", "label": "로스앤젤레스"},
    "JP": {"code": "TYO", "label": "도쿄 (나리타, 하네다)"},
    "GB": {"code": "LON", "label": "런던 (히스로, 개트윅 등)"},
    "DE": {"code": "FRA", "label": "프랑크푸르트"},
    "AU": {"code": "SYD", "label": "시드니"},
    "CA": {"code": "YVR", "label": "밴쿠버"},
    "SG": {"code": "SIN", "label": "싱가포르 (창이)"},
    "TW": {"code": "TPE", "label": "타이베이 (타오위안, 쑹산)"},
}


def google_flights_url(
    origin_code: str,
    dest_code: str,
    currency: str,
    depart_date: str | None = None,
    return_date: str | None = None,
) -> str:
    q = f"Flights to {dest_code} from {origin_code}"
    if depart_date and return_date:
        q += f" on {depart_date} through {return_date}"
    query = urlencode({"q": q, "hl": "ko", "curr": currency})
    return f"https://www.google.com/travel/flights?{query}"


def flight_search(
    dest: dict[str, Any],
    origin: dict[str, Any],
    *,
    depart_date: str | None = None,
    return_date: str | None = None,
    today: date | None = None,
) -> dict[str, Any] | None:
    """Route summary plus tracking link with realistic near-term dates, or None for same city."""
    to = DEST_AIRPORTS.get(dest["id"])
    frm = ORIGIN_AIRPORTS.get(origin["code"])
    if not to or not frm or to["code"] == frm["code"]:
        return None
    if not (depart_date and return_date):
        depart_date, return_date = default_search_dates(dest.get("country_code"), today=today)
    return {
        "origin": dict(frm),
        "destination": dict(to),
        "google_flights_url": google_flights_url(
            frm["code"],
            to["code"],
            origin["currency_code"],
            depart_date=depart_date,
            return_date=return_date,
        ),
    }
