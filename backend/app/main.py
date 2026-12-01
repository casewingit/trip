"""FastAPI entrypoint for tripwiki.wingcraft.co."""

from __future__ import annotations

import asyncio
import json
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import db, seo
from .airports import DEST_AIRPORTS, flight_search
from .flight_prices import build_flight_price_view
from .holiday_supplements import merged_feed, source_note
from .holidays import city_holidays
from .city_guides import CITY_GUIDES
from .reliability import advisory_view, power_view
from .seed_data import DESTINATION_MAP, DESTINATIONS, ORIGIN_COUNTRIES, ORIGIN_MAP
from .sync_service import is_db_stale, sync_all_data

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
# httpx INFO logs full URLs, including the MOFA credential in query parameters.
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger("trip.app")

STATIC_DIR = Path(os.environ.get("TRIP_STATIC_DIR", "/app/static"))
CONFIG_PATH = Path(os.environ.get("TRIP_AFFILIATES_PATH", "/app/config/affiliates.json"))
SYNC_HOUR_KST = int(os.environ.get("SYNC_HOUR_KST", "6"))
SYNC_MINUTE_KST = int(os.environ.get("SYNC_MINUTE_KST", "30"))

scheduler = AsyncIOScheduler(timezone="Asia/Seoul")


def load_affiliates_config() -> dict[str, Any]:
    if CONFIG_PATH.exists():
        try:
            return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception as exc:
            logger.warning("Failed to read affiliates config: %s", exc)
    return {
        "coupang_disclosure": "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.",
        "adsense_client": "",
        "adsense_slot": "",
        "travel_partners": [],
        "gear_items": [],
    }


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    scheduler.add_job(
        sync_all_data,
        trigger=CronTrigger(
            hour=SYNC_HOUR_KST, minute=SYNC_MINUTE_KST, timezone="Asia/Seoul"
        ),
        kwargs={"trigger_type": "daily_morning"},
        id="daily_morning_sync",
        replace_existing=True,
    )
    scheduler.start()
    logger.info(
        "Daily morning sync scheduled at %02d:%02d KST",
        SYNC_HOUR_KST,
        SYNC_MINUTE_KST,
    )

    if is_db_stale(max_age_hours=18.0):
        logger.info("DB is empty or stale; launching initial background sync...")
        asyncio.create_task(sync_all_data(trigger_type="startup"))

    yield
    scheduler.shutdown(wait=False)


