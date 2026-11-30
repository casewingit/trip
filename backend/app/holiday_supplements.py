"""Official holiday data that Nager.Date lacks or gets wrong (issue #8).

Every entry is transcribed from an official government publication read on
VERIFIED_AT. Where a country has a supplement for a date, it replaces the
Nager.Date entry for that date. Islamic dates fixed by moon sighting are only
included once a government has published them, marked tentative when the
government itself says so.

Not covered yet: Malaysia (official list not reachable at verification time)
and the UAE's Islamic holidays (set by moon sighting, no published dates).
"""

from __future__ import annotations

from typing import Any

VERIFIED_AT = "2026-11-30"

SOURCES = {
    "TH": ("https://www.bot.or.th/en/financial-institutions-holiday.html",
           "태국 중앙은행 금융기관 휴일 공고 (No. 31/2568, No. 37/2569) 기준"),
    "TW": ("https://www.dgpa.gov.tw/informationlist?uid=30",
           "대만 행정원 인사행정총처 정부기관 근무일력 (115년, 116년) 기준"),
    "CN": ("https://www.news.cn/politics/20261105/f90cd6ad4df94ab4833b141e52ccfc13/c.html",
           "중국 국무원 판공청 2027년 공휴일 안배 통지 (국판발명전 [2026] 10호) 기준"),
    "ID": ("https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027",
           "인도네시아 3부 장관 공동결정(SKB) 2027년 국가 공휴일 기준, 공동휴가(cuti bersama) 제외"),
    "VN": ("https://hatinh.gov.vn/vi/bai-viet/tet-nguyen-dan-2027-cong-chuc-vien-chuc-duoc-nghi-7-ngay-lien-tuc",
           "베트남 내무부 통보 11483/TB-BNV (공무원 기준) 반영"),
    "PH": ("https://www.gmanetwork.com/news/topstories/nation/1001999/malaca-ang-bares-holidays-for-2027/story",
           "필리핀 대통령 포고 제1427호 반영, 이슬람 명절은 별도 포고 후 추가"),
    "AE": ("https://u.ae/en/information-and-services/public-holidays-and-religious-affairs/public-holidays",
           "UAE 정부 공식 공휴일 기준, 이슬람 명절은 월출 관측으로 확정되어 제외"),
    "GU": ("https://col.guamcourts.gov/sites/default/files/01gc010.pdf",
           "괌 법전 1 GCA §1000 기준 (주말이면 미국 연방 관행에 따라 대체)"),
}


def _days(country: str, name_ko: str, local: str, *dates: str, tentative: bool = False) -> list[dict[str, Any]]:
    return [{"date": d, "name": local, "localName": local, "name_ko": name_ko + (" (예정)" if tentative else ""),
             "country": country} for d in dates]


def _range(start: str, end: str) -> list[str]:
    from datetime import date, timedelta
    s, e = date.fromisoformat(start), date.fromisoformat(end)
    return [(s + timedelta(days=i)).isoformat() for i in range((e - s).days + 1)]


