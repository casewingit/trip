"""Public document metadata and no-JS content, backed by the briefing's seed data."""

from __future__ import annotations

import json
import os
from html import escape
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree.ElementTree import Element, SubElement, tostring

from .city_guides import CITY_GUIDES
from .flight_prices import round_display_fare
from .reliability import power_view
from .seed_data import DESTINATIONS

SITE_NAME = "트립위키"
SITE_ALT_NAME = "TripWiki"
# Initial editorial assembly of these public city documents (not a fact verification date).
CITY_DOCUMENT_REVISION = "2026-11-28"
MOFA_URL = "https://www.0404.go.kr/ntnSafetyInfo/list"
ISSUES_URL = "https://github.com/casewingit/trip/issues"
SOURCES = (
    ("Open-Meteo — 날씨 및 대기질", "https://open-meteo.com/"),
    ("ExchangeRate-API — 환율", "https://www.exchangerate-api.com/"),
    ("외교부 0404 — 여행경보 및 특별여행주의보", MOFA_URL),
    ("U.S. State Department — 미국 국무부 해외여행 경보", "https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html"),
    ("Nager.Date — 현지 공휴일", "https://date.nager.at/"),
    ("Travelpayouts (Aviasales) — 항공권 참고 시세", "https://www.travelpayouts.com/"),
)


def section(heading, text, *links):
    return {"heading": heading, "text": text, "links": links}