app = FastAPI(title=f"{seo.SITE_NAME} ({seo.SITE_ALT_NAME})", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    latest = db.get_latest_sync_log()
    return {
        "ok": True,
        "last_sync": latest.get("finished_at") if latest else None,
        "last_status": latest.get("status") if latest else "pending",
    }


@app.get("/api/bootstrap")
async def bootstrap(response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, max-age=60, s-maxage=600"
    weather_summary = db.get_all_weather_summary()
    latest = db.get_latest_sync_log()
    job = scheduler.get_job("daily_morning_sync")
    affiliates = load_affiliates_config()

    feeds = db.get_advisory_feeds()
    configured = bool(os.getenv("MOFA_API_KEY", "").strip())
    destinations_compact = []
    for d in DESTINATIONS:
        safety = advisory_view(d["country_code"], feeds, configured)
        w = weather_summary.get(d["id"], {})
        destinations_compact.append(
            {
                "id": d["id"],
                "country_code": d["country_code"],
                "country_name_ko": d["country_name_ko"],
                "country_name_en": d["country_name_en"],
                "city_name_ko": d["city_name_ko"],
                "city_name_en": d["city_name_en"],
                "flag": d["flag"],
                "region": d["region"],
                "popular": d["popular"],
                "timezone": d["timezone"],
                "currency_code": d["currency_code"],
                "safety_level": safety["mofa_level"] or -1,  # unknown (never 0 = safe)
                "safety_label": safety["mofa_label"],
                "temp": w.get("temp"),
                "weather_code": w.get("weather_code"),
            }
        )

    return {
        "page_meta": seo.home_meta(),
        "origins": ORIGIN_COUNTRIES,
        "destinations": destinations_compact,
        "sync": {
            "latest": latest,
            "next_run_at": job.next_run_time.isoformat() if job and job.next_run_time else None,
            "schedule_label": f"매일 오전 {SYNC_HOUR_KST:02d}:{SYNC_MINUTE_KST:02d} (KST)",
        },
        "ads": {
            "coupang_disclosure": affiliates.get("coupang_disclosure", ""),
            "coupang_banner": affiliates.get("coupang_banner", {"enabled": False, "src": "", "height": 140}),
            "adsense_client": affiliates.get("adsense_client", ""),
            "adsense_slot": affiliates.get("adsense_slot", ""),
            "travel_partners": affiliates.get("travel_partners", []),
        },
    }


@app.get("/api/trip")
async def get_trip_briefing(
    response: Response,
    to: str = Query("jp-tokyo", description="Destination ID"),
    from_code: str = Query("KR", alias="from", description="Origin country code"),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, max-age=60, s-maxage=600"
    dest = DESTINATION_MAP.get(to)
    if not dest:
        raise HTTPException(status_code=404, detail="Unknown destination")

    origin = ORIGIN_MAP.get(from_code) or ORIGIN_MAP["KR"]

    weather = db.get_weather(dest["id"])
    code = dest["country_code"]
    us = db.get_advisory(code) if code not in ("US", "GU") else None
    advisory = {"country_code": code, "fetched_at": None, "us_level": None, "us_title": None,
                "us_link": None, "us_updated_at": None, **(us or {}),
                "us_state": "not_applicable" if code in ("US", "GU") else "available" if us and us["us_level"] else "unavailable",
                **current_mofa(code)}
    holidays = db.get_holidays(dest["country_code"])
    holiday_list = city_holidays(dest, merged_feed(code, holidays["holidays"] if holidays else []))
    holiday_state = holidays["state"] if holidays else "unavailable"
    if holiday_list:
        # Official supplements can fill countries the feed does not support.
        holiday_state = "has_events"
    elif holiday_state == "has_events":
        # Country feed has entries, but none apply to this city from today on.
        holiday_state = "confirmed_empty"
    fx_row = db.get_exchange_rates("USD")
    latest_sync = db.get_latest_sync_log()
    affiliates = load_affiliates_config()

    # Compute origin <-> destination exchange rate from USD base
    fx_info: dict[str, Any] | None = None
    if fx_row and fx_row.get("rates"):
        rates = fx_row["rates"]
        o_curr = origin["currency_code"]
        d_curr = dest["currency_code"]
        o_rate = rates.get(o_curr)
        d_rate = rates.get(d_curr)
        if o_rate and d_rate:
            # 1 dest currency in origin currency
            one_dest_in_origin = o_rate / d_rate
            unit = dest.get("fx_unit", 1)
            if o_curr == d_curr:
                unit = 1
            fx_info = {
                "origin_currency": o_curr,
                "origin_symbol": origin["currency_symbol"],
                "origin_name_ko": origin["currency_name_ko"],
                "dest_currency": d_curr,
                "dest_symbol": dest["currency_symbol"],
                "dest_name_ko": dest["currency_name_ko"],
                "unit": unit,
                "unit_in_origin": round(one_dest_in_origin * unit, 2),
                "one_dest_in_origin": one_dest_in_origin,
                "one_origin_in_dest": d_rate / o_rate,
                "fetched_at": fx_row["fetched_at"],
                "provider_updated_at": fx_row["provider_updated_at"],
            }

    power = power_view(origin, dest)
    plug_compatible = power["pin_fit"] == "compatible"  # legacy, pin fit only
    flight = dest["flight_hours_from_kr"] if origin["code"] == "KR" else None

    # Smart context-aware Coupang Partners gear recommendations
    gear_pool = affiliates.get("gear_items", [])
    dynamic_tags = set(dest.get("gear_tags", [])) - {"adapter"}
    if not plug_compatible:
        dynamic_tags.add("adapter")
    if weather and weather.get("daily"):
        max_rain = max(
            (day.get("precip_prob") or 0 for day in weather["daily"][:3]),
            default=0,
        )
        max_uv = max(
            (day.get("uv_max") or 0 for day in weather["daily"][:3]),
            default=0,
        )
        if max_rain >= 45:
            dynamic_tags.add("umbrella")
        if max_uv >= 7:
            dynamic_tags.add("sun")

    scored_gear: list[tuple[int, dict[str, Any]]] = []
    for item in gear_pool:
        if not str(item.get("url", "")).startswith("https://"):
            continue  # link pending in config/affiliates.json
        item_tags = set(item.get("tags", []))
        if "adapter" in item_tags and power["pin_fit"] != "adapter_needed":
            continue
        overlap = len(item_tags & dynamic_tags)
        priority = item.get("priority", 0)
        scored_gear.append((overlap * 10 + priority, item))
    scored_gear.sort(key=lambda x: x[0], reverse=True)
    recommended_gear = [item for _, item in scored_gear[:6]]
    country_picks = resolve_country_picks(dest, affiliates)
    travel_brands = resolve_travel_brands(dest, affiliates)

    return {
        "page_meta": seo.city_meta(dest),
        "origin": origin,
        "destination": {**dest, "plug_note": {
            "compatible": "핀 규격 일치. 전압과 주파수는 기기 라벨을 확인하세요.",
            "partial": "일부 핀 규격만 겹칩니다. 숙소 소켓과 실제 플러그를 확인하세요.",
            "adapter_needed": "출발지 플러그에 핀 어댑터가 필요합니다. 변압 기능은 없습니다.",
        }[power["pin_fit"]], "baseline_safety": {
            "level": advisory["mofa_level"] or -1, "label": advisory["mofa_label"],
            "summary": advisory["mofa_summary"] or "공식 지역별 경보 원문 확인",
            "cautions": dest["safety_notes"],
        }},
        **power,
        "flight_from_origin": flight,
        "flight_search": current_flight_search(dest, origin),
        "holidays_state": holiday_state,
        "plug_compatible": plug_compatible,
        "weather": weather,
        "fx": fx_info,
        "advisory": advisory,
        "holidays": holiday_list,
        "holidays_source": source_note(code) if holiday_list else None,
        "city_guide": CITY_GUIDES.get(dest["id"]),
        "recommended_gear": recommended_gear,
        "country_picks": country_picks,
        "travel_brands": travel_brands,
        "travel_brands_disclosure": affiliates.get("travel_brands_disclosure", ""),
        "coupang_disclosure": affiliates.get("coupang_disclosure", ""),
        "travel_partners": affiliates.get("travel_partners", []),
        "last_sync_at": latest_sync.get("finished_at") if latest_sync else None,
    }


@app.get("/api/sync/status")
async def sync_status() -> dict[str, Any]:
    job = scheduler.get_job("daily_morning_sync")
    return {
        "latest": db.get_latest_sync_log(),
        "recent": db.get_recent_sync_logs(7),
        "next_run_at": job.next_run_time.isoformat() if job and job.next_run_time else None,
        "schedule_label": f"매일 오전 {SYNC_HOUR_KST:02d}:{SYNC_MINUTE_KST:02d} (KST)",
    }


@app.post("/api/admin/sync")
async def trigger_manual_sync(
    request: Request,
    x_sync_token: str | None = Header(default=None),
) -> dict[str, Any]:
    expected = os.environ.get("ADMIN_SYNC_TOKEN", "").strip()
    client_host = request.client.host if request.client else ""
    is_local = client_host in ("127.0.0.1", "::1", "localhost")

    if expected:
        if x_sync_token != expected:
            raise HTTPException(status_code=403, detail="Invalid sync token")
    elif not is_local:
        raise HTTPException(
            status_code=403,
            detail="Manual sync is restricted to localhost unless ADMIN_SYNC_TOKEN is set",
        )

    result = await sync_all_data(trigger_type="manual")
    return result


MAX_COUNTRY_PICKS = 3


def resolve_travel_brands(dest: dict[str, Any], affiliates: dict[str, Any]) -> list[dict[str, Any]]:
    """Travelpayouts brand cards for the destination; links come only from the account's Links tool."""
    if dest["country_code"] == "KR":
        return []  # home country of the audience: no outbound travel booking offers
    airport = (DEST_AIRPORTS.get(dest["id"]) or {}).get("label", dest["city_name_ko"])
    values = {"city": dest["city_name_ko"], "country": dest["country_name_ko"], "airport": airport}
    cards = []
    for brand in affiliates.get("travel_brands", []):
        url = str(brand.get("url", ""))
        if not url.startswith("https://"):
            continue
        cards.append({
            "id": brand["id"], "brand": brand.get("brand", ""), "badge": brand.get("badge", ""),
            "title": brand.get("title", "").format(**values),
            "description": brand.get("description", "").format(**values),
            "cta": brand.get("cta", "보기"), "url": url,
        })
    return cards


def resolve_country_picks(dest: dict[str, Any], affiliates: dict[str, Any]) -> list[dict[str, Any]]:
    """Country-specific must-have items (destination override, else country), only those with a live link."""
    config = affiliates.get("country_picks", {})
    picks = config.get(dest["id"]) or config.get(dest["country_code"]) or []
    catalog = {g["id"]: {"name": g.get("name"), "price_hint": g.get("price_hint"), "url": g.get("url")}
               for g in affiliates.get("gear_items", [])}
    catalog.update({p["id"]: {"name": p.get("title"), "price_hint": None, "url": p.get("url")}
                    for p in affiliates.get("travel_partners", [])})
    result = []
    for pick in picks:
        item = catalog.get(pick.get("item"))
        if not item or not str(item.get("url", "")).startswith("https://"):
            continue
        result.append({"id": pick["item"], "hook": pick["hook"], "why": pick["why"], **item})
        if len(result) >= MAX_COUNTRY_PICKS:
            break
    return result


def current_mofa(code: str) -> dict:
    return advisory_view(code, db.get_advisory_feeds(), bool(os.getenv("MOFA_API_KEY", "").strip()))


def current_flight_search(dest: dict[str, Any], origin: dict[str, Any]) -> dict[str, Any] | None:
    base = flight_search(dest, origin)
    if not base:
        return None
    currency = origin["currency_code"]
    history = db.get_flight_price_history(base["origin"]["code"], base["destination"]["code"], currency)
    return {
        **base,
        "price": build_flight_price_view(history, currency=currency),
    }


@app.get("/api/policies/{slug}")
async def get_policy(slug: str) -> dict:
    if slug not in seo.POLICIES:
        raise HTTPException(status_code=404, detail="Unknown policy")
    return seo.policy_page(slug)


@app.api_route("/sitemap.xml", methods=["GET", "HEAD"], include_in_schema=False)
async def sitemap() -> Response:
    return Response(seo.sitemap_xml(), media_type="application/xml")


@app.api_route("/robots.txt", methods=["GET", "HEAD"], include_in_schema=False)
async def robots() -> PlainTextResponse:
    return PlainTextResponse(f"User-agent: *\nAllow: /\n\nSitemap: {seo.public_base_url()}/sitemap.xml\n")


@app.api_route("/llms.txt", methods=["GET", "HEAD"], include_in_schema=False)
async def llms() -> PlainTextResponse:
    return PlainTextResponse(seo.llms_text())


@app.api_route("/ads.txt", methods=["GET", "HEAD"], include_in_schema=False)
async def ads_txt() -> PlainTextResponse:
    content = os.getenv("ADS_TXT_CONTENT", "")
    return PlainTextResponse(content) if content.strip() else PlainTextResponse("Not found\n", status_code=404)


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
def home_document() -> HTMLResponse:
    return HTMLResponse(seo.render_html(STATIC_DIR, seo.home_meta(), seo.home_body()))


@app.api_route("/city/{dest_id}", methods=["GET", "HEAD"], include_in_schema=False)
@app.api_route("/city/{dest_id}/", methods=["GET", "HEAD"], include_in_schema=False)
def city_document(dest_id: str, request: Request) -> Response:
    dest = DESTINATION_MAP.get(dest_id.lower())
    if dest is None:
        raise HTTPException(status_code=404, detail="Unknown destination")
    canonical_path = seo.city_path(dest)
    if request.url.path != canonical_path:
        query = f"?{request.url.query}" if request.url.query else ""
        return RedirectResponse(canonical_path + query, status_code=301)
    origin = ORIGIN_MAP.get(request.query_params.get("from"), ORIGIN_MAP["KR"])
    holidays_row = db.get_holidays(dest["country_code"])
    holiday_list = city_holidays(dest, merged_feed(dest["country_code"], holidays_row["holidays"] if holidays_row else []))
    body = seo.city_body(
        dest,
        current_mofa(dest["country_code"]),
        origin,
        holidays=holiday_list,
        flight=current_flight_search(dest, origin),
    )
    return HTMLResponse(seo.render_html(STATIC_DIR, seo.city_meta(dest), body))


def policy_document(request: Request) -> HTMLResponse:
    page = seo.policy_page(request.url.path.lstrip("/"))
    return HTMLResponse(seo.render_html(STATIC_DIR, page["page_meta"], seo.policy_body(page)))


for slug in seo.POLICIES:
    app.add_api_route(f"/{slug}", policy_document, methods=["GET", "HEAD"], include_in_schema=False)

@app.api_route("/favicon.svg", methods=["GET", "HEAD"], include_in_schema=False)
def favicon() -> FileResponse:
    path = STATIC_DIR / "favicon.svg"
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Icon not built")
    return FileResponse(path, media_type="image/svg+xml")


# Only registered documents and built assets are public, not an arbitrary SPA fallback.
assets_dir = STATIC_DIR / "assets"
if assets_dir.is_dir():
    app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")