SUPPLEMENTS: dict[str, list[dict[str, Any]]] = {
    "TH": [
        *_days("TH", "푸미폰 국왕 탄신일 대체휴일 (아버지의 날)", "Substitution for H.M. King Bhumibol's Birthday", "2026-12-07"),
        *_days("TH", "제헌절", "Constitution Day", "2026-12-10", "2027-12-10"),
        *_days("TH", "추가 특별 휴일 (금융기관)", "Additional special holiday", "2026-12-16"),
        *_days("TH", "한 해의 마지막 날", "New Year's Eve", "2026-12-31", "2027-12-31"),
        *_days("TH", "새해 첫날", "New Year's Day", "2027-01-01"),
        *_days("TH", "마카부차 대체휴일", "Substitution for Makha Bucha Day", "2027-02-22"),
        *_days("TH", "짜끄리 왕조 기념일", "Chakri Memorial Day", "2027-04-06"),
        *_days("TH", "송끄란", "Songkran Festival", "2027-04-13", "2027-04-14", "2027-04-15"),
        *_days("TH", "노동절 대체휴일", "Substitution for National Labor Day", "2027-05-03"),
        *_days("TH", "국왕 대관식 기념일", "Coronation Day", "2027-05-04"),
        *_days("TH", "위사카부차", "Visakha Bucha Day", "2027-05-20"),
        *_days("TH", "수티다 왕비 탄신일", "H.M. Queen Suthida's Birthday", "2027-06-03"),
        *_days("TH", "아사나하부차 대체휴일", "Substitution for Asarnha Bucha Day", "2027-07-19"),
        *_days("TH", "국왕 탄신일", "H.M. King Maha Vajiralongkorn's Birthday", "2027-07-28"),
        *_days("TH", "시리낏 왕대비 탄신일 (어머니의 날)", "H.M. Queen Sirikit the Queen Mother's Birthday", "2027-08-12"),
        *_days("TH", "푸미폰 국왕 서거 기념일", "H.M. King Bhumibol Adulyadej the Great Memorial Day", "2027-10-13"),
        *_days("TH", "쭐랄롱꼰 대왕 기념일 대체휴일", "Substitution for H.M. King Chulalongkorn the Great Memorial Day", "2027-10-25"),
        *_days("TH", "푸미폰 국왕 탄신일 대체휴일 (아버지의 날)", "Substitution for H.M. King Bhumibol's Birthday", "2027-12-06"),
    ],
    "TW": [
        *_days("TW", "제헌기념일", "行憲紀念日", "2026-12-25"),
        *_days("TW", "개국기념일 (새해 첫날)", "開國紀念日", "2027-01-01"),
        *_days("TW", "춘절 연휴", "春節", *_range("2027-02-04", "2027-02-10")),
        *_days("TW", "평화기념일 대체휴일", "和平紀念日 補假", "2027-03-01"),
        *_days("TW", "어린이날, 청명절 연휴", "兒童節、清明節", *_range("2027-04-04", "2027-04-06")),
        *_days("TW", "노동절 대체휴일", "勞動節 補假", "2027-04-30"),
        *_days("TW", "단오절", "端午節", "2027-06-09"),
        *_days("TW", "중추절", "中秋節", "2027-09-15"),
        *_days("TW", "공자 탄신일 (스승의 날)", "孔子誕辰紀念日", "2027-09-28"),
        *_days("TW", "국경일 (쌍십절) 대체휴일", "國慶日 補假", "2027-10-11"),
        *_days("TW", "타이완 광복 및 구닝터우 대첩 기념일", "臺灣光復暨金門古寧頭大捷紀念日", "2027-10-25"),
        *_days("TW", "제헌기념일 대체휴일", "行憲紀念日 補假", "2027-12-24"),
        *_days("TW", "개국기념일 대체휴일", "開國紀念日 補假", "2027-12-31"),
    ],
    "CN": [
        *_days("CN", "새해 연휴", "元旦", *_range("2027-01-01", "2027-01-03")),
        *_days("CN", "춘절 연휴", "春节", *_range("2027-02-05", "2027-02-13")),
        *_days("CN", "청명절 연휴", "清明节", *_range("2027-04-03", "2027-04-05")),
        *_days("CN", "노동절 연휴", "劳动节", *_range("2027-05-01", "2027-05-05")),
        *_days("CN", "단오절", "端午节", "2027-06-09"),
        *_days("CN", "중추절", "中秋节", "2027-09-15"),
        *_days("CN", "국경절 연휴", "国庆节", *_range("2027-10-01", "2027-10-07")),
    ],
    "ID": [
        *_days("ID", "이스라 미라즈", "Isra Mikraj Nabi Muhammad", "2027-01-05", "2027-12-26"),
        *_days("ID", "임렉 (음력 설)", "Tahun Baru Imlek", "2027-02-06"),
        *_days("ID", "녜피 (힌두 새해, 침묵의 날)", "Hari Suci Nyepi", "2027-03-08"),
        *_days("ID", "이둘피트리 (르바란)", "Idulfitri", "2027-03-10", "2027-03-11", tentative=True),
        *_days("ID", "이둘아드하 (희생제)", "Iduladha", "2027-05-17", tentative=True),
        *_days("ID", "와이삭 (석가탄신일)", "Hari Raya Waisak", "2027-05-20"),
        *_days("ID", "이슬람 새해", "Tahun Baru Islam", "2027-06-06"),
        *_days("ID", "무함마드 탄신일", "Maulid Nabi Muhammad", "2027-08-15"),
    ],
    "VN": [
        *_days("VN", "뗏 (설) 연휴", "Tết Nguyên đán", *_range("2027-02-04", "2027-02-10")),
        *_days("VN", "국경일 연휴", "Quốc khánh", "2027-09-02", "2027-09-03"),
    ],
    "PH": [
        *_days("PH", "모든 영혼의 날", "All Souls' Day", "2027-11-02"),
    ],
    "AE": [
        *_days("AE", "UAE 국경일", "Eid Al Etihad", "2026-12-02", "2026-12-03", "2027-12-02", "2027-12-03"),
        *_days("AE", "새해 첫날", "New Year's Day", "2027-01-01"),
    ],
    "GU": [
        *_days("GU", "카마린 성모의 날", "Our Lady of Camarin Day", "2026-12-08", "2027-12-08"),
        *_days("GU", "크리스마스", "Christmas", "2026-12-25"),
        *_days("GU", "새해 첫날", "New Year's Day", "2027-01-01"),
        *_days("GU", "마틴 루서 킹 데이", "Martin Luther King, Jr. Day", "2027-01-18"),
        *_days("GU", "괌 역사와 차모로 유산의 날", "Guam History and CHamoru Heritage Day", "2027-03-01"),
        *_days("GU", "메모리얼 데이", "Memorial Day", "2027-05-31"),
        *_days("GU", "독립기념일 대체휴일", "Independence Day (observed)", "2027-07-05"),
        *_days("GU", "괌 해방기념일", "Liberation Day", "2027-07-21"),
        *_days("GU", "노동절", "Labor Day", "2027-09-06"),
        *_days("GU", "모든 영혼의 날", "All Souls' Day", "2027-11-02"),
        *_days("GU", "재향군인의 날", "Veterans' Day", "2027-11-11"),
        *_days("GU", "추수감사절", "Thanksgiving", "2027-11-25"),
        *_days("GU", "크리스마스 대체휴일", "Christmas (observed)", "2027-12-24"),
        *_days("GU", "새해 첫날 대체휴일", "New Year's Day (observed)", "2027-12-31"),
    ],
}

# Nager.Date entries that the official list does not contain.
SUPPRESS: dict[str, dict[str, str]] = {
    "PH": {"2027-10-31": "All Saints' Day Eve is not in Proclamation No. 1427"},
}


def source_note(country: str) -> dict[str, str] | None:
    if country not in SOURCES:
        return None
    url, label = SOURCES[country]
    return {"url": url, "label": label, "verified_at": VERIFIED_AT}


def merged_feed(country: str, stored: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Nager.Date rows minus suppressed dates, with official supplements taking precedence by date."""
    extra = SUPPLEMENTS.get(country, [])
    covered = {h["date"] for h in extra}
    suppressed = SUPPRESS.get(country, {})
    kept = [h for h in stored if h.get("date") not in covered and h.get("date") not in suppressed]
    return kept + [dict(h) for h in extra]