# Render from these same sections in the initial HTML and on in-app navigation.
POLICIES = {
    "about": {
        "heading": "서비스 소개",
        "description": f"{SITE_NAME} 서비스의 목적, 여행 정보 편집 기준과 문의 방법을 안내합니다.",
        "sections": (
            section("무엇을 제공하나요?", f"{SITE_NAME}({SITE_ALT_NAME})는 출발지와 여행지의 시차, 날씨, 환율, 전압, 입국 절차, 여행경보를 한곳에서 비교하는 한국어 여행 준비 도구입니다."),
            section("편집 기준", "자동 수집 데이터와 사람이 원문을 대조한 정보를 구분합니다. 입국 안내는 적용 여권과 방문 목적을 확인하고, 일부 지역에 적용되는 여행경보를 도시 전체 경보로 단정하지 않습니다.", ("출처와 갱신 기준", "/sources")),
            section("문의 및 정정", "서비스 오류나 정보 정정은 프로젝트 문의 경로를 이용해 주세요. 도시 URL, 해당 항목, 확인한 공식 원문을 알려주시면 검토에 도움이 됩니다. 게시물이 공개될 수 있으므로 여권 번호, 연락처, 예약 정보는 올리지 마세요.", ("프로젝트 이슈 및 문의 (GitHub)", ISSUES_URL)),
        ),
    },
    "sources": {
        "heading": "데이터 출처와 갱신 기준",
        "description": f"{SITE_NAME}의 날씨, 환율, 경보, 공휴일 출처와 갱신 시각, 검수일의 차이, 오류 정정 방법을 안내합니다.",
        "sections": (
            section("데이터 제공 기관", "날씨와 예보, 환율, 공휴일, 여행경보는 아래 기관에서 수집합니다. 국가별 입국 조건과 원문 링크는 도시별 브리핑을 참고하세요. 외교부 경보 자동 수집은 키가 설정된 경우 사용하며, 미국 국무부 경보와 별도로 표시합니다.", *SOURCES),
            section("수집 시각과 편집 검수일", "자동 수집은 기본 매일 오전 6시 30분(한국 시간)에 1회 실행하며, 이후 일반 조회에는 저장된 캐시 데이터를 우선 제공합니다. 실시간 재조회가 필요한 경우에도 분당 요청 수(RPM) 제한과 대상별 쿨다운으로 외부 API 오동작을 방지하며, 제한 초과나 일시 장애 시에는 마지막 정상 캐시 데이터를 기준 시각과 함께 표시합니다. 공급자가 제공한 기준 시각과 서버 수집 시각은 다를 수 있습니다. 편집 검수일은 특정 항목의 원문을 대조한 날짜로, 발효일이나 전체 DB 갱신일이 아닙니다. 미검수, 미지원, 조회 실패는 확인 완료로 처리하지 않습니다."),
            section("잘못된 정보가 있나요?", "도시 URL, 수정할 문장, 확인 날짜와 공식 근거를 제보해 주세요. 입국과 경보처럼 여행에 바로 영향을 주는 정보는 여행 전에 공식 기관의 최신 안내를 먼저 확인하세요.", ("프로젝트 이슈 및 정정 제보 (GitHub)", ISSUES_URL)),
        ),
    },
    "privacy": {
        "heading": "개인정보처리방침",
        "description": f"{SITE_NAME}의 브라우저 저장 항목과 서버 요청, 방문 통계, 제휴 링크와 제휴 스크립트, 광고 쿠키에 관한 안내입니다.",
        "sections": (
            section("이 브라우저에 저장하는 정보", "출발국, 선택한 여행지, 즐겨찾기, 도시별 체크리스트(직접 작성한 항목과 체크 상태 포함)를 브라우저 localStorage에 저장합니다. 다른 기기로 동기화하지 않으며 브라우저 설정에서 이 사이트의 저장 데이터를 삭제할 수 있습니다."),
            section("서버 요청과 개인정보", "회원가입이나 개인정보 입력 양식을 제공하지 않으며, 이름, 이메일, 여권정보를 서비스 서버에 수집하거나 저장하지 않습니다. 즐겨찾기, 체크리스트와 화면에서 선택한 여권 발급국은 서버에 보내지 않습니다. 브리핑을 조회할 때는 도시 ID와 출발국 코드가 요청에 포함됩니다. 통신 및 보안, 장애 대응 과정의 접속 로그에는 IP 주소 등 기술 정보가 남을 수 있습니다."),
            section("방문 통계와 이용 분석", "서비스를 개선하기 위해 Google Analytics 4와 Microsoft Clarity를 사용합니다. 두 도구는 쿠키나 유사 기술로 방문한 페이지, 클릭과 스크롤 같은 이용 행태, 기기와 브라우저 정보, 대략적인 지역을 수집하며, Clarity는 화면 이용 과정을 재구성한 세션 기록을 만들 수 있습니다. 이름이나 이메일 같은 개인정보는 보내지 않고, 직접 작성한 체크리스트 항목은 Clarity 기록에서 가립니다. 브라우저의 쿠키 설정에서 저장을 거부할 수 있습니다.", ("Google 애널리틱스 개인정보 보호", "https://support.google.com/analytics/answer/6004245?hl=ko"), ("Microsoft 개인정보처리방침", "https://www.microsoft.com/ko-kr/privacy/privacystatement")),
            section("Travelpayouts 제휴 스크립트", "여행 서비스 제휴를 위해 모든 페이지에서 Travelpayouts(Go Travel Un Limited)가 제공하는 Drive 스크립트를 불러옵니다. 이 스크립트는 페이지의 일부 여행 서비스 링크(항공, 숙소, 투어 등)를 제휴 링크로 바꾸거나 관련 여행 상품을 표시할 수 있으며, 이를 위해 Travelpayouts와 해당 여행 서비스가 브라우저 정보, 방문 및 클릭 내역을 처리하거나 쿠키를 사용할 수 있습니다. 브라우저의 쿠키 설정과 추적 차단 기능으로 제한할 수 있습니다.", ("Travelpayouts 개인정보처리방침", "https://support.travelpayouts.com/hc/en-us/articles/4408491722898-Privacy-Policy")),
            section("제휴 서비스와 광고 쿠키", "준비물의 제휴 링크를 열면 제휴사가 브라우저 정보와 이용 내역을 자체 방침에 따라 처리하거나 쿠키를 사용할 수 있습니다. 향후 Google 광고를 표시하면 Google 및 광고 파트너가 광고 게재, 측정, 맞춤 설정을 위해 쿠키나 유사 식별자를 사용할 수 있습니다. 광고 활성화 전 적용되는 동의 및 선택 절차를 제공하며, 브라우저의 쿠키 설정과 Google 광고 설정에서 선택을 변경할 수 있습니다.", ("Google 광고에 관한 개인정보 안내", "https://policies.google.com/technologies/ads?hl=ko"), ("Google 광고 설정", "https://myadcenter.google.com/")),
            section("문의", "일반적인 개인정보 처리 문의 방법은 서비스 소개를 참고하세요. 외부 문의 게시물에 개인정보를 포함하지 마세요.", ("문의 방법", "/about")),
        ),
    },
    "terms": {
        "heading": "이용조건 및 제휴 안내",
        "description": f"{SITE_NAME}의 이용조건, 여행 정보의 한계와 쿠팡 파트너스, 여행 서비스 제휴 수수료 고지 원칙입니다.",
        "sections": (
            section("참고용 여행 정보", "이 서비스는 여행 준비를 돕는 참고자료이며 법률이나 의료 조언, 입국 가능 여부에 관한 공식 판정이 아닙니다. 여권 종류, 방문 목적, 체류 기간, 경유지에 따라 조건이 달라질 수 있습니다."),
            section("최종 확인과 이용 범위", "정보는 변경되거나 갱신이 늦을 수 있고, 환율은 결제와 환전 수수료를 반영하지 않습니다. 신청, 결제, 출발 전에는 관련 정부 기관, 대사관, 항공사 등 최종 권한이 있는 곳의 최신 원문을 확인하세요. 정상적인 서비스 이용을 방해하거나 출처를 오인시키는 방식으로 정보를 사용하지 마세요.", ("데이터 출처 확인", "/sources")),
            section("쿠팡 파트너스와 광고", "쿠팡 파트너스 활동의 일환으로 제휴 링크를 통한 구매가 이루어지면 일정액의 수수료를 제공받을 수 있습니다. 대가성 제휴는 이용자가 쉽게 알아볼 수 있게 표시하며, 상품의 가격, 배송, 거래 조건은 판매처에서 확인해야 합니다."),
            section("여행 서비스 제휴 (Travelpayouts)", "항공, 숙소, 투어 등 일부 여행 서비스 링크는 Travelpayouts 제휴 링크로 연결될 수 있으며, 이를 통해 예약이 이루어지면 일정액의 수수료를 제공받을 수 있습니다. 가격, 예약, 환불 조건은 각 여행 서비스에서 확인해야 합니다."),
        ),
    },
}


