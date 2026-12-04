"""Public HTTP document contract. TestClient does not start network collectors."""
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

import pytest

from app import db, main
from app.seed_data import DESTINATION_MAP

BASE = "https://tripwiki.wingcraft.co"
POLICIES = ("/about", "/sources", "/privacy", "/terms")


class Document(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.text = {}
        self.meta = {}
        self.hrefs = []
        self.canonicals = []
        self.capture = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("title", "h1") or (tag == "script" and attrs.get("type") == "application/ld+json"):
            assert tag not in self.text
            self.text[tag] = ""
            self.capture = tag
        if tag == "meta" and (key := attrs.get("name") or attrs.get("property")):
            assert key not in self.meta
            self.meta[key] = attrs["content"]
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs["href"])
        if tag == "a":
            self.hrefs.append(attrs["href"])

    def handle_endtag(self, tag):
        if tag == self.capture:
            self.capture = None

    def handle_data(self, data):
        if self.capture:
            self.text[self.capture] += data

    @property
    def schema(self):
        return json.loads(self.text["script"])["@graph"]


@pytest.fixture(autouse=True)
def document_environment(tmp_path, monkeypatch):
    monkeypatch.delenv("PUBLIC_BASE_URL", raising=False)
    monkeypatch.delenv("ADS_TXT_CONTENT", raising=False)
    monkeypatch.setattr(main, "STATIC_DIR", tmp_path / "static-without-build")


def get_document(api, path, url=None):
    result = api.get(path, follow_redirects=False)
    assert result.status_code == 200
    assert result.headers["content-type"].startswith("text/html")
    doc = Document(result.text)
    canonical = url or BASE + path
    assert doc.canonicals == [canonical]
    assert doc.meta["og:url"] == canonical and doc.meta["og:type"] == "website"
    assert doc.meta["og:title"] == doc.text["title"]
    assert doc.meta["og:description"] == doc.meta["description"]
    assert doc.meta["twitter:card"] == "summary"
    assert doc.text["h1"] in result.text.split('<div id="root">', 1)[1]
    return doc, result.text


def test_home_city_index(api):
    doc, _ = get_document(api, "/")
    assert doc.text["h1"] == "트립위키"
    assert doc.meta["naver-site-verification"] == "9a71d3642bcff349e60419174b1d8513d34d72c7"
    assert doc.meta["og:site_name"] == "트립위키"
    assert doc.meta["og:locale"] == "ko_KR"
    assert doc.schema == [{"@type": "WebSite", "name": "트립위키", "alternateName": "TripWiki", "url": BASE + "/", "inLanguage": "ko"}]
    assert len(DESTINATION_MAP) == 40
    assert [href for href in doc.hrefs if href.startswith("/city/")] == [f"/city/{slug}" for slug in DESTINATION_MAP]
    assert set(POLICIES) <= set(doc.hrefs)


def test_initial_html_city_documents(api):
    docs = []
    for slug, city, official, review in [
        ("jp-fukuoka", "후쿠오카", "https://vjw-lp.digital.go.jp/ko/", None),
        ("tw-taipei", "타이베이", "https://twac.immigration.gov.tw", "2026-11-27"),
    ]:
        path = f"/city/{slug}"
        doc, html = get_document(api, path)
        docs.append(doc)
        assert doc.text["title"] == f"{city} 여행 준비 | 시차, 날씨, 전압, 입국 정보 — 트립위키"
        assert doc.text["h1"] == f"{city} 여행 준비"
        assert city in doc.meta["description"]
        assert official in doc.hrefs
        assert "/city/jp-tokyo" in doc.hrefs and "/" in doc.hrefs
        webpage, breadcrumb = doc.schema
        assert webpage["@type"] == "WebPage" and webpage["inLanguage"] == "ko"
        assert webpage["about"] == {"@type": "Place", "name": city}
        assert webpage["url"] == BASE + path and webpage["dateModified"] == "2026-11-28"
        assert breadcrumb["@type"] == "BreadcrumbList"
        assert [step["item"] for step in breadcrumb["itemListElement"]] == [BASE + "/", BASE + path]
        assert "FAQPage" not in html
        assert all(heading in html for heading in ("입국 준비", "전압과 플러그", "여행경보와 안전"))
        if review:
            assert f'<time datetime="{review}">{review}</time>' in html
        else:
            assert "검수일 미기록" in html
        data = api.get("/api/trip", params={"to": slug, "from": "KR"}).json()
        assert data["destination"]["visa_summary"] in html
        assert data["destination"]["voltage"] in html
        assert data["advisory"]["mofa_label"] in html
        assert data["page_meta"]["schema"]["@graph"] == doc.schema
    assert docs[0].meta["og:description"] != docs[1].meta["og:description"]
    assert docs[0].hrefs != docs[1].hrefs


def test_city_advisory_shared_and_escaped(api, monkeypatch):
    monkeypatch.setenv("MOFA_API_KEY", "fixture")
    db.save_advisory_feed("AE", "mofa", [{"region_ty": "전체", "alarm_lvl": 3, "remark": "<b>원문 주의</b>"}])
    db.save_advisory_feed("AE", "mofa_special", [])
    _, html = get_document(api, "/city/ae-dubai")
    assert "3단계 출국권고" in html and "&lt;b&gt;원문 주의&lt;/b&gt;" in html
    assert "<b>원문 주의</b>" not in html
    db.save_advisory_feed("AE", "mofa_special", None)
    _, html = get_document(api, "/city/ae-dubai")
    assert "최신 경보 확인 필요" in html and "3단계 출국권고" not in html
    assert "검수 당시 UAE 전 지역 3단계" in html  # editorial history, not current state


@pytest.mark.parametrize("path", ["/city/unknown-slug", "/city/UNKNOWN/", "/city/unknown/extra", "/unknown", "/index.html", "/api/unknown", "/assets/unknown.js"])
def test_unknown_paths_are_404(api, path):
    result = api.get(path, follow_redirects=False)
    assert result.status_code == 404 and '<div id="root">' not in result.text


@pytest.mark.parametrize("path", ["/city/JP-TOKYO/", "/city/JP-TOKYO", "/city/jp-tokyo/"])
def test_city_variants_301(api, path):
    response = api.get(path, follow_redirects=False)
    assert (response.status_code, response.headers["location"]) == (301, "/city/jp-tokyo")


def test_query_variants_and_public_base(api, monkeypatch):
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://example.test///")
    headers = {"host": "unrelated.test", "x-forwarded-host": "other.test"}
    response = api.get("/city/JP-TOKYO/?from=US", headers=headers, follow_redirects=False)
    assert response.status_code == 301 and response.headers["location"] == "/city/jp-tokyo?from=US"
    html = api.get(response.headers["location"], headers=headers).text
    assert Document(html).canonicals == ["https://example.test/city/jp-tokyo"]
    assert "미국 (동부) 출발 기준" in html
    assert "Sitemap: https://example.test/sitemap.xml" in api.get("/robots.txt").text
    assert "https://example.test/city/jp-tokyo" in api.get("/sitemap.xml").text
    assert "https://example.test/city/jp-tokyo" in api.get("/llms.txt").text


def test_head_matches_document_status(api):
    assert api.head("/city/jp-tokyo").status_code == 200
    assert api.head("/city/JP-TOKYO/", follow_redirects=False).status_code == 301
    assert api.head("/privacy").status_code == 200
    assert api.head("/sitemap.xml").status_code == 200


def test_sitemap_only_canonical_200_documents(api):
    result = api.get("/sitemap.xml")
    assert result.status_code == 200 and result.headers["content-type"].startswith("application/xml")
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    root = ET.fromstring(result.content)
    urls = {el.findtext("s:loc", namespaces=ns): el.findtext("s:lastmod", namespaces=ns) for el in root}
    expected = {"/", *POLICIES, *(f"/city/{slug}" for slug in DESTINATION_MAP)}
    assert len(root) == len(urls) == 45 and set(urls) == {BASE + path for path in expected}
    assert urls[BASE + "/city/tw-taipei"] == "2026-11-28"
    assert urls[BASE + "/city/jp-fukuoka"] == "2026-11-28" and urls[BASE + "/"] is None
    for url, lastmod in urls.items():
        doc, _ = get_document(api, urlsplit(url).path)
        assert doc.schema[0].get("dateModified") == lastmod


def test_robots_and_llms(api):
    robots = api.get("/robots.txt")
    assert robots.status_code == 200 and robots.headers["content-type"].startswith("text/plain")
    assert robots.text.splitlines() == ["User-agent: *", "Allow: /", "", f"Sitemap: {BASE}/sitemap.xml"]
    llms = api.get("/llms.txt")
    assert llms.status_code == 200 and llms.headers["content-type"] == "text/plain; charset=utf-8"
    assert set(re.findall(r"https://tripwiki\.wingcraft\.co/city/[a-z0-9-]+", llms.text)) == {f"{BASE}/city/{slug}" for slug in DESTINATION_MAP}
    for text in (*POLICIES, "Open-Meteo", "ExchangeRate-API", "외교부 0404", "U.S. State Department", "Nager.Date", "Travelpayouts", "검수일"):
        assert text in llms.text