def public_base_url() -> str:
    return (os.getenv("PUBLIC_BASE_URL", "").strip() or "https://tripwiki.wingcraft.co").rstrip("/")


def city_path(dest: dict) -> str:
    return f"/city/{dest['id']}"


def city_lastmod(dest: dict) -> str:
    # Do not stamp every page with today's date or the success of an unrelated sync.
    dates = [fact["verified_at"] for fact in (dest["entry_requirements"], dest["safety_review"])
             if fact and fact.get("verified_at")]
    return max([CITY_DOCUMENT_REVISION, *dates])


def page_meta(title, description, path, schema_builder, *, og_type="website") -> dict:
    base = public_base_url()
    url = base + path
    return {"path": path, "title": title, "description": description, "canonical": url,
            "og_type": og_type, "schema": {"@context": "https://schema.org", "@graph": schema_builder(base, url)}}


def home_meta() -> dict:
    return page_meta(
        f"{SITE_NAME} ({SITE_ALT_NAME}) — 여행지 시차, 날씨, 환율, 입국 정보",
        f"{len(DESTINATIONS)}개 여행지의 시차, 날씨, 전압, 입국 준비와 여행경보를 확인하세요. 출발지와 여행지를 선택해 한곳에서 비교할 수 있습니다.",
        "/", lambda _, url: [{"@type": "WebSite", "name": SITE_NAME, "alternateName": SITE_ALT_NAME, "url": url, "inLanguage": "ko"}],
    )


def city_meta(dest: dict) -> dict:
    city = dest["city_name_ko"]
    def schema(base, url):
        webpage = {"@type": "WebPage", "name": f"{city} 여행 준비", "url": url, "inLanguage": "ko",
                   "about": {"@type": "Place", "name": city}}
        webpage["dateModified"] = city_lastmod(dest)
        return [webpage, {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "도시 목록", "item": base + "/"},
            {"@type": "ListItem", "position": 2, "name": city, "item": url},
        ]}]

    return page_meta(f"{city} 여행 준비 | 시차, 날씨, 전압, 입국 정보 — {SITE_NAME}",
                     f"{dest['country_name_ko']} {city} 여행 준비: 현지 전원은 {dest['voltage']}, "
                     f"플러그 {', '.join(dest['plug_types'])}형입니다. 시차와 날씨, 입국 안내, 여행경보의 공식 확인 경로를 살펴보세요.",
                     city_path(dest), schema)


def policy_page(slug: str) -> dict:
    policy = POLICIES[slug]
    meta = page_meta(f"{policy['heading']} — {SITE_NAME}", policy["description"], f"/{slug}",
                     lambda _, url: [{"@type": "WebPage", "name": policy["heading"], "url": url, "inLanguage": "ko"}])
    return {**policy, "page_meta": meta}


def link(label: str, href: str) -> str:
    return f'<a href="{escape(href)}">{escape(label)}</a>'


def document_body(body: str) -> str:
    policies = " | ".join(link(p["heading"], f"/{slug}") for slug, p in POLICIES.items())
    return f'<main class="document-shell document-copy">{body}<footer aria-label="서비스 안내">{policies}</footer></main>'


def city_index(destinations) -> str:
    return '<ul class="document-index">' + "".join(
        f'<li>{link(dest["city_name_ko"], city_path(dest))}</li>' for dest in destinations
    ) + '</ul>'


def home_body() -> str:
    return document_body(f'<h1>{SITE_NAME}</h1><p>시차, 날씨, 전압, 입국과 안전 정보를 확인할 여행지를 선택하세요.</p>'
                         f'<nav aria-label="도시 목록"><h2>도시 목록</h2>{city_index(DESTINATIONS)}</nav>')


def city_body(
    dest: dict,
    advisory: dict,
    origin: dict,
    holidays: list[dict] | None = None,
    flight: dict | None = None,
) -> str:
    city = escape(dest["city_name_ko"])
    entry = dest["entry_requirements"]
    entry_date = entry["verified_at"]
    entry_status = (f'한국 일반여권 단기 관광 기준 (검수 <time datetime="{escape(entry_date)}">{escape(entry_date)}</time>)'
                    if entry_date else "미검수 참고 정보 (검수일 미기록)")
    entry_links = [(dest["entry_link_label"], dest["entry_link_url"])]
    entry_links += [(urlsplit(url).hostname or "근거 문서", url) for url in entry["official_sources"] if url != dest["entry_link_url"]]
    power = power_view(origin, dest)
    pin = {"compatible": "핀 규격 일치", "partial": "콘센트별 핀 확인", "adapter_needed": "핀 어댑터 필요"}[power["pin_fit"]]
    voltage = {"compatible": "정격 전압이 같습니다.",
               "voltage_mismatch": "출발지와 전압대가 다릅니다. 단일 전압 기기를 바로 연결하지 마세요.",
               "check_label": "기기의 입력 전압 범위를 확인하세요."}[power["electrical_fit"]]
    safety = dest["safety_review"]
    safety_url = safety["official_sources"][0] if safety else MOFA_URL
    safety_note = (f'<p>원문 검수 <time datetime="{escape(safety["verified_at"])}">{escape(safety["verified_at"])}</time>: '
                   f'{escape(safety["summary"])}</p>') if safety else ""
    # Never publish a single level for regional, special, or incomplete feed responses.
    current = escape(advisory["mofa_label"])
    if advisory["mofa_summary"]:
        current += f' — {escape(advisory["mofa_summary"])}'
    guide = CITY_GUIDES.get(dest["id"])
    guide_html = ""
    if guide:
        transfers = "".join(
            f'<li><strong>{escape(t["airport"])}</strong>: {escape(t["mode"])}, {escape(t["duration"])}, {escape(t["fare"])}. {escape(t["note"])}</li>'
            for t in guide["airport_transfers"]
        )
        prices = "".join(
            f'<li><strong>{escape(p["item"])}</strong>: {escape(p["range"])} ({escape(p["basis"])})</li>'
            for p in guide["price_anchors"]
        )
        pitfalls = "".join(
            f'<li><strong>{escape(tip["when"])}</strong>: {escape(tip["tip"])}</li>'
            for tip in guide["local_pitfalls"]
        )
        faqs = "".join(
            f'<dt>{escape(qa["q"])}</dt><dd>{escape(qa["a"])}</dd>'
            for qa in guide["faqs"]
        )
        guide_html = (
            f'<section><h2>공항 이동과 체감 물가 ({escape(guide["as_of"])} 참고)</h2>'
            f'<ul>{transfers}</ul><ul>{prices}</ul><ul>{pitfalls}</ul></section>'
            f'<section><h2>{city} 여행 자주 묻는 질문</h2><dl>{faqs}</dl></section>'
        )
    holidays_html = ""
    if holidays:
        holiday_items = []
        for day in holidays:
            date_str = day["date"] if not day.get("end_date") else f'{day["date"]}~{day["end_date"]}'
            label = day.get("name_ko") or day.get("name") or day.get("localName") or ""
            orig = day.get("localName")
            suffix = f" ({orig})" if orig and orig != label else ""
            holiday_items.append(f'<li><time datetime="{escape(day["date"])}">{escape(date_str)}</time> {escape(label)}{escape(suffix)}</li>')
        holidays_html = f'<section><h2>다가오는 현지 공휴일</h2><ul>{"".join(holiday_items)}</ul></section>'
    flight_html = ""
    if flight:
        f_orig = flight["origin"]
        f_dest = flight["destination"]
        f_hours = dest.get("flight_hours_from_kr") if origin.get("code") == "KR" else None
        f_time = f'<p>한국 출발 기준 예상 비행 시간: {escape(f_hours)}</p>' if f_hours else ""
        f_note = f'<p>{escape(f_dest["note"])}</p>' if f_dest.get("note") else ""
        f_price_html = ""
        f_price = flight.get("price") or {}
        if f_price.get("state") == "available" and f_price.get("today_price"):
            currency_code = str(f_price.get("currency", ""))
            unit = "원" if currency_code == "KRW" else f" {currency_code}"
            today_val = round_display_fare(int(f_price["today_price"]), currency_code)
            typical_val = round_display_fare(int(f_price["typical_price"]), currency_code)
            fare_str = f"{today_val:,}{unit}"
            typical_str = f"{typical_val:,}{unit}"
            window = f_price.get("window_label") or "왕복"
            f_price_html = (
                f'<p>{escape(str(window))} 시세 약 {escape(fare_str)} '
                f'({escape(str(f_price.get("status_label", "")))}, '
                f'{escape(str(f_price.get("baseline_label", "평균 시세")))} 약 {escape(typical_str)})</p>'
            )
        flight_html = (
            f'<section><h2>항공권 가격</h2>'
            f'<p>{escape(f_orig["code"])} ({escape(f_orig["label"])}) → {escape(f_dest["code"])} ({escape(f_dest["label"])})</p>'
            f'{f_price_html}{f_time}{f_note}'
            f'<p>{link("Google 항공편에서 날짜별 추적하기", flight["google_flights_url"])}</p></section>'
        )
    return document_body(f'''
        <nav aria-label="현재 위치">{link("도시 목록", "/")} / <span aria-current="page">{city}</span></nav>
        <h1>{city} 여행 준비</h1>
        <p>{escape(dest["country_name_ko"])}, {escape(dest["timezone"])}, {escape(dest["currency_code"])}</p>
        <section><h2>입국 준비</h2><p>{entry_status}</p><p>{escape(dest["visa_summary"])}</p>
        <ul>{''.join(f'<li>{link(label, url)}</li>' for label, url in entry_links)}</ul></section>
        <section><h2>전압과 플러그</h2><p>현지 {escape(dest["voltage"])}, {escape(" / ".join(dest["plug_types"]))} 타입.</p>
        <p>{escape(origin["name_ko"])} 출발 기준: {pin}. {voltage} 핀 어댑터는 변압기가 아닙니다. 기기의 입력 전압과 주파수를 확인하세요.</p></section>
        <section><h2>여행경보와 안전</h2><p>{current}</p>{safety_note}
        <p>{link("외교부 지역별 경보 지도", safety_url)}</p>
        <p>생활 및 여행 참고사항 (공식 경보와 별도)</p>
        <ul>{''.join(f'<li>{escape(note)}</li>' for note in dest["safety_notes"])}</ul></section>
        {holidays_html}
        {guide_html}
        {flight_html}
        <nav aria-label="주요 여행지"><h2>주요 여행지</h2>
        {city_index(d for d in DESTINATIONS if d["popular"] and d["id"] != dest["id"])}</nav>
    ''')