def test_ads_txt_only_from_explicit_config(api, monkeypatch):
    for value in (None, "", " \n\t"):
        if value is not None:
            monkeypatch.setenv("ADS_TXT_CONTENT", value)
        result = api.get("/ads.txt")
        assert result.status_code == 404 and result.headers["content-type"].startswith("text/plain")
    content = "ads.example, placeholder, DIRECT\nother.example, placeholder, RESELLER\n"
    monkeypatch.setenv("ADS_TXT_CONTENT", content)
    result = api.get("/ads.txt")
    assert result.status_code == 200 and result.headers["content-type"].startswith("text/plain")
    assert result.text == content


@pytest.mark.parametrize("path, terms", [
    ("/about", ["편집 기준", "문의 및 정정"]),
    ("/sources", ["Open-Meteo", "ExchangeRate-API", "외교부 0404", "U.S. State Department", "Nager.Date", "Travelpayouts", "편집 검수일", "잘못된 정보"]),
    ("/privacy", ["localStorage", "출발국", "여행지", "즐겨찾기", "체크리스트", "서버", "제휴 링크", "쿠키", "Travelpayouts"]),
    ("/terms", ["참고용 여행 정보", "최신 원문", "쿠팡 파트너스", "수수료", "Travelpayouts"]),
])
def test_policies_server_html_and_spa_payload(api, path, terms):
    doc, html = get_document(api, path)
    payload = api.get(f"/api/policies{path}").json()
    assert doc.text["title"] == payload["page_meta"]["title"]
    assert doc.text["h1"] == payload["heading"]
    assert doc.text["h1"] in doc.text["title"]
    assert "도시 브리핑으로 돌아가기" in html and "/" in doc.hrefs
    assert set(POLICIES) <= set(doc.hrefs)
    for text in terms:
        assert text in html
    for item in payload["sections"]:
        assert item["heading"] in html
        assert all(href in doc.hrefs for _, href in item["links"])


def test_build_shell_replaces_marked_head_and_preserves_assets(api, tmp_path, monkeypatch):
    index = Path(__file__).resolve().parents[2] / "frontend" / "index.html"
    monkeypatch.setattr(main, "STATIC_DIR", tmp_path)
    (tmp_path / "index.html").write_text(index.read_text().replace("/src/main.tsx", "/assets/test-build.js"))
    _, rendered = get_document(api, "/city/jp-fukuoka")
    assert "/assets/test-build.js" in rendered and "trip:head:" not in rendered
    assert '<div id="root"></div>' not in rendered


def test_serves_only_approved_favicon_asset(api, tmp_path, monkeypatch):
    frontend = Path(__file__).resolve().parents[2] / "frontend"
    monkeypatch.setattr(main, "STATIC_DIR", tmp_path)
    assert api.get("/favicon.svg").status_code == 404
    icon = (frontend / "public" / "favicon.svg").read_bytes()
    (tmp_path / "favicon.svg").write_bytes(icon)
    (tmp_path / "index.html").write_text((frontend / "index.html").read_text())
    response = api.get("/favicon.svg")
    assert response.headers["content-type"] == "image/svg+xml" and response.content == icon
    assert 'href="/favicon.svg"' in api.get("/").text


def test_city_ssr_includes_holidays_and_flight_route(api):
    doc, html = get_document(api, "/city/tw-taipei")
    assert "다가오는 현지 공휴일" in html
    assert "항공권 가격" in html
    assert "SEL" in html and "TPE" in html
    assert any(href.startswith("https://www.google.com/travel/flights?") for href in doc.hrefs)

    _, seoul_html = get_document(api, "/city/kr-seoul")
    assert "<h2>항공권 가격</h2>" not in seoul_html


def test_public_documents_have_no_middle_dots(api):
    for path in ("/", *POLICIES, "/city/jp-tokyo", "/city/tw-taipei", "/city/ae-dubai"):
        _, html = get_document(api, path)
        assert "\u00b7" not in html, path


@pytest.mark.parametrize("path", ["/", "/city/jp-tokyo", "/privacy", "/terms"])
def test_travelpayouts_drive_in_every_document_head(api, path):
    _, html = get_document(api, path)
    head = html.split("</head>", 1)[0]
    assert head.count("https://emrldco.com/NjA5NzY1.js?t=609765") == 1
    assert html.count("emrldco.com") == 1  # only once, and only in <head>