def policy_body(page: dict) -> str:
    sections = []
    for item in page["sections"]:
        links = "".join(f'<li>{link(label, url)}</li>' for label, url in item["links"])
        sections.append(f'<section><h2>{escape(item["heading"])}</h2><p>{escape(item["text"])}</p>'
                        + (f'<ul>{links}</ul>' if links else '') + '</section>')
    return document_body(f'{link("도시 브리핑으로 돌아가기", "/")}<h1>{escape(page["heading"])}</h1>{"".join(sections)}')


HEAD_START = "<!-- trip:head:start -->"
HEAD_END = "<!-- trip:head:end -->"
ROOT = '<div id="root"></div>'
BARE_TEMPLATE = f'<!doctype html><html lang="ko"><head><meta charset="utf-8">' \
                f'<meta name="viewport" content="width=device-width, initial-scale=1">{HEAD_START}{HEAD_END}' \
                f'</head><body>{ROOT}</body></html>'


# Travelpayouts Drive (affiliate link conversion and travel offers), installed site-wide by the owner's
# decision on 2026-12-01. Disclosed in /privacy and /terms and in the footer. Snippet as issued by Travelpayouts.
TRAVELPAYOUTS_DRIVE_SNIPPET = """<script nowprocket data-noptimize="1" data-cfasync="false" data-wpfc-render="false" seraph-accel-crit="1" data-no-defer="1" data-cmp-ab="2">
  (function () {
      var script = document.createElement("script");
      script.async = 1;
      script.setAttribute("data-cmp-ab","2");
      script.src = 'https://emrldco.com/NjA5NzY1.js?t=609765';
      document.head.appendChild(script);
  })();
</script>"""


def render_html(static_dir: Path, meta: dict, body: str) -> str:
    try:
        template = (static_dir / "index.html").read_text(encoding="utf-8")
    except FileNotFoundError:
        template = BARE_TEMPLATE  # Documents work without JS or a frontend build.
    before, start, marked = template.partition(HEAD_START)
    _, end, after = marked.partition(HEAD_END)
    if not (start and end) or ROOT not in after:
        raise RuntimeError("Frontend index template does not match the public document build; rebuild frontend")
    title, description, canonical, og_type = (escape(meta[k]) for k in ("title", "description", "canonical", "og_type"))
    schema = json.dumps(meta["schema"], ensure_ascii=False).replace("<", "\\u003c")
    head = f'''
    <title>{title}</title>
    <meta name="description" content="{description}">
    <link rel="canonical" href="{canonical}">
    <meta property="og:site_name" content="{escape(SITE_NAME)}">
    <meta property="og:locale" content="ko_KR">
    <meta property="og:title" content="{title}">
    <meta property="og:description" content="{description}">
    <meta property="og:url" content="{canonical}">
    <meta property="og:type" content="{og_type}">
    <meta name="twitter:card" content="summary">
    <meta name="naver-site-verification" content="9a71d3642bcff349e60419174b1d8513d34d72c7">
    <script id="trip-schema" type="application/ld+json">{schema}</script>
    {TRAVELPAYOUTS_DRIVE_SNIPPET}
    '''
    return before + head + after.replace(ROOT, f'<div id="root">{body}</div>', 1)


def sitemap_xml() -> bytes:
    base = public_base_url()
    tree = Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    urls = [("/", None), *((city_path(d), city_lastmod(d)) for d in DESTINATIONS),
            *((f"/{slug}", None) for slug in POLICIES)]
    for path, updated in urls:
        element = SubElement(tree, "url")
        SubElement(element, "loc").text = base + path
        if updated:
            SubElement(element, "lastmod").text = updated
    return tostring(tree, encoding="utf-8", xml_declaration=True)


def llms_text() -> str:
    base = public_base_url()
    policies = [f"- [{p['heading']}]({base}/{slug}): {p['description']}" for slug, p in POLICIES.items()]
    cities = [f"- [{d['city_name_ko']} — {d['country_name_ko']}]({base}{city_path(d)})" for d in DESTINATIONS]
    sources = ", ".join(label.split(" — ")[0] for label, _ in SOURCES)
    return "\n".join([
        f"# {SITE_NAME}", "", "> 출발지와 여행지의 시차, 날씨, 전압, 입국, 안전 정보를 비교하는 한국어 여행 준비 서비스.",
        "", f"{sources}에서 수집합니다. 기본 매일 오전 6시 30분(한국 시간)에 갱신을 시도합니다. "
        "입국 및 안전 정보의 원문 검수일은 자동 수집 시각과 별도이며, 미검수나 조회 실패를 표시합니다.",
        "", "## 서비스 및 정책", "", f"- [도시 목록]({base}/)", *policies, "", "## 도시별 브리핑", "", *cities, "",
    ])
