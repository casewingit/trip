"""SQLite database layer for tripwiki.wingcraft.co."""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

DATA_DIR = Path(os.environ.get("TRIP_DATA_DIR", "/app/data"))
DB_PATH = DATA_DIR / "trip.db"

_cache_lock = threading.Lock()
_cache_version = 0


def get_cache_version() -> int:
    with _cache_lock:
        return _cache_version


def bump_cache_version() -> int:
    global _cache_version
    with _cache_lock:
        _cache_version += 1
        return _cache_version


def ensure_data_dir() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    ensure_data_dir()
    conn = sqlite3.connect(DB_PATH, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS weather_snapshots (
                destination_id TEXT PRIMARY KEY,
                fetched_at TEXT NOT NULL,
                current_json TEXT NOT NULL,
                daily_json TEXT NOT NULL,
                aqi_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS exchange_rates (
                base_code TEXT PRIMARY KEY,
                fetched_at TEXT NOT NULL,
                provider_updated_at TEXT,
                rates_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS travel_advisories (
                country_code TEXT PRIMARY KEY,
                fetched_at TEXT NOT NULL,
                us_level INTEGER,
                us_title TEXT,
                us_updated_at TEXT,
                us_link TEXT,
                mofa_level INTEGER,
                mofa_summary TEXT
            );

            CREATE TABLE IF NOT EXISTS public_holidays (
                country_code TEXT PRIMARY KEY,
                fetched_at TEXT NOT NULL,
                holidays_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS advisory_feeds (
                country_code TEXT NOT NULL, provider TEXT NOT NULL,
                state TEXT NOT NULL, last_good_at TEXT, rows_json TEXT NOT NULL,
                PRIMARY KEY (country_code, provider)
            );

            CREATE TABLE IF NOT EXISTS flight_price_history (
                origin_code TEXT NOT NULL,
                dest_code TEXT NOT NULL,
                currency TEXT NOT NULL,
                observed_date TEXT NOT NULL,
                fetched_at TEXT NOT NULL,
                min_price INTEGER NOT NULL,
                median_price INTEGER NOT NULL,
                p25_price INTEGER NOT NULL,
                p75_price INTEGER NOT NULL,
                sample_count INTEGER NOT NULL,
                direct_min_price INTEGER,
                transfers INTEGER,
                airline TEXT,
                affiliate_path TEXT,
                annual_p25_price INTEGER,
                annual_p75_price INTEGER,
                window_label TEXT,
                sample_depart_date TEXT,
                sample_return_date TEXT,
                PRIMARY KEY (origin_code, dest_code, currency, observed_date)
            );

            CREATE TABLE IF NOT EXISTS sync_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                started_at TEXT NOT NULL,
                finished_at TEXT,
                trigger_type TEXT NOT NULL,
                status TEXT NOT NULL,
                weather_ok INTEGER DEFAULT 0,
                weather_total INTEGER DEFAULT 0,
                fx_ok INTEGER DEFAULT 0,
                advisories_ok INTEGER DEFAULT 0,
                holidays_ok INTEGER DEFAULT 0,
                error_summary TEXT
            );
            """
        )

        if 'state' not in {r['name'] for r in conn.execute('PRAGMA table_info(public_holidays)')}:
            # Legacy [] meant either no events or unsupported; never infer confirmed_empty.
            conn.execute("ALTER TABLE public_holidays ADD COLUMN state TEXT NOT NULL DEFAULT 'unavailable'")
            conn.execute("UPDATE public_holidays SET state='has_events' WHERE holidays_json != '[]'")

        flight_cols = {r['name'] for r in conn.execute('PRAGMA table_info(flight_price_history)')}
        if 'annual_p25_price' not in flight_cols:
            conn.execute("ALTER TABLE flight_price_history ADD COLUMN annual_p25_price INTEGER")
        if 'annual_p75_price' not in flight_cols:
            conn.execute("ALTER TABLE flight_price_history ADD COLUMN annual_p75_price INTEGER")
        if 'window_label' not in flight_cols:
            conn.execute("ALTER TABLE flight_price_history ADD COLUMN window_label TEXT")
        if 'sample_depart_date' not in flight_cols:
            conn.execute("ALTER TABLE flight_price_history ADD COLUMN sample_depart_date TEXT")
        if 'sample_return_date' not in flight_cols:
            conn.execute("ALTER TABLE flight_price_history ADD COLUMN sample_return_date TEXT")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def upsert_weather(
    destination_id: str,
    current_data: dict[str, Any],
    daily_data: list[dict[str, Any]],
    aqi_data: dict[str, Any],
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO weather_snapshots (destination_id, fetched_at, current_json, daily_json, aqi_json)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(destination_id) DO UPDATE SET
                fetched_at = excluded.fetched_at,
                current_json = excluded.current_json,
                daily_json = excluded.daily_json,
                aqi_json = excluded.aqi_json
            """,
            (
                destination_id,
                utc_now_iso(),
                json.dumps(current_data, ensure_ascii=False),
                json.dumps(daily_data, ensure_ascii=False),
                json.dumps(aqi_data, ensure_ascii=False),
            ),
        )
    bump_cache_version()


def get_weather(destination_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM weather_snapshots WHERE destination_id = ?",
            (destination_id,),
        ).fetchone()
    if not row:
        return None
    return {
        "fetched_at": row["fetched_at"],
        "current": json.loads(row["current_json"]),
        "daily": json.loads(row["daily_json"]),
        "aqi": json.loads(row["aqi_json"]),
    }


def get_all_weather_summary() -> dict[str, dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT destination_id, current_json, fetched_at FROM weather_snapshots").fetchall()
    result: dict[str, dict[str, Any]] = {}
    for row in rows:
        curr = json.loads(row["current_json"])
        result[row["destination_id"]] = {
            "temp": curr.get("temperature_2m"),
            "weather_code": curr.get("weather_code"),
            "fetched_at": row["fetched_at"],
        }
    return result


def upsert_exchange_rates(
    rates: dict[str, float],
    provider_updated_at: str | None = None,
    base_code: str = "USD",
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO exchange_rates (base_code, fetched_at, provider_updated_at, rates_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(base_code) DO UPDATE SET
                fetched_at = excluded.fetched_at,
                provider_updated_at = excluded.provider_updated_at,
                rates_json = excluded.rates_json
            """,
            (
                base_code,
                utc_now_iso(),
                provider_updated_at,
                json.dumps(rates, ensure_ascii=False),
            ),
        )
    bump_cache_version()


def get_exchange_rates(base_code: str = "USD") -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM exchange_rates WHERE base_code = ?",
            (base_code,),
        ).fetchone()
    if not row:
        return None
    return {
        "base_code": row["base_code"],
        "fetched_at": row["fetched_at"],
        "provider_updated_at": row["provider_updated_at"],
        "rates": json.loads(row["rates_json"]),
    }


def upsert_advisory(
    country_code: str,
    us_level: int | None = None,
    us_title: str | None = None,
    us_updated_at: str | None = None,
    us_link: str | None = None,
    mofa_level: int | None = None,
    mofa_summary: str | None = None,
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO travel_advisories (
                country_code, fetched_at, us_level, us_title, us_updated_at, us_link, mofa_level, mofa_summary
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(country_code) DO UPDATE SET
                fetched_at = excluded.fetched_at,
                us_level = COALESCE(excluded.us_level, travel_advisories.us_level),
                us_title = COALESCE(excluded.us_title, travel_advisories.us_title),
                us_updated_at = COALESCE(excluded.us_updated_at, travel_advisories.us_updated_at),
                us_link = COALESCE(excluded.us_link, travel_advisories.us_link),
                mofa_level = COALESCE(excluded.mofa_level, travel_advisories.mofa_level),
                mofa_summary = COALESCE(excluded.mofa_summary, travel_advisories.mofa_summary)
            """,
            (
                country_code,
                utc_now_iso(),
                us_level,
                us_title,
                us_updated_at,
                us_link,
                mofa_level,
                mofa_summary,
            ),
        )
    bump_cache_version()


def get_advisory(country_code: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM travel_advisories WHERE country_code = ?",
            (country_code,),
        ).fetchone()
    if not row:
        return None
    return dict(row)


def save_advisory_feed(code: str, provider: str, rows: list[dict] | None) -> None:
    """None = failed attempt; [] = complete, successful empty response."""
    with get_conn() as conn:
        if rows is None:
            conn.execute("""INSERT INTO advisory_feeds VALUES (?, ?, 'unavailable', NULL, '[]')
                ON CONFLICT(country_code,provider) DO UPDATE SET state='unavailable'""", (code, provider))
        else:
            conn.execute("INSERT OR REPLACE INTO advisory_feeds VALUES (?, ?, 'available', ?, ?)",
                         (code, provider, utc_now_iso(), json.dumps(rows, ensure_ascii=False)))
    bump_cache_version()


def get_advisory_feeds() -> dict:
    with get_conn() as conn:
        rows = conn.execute('SELECT * FROM advisory_feeds').fetchall()
    return {(r['country_code'], r['provider']): {
        'state': r['state'], 'last_good_at': r['last_good_at'], 'records': json.loads(r['rows_json'])
    } for r in rows}


def upsert_holidays(
    country_code: str,
    holidays: list[dict[str, Any]],
    state: str,
    *,
    preserve_existing_on_error: bool = False,
) -> None:
    with get_conn() as conn:
        if preserve_existing_on_error and state == "unavailable":
            existing = conn.execute(
                "SELECT state, holidays_json FROM public_holidays WHERE country_code = ?",
                (country_code,),
            ).fetchone()
            if existing and existing["state"] in ("has_events", "confirmed_empty"):
                # Keep the last known good holiday cache intact rather than wiping it on transient upstream errors.
                return
        conn.execute(
            """
            INSERT INTO public_holidays (country_code, fetched_at, holidays_json, state)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(country_code) DO UPDATE SET
                fetched_at = excluded.fetched_at,
                holidays_json = excluded.holidays_json, state = excluded.state
            """,
            (country_code, utc_now_iso(), json.dumps(holidays, ensure_ascii=False), state),
        )
    bump_cache_version()


def get_holidays(country_code: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM public_holidays WHERE country_code = ?",
            (country_code,),
        ).fetchone()
    if not row:
        return None
    return {
        "fetched_at": row["fetched_at"],
        "holidays": json.loads(row["holidays_json"]),
        "state": row["state"],
    }


def start_sync_log(trigger_type: str, weather_total: int) -> int:
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO sync_logs (started_at, trigger_type, status, weather_total)
            VALUES (?, ?, 'running', ?)
            """,
            (utc_now_iso(), trigger_type, weather_total),
        )
        return int(cur.lastrowid)


def finish_sync_log(
    log_id: int,
    status: str,
    weather_ok: int,
    fx_ok: bool,
    advisories_ok: int,
    holidays_ok: int,
    error_summary: str | None = None,
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE sync_logs
            SET finished_at = ?,
                status = ?,
                weather_ok = ?,
                fx_ok = ?,
                advisories_ok = ?,
                holidays_ok = ?,
                error_summary = ?
            WHERE id = ?
            """,
            (
                utc_now_iso(),
                status,
                weather_ok,
                1 if fx_ok else 0,
                advisories_ok,
                holidays_ok,
                error_summary,
                log_id,
            ),
        )
    bump_cache_version()


def get_latest_sync_log() -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM sync_logs ORDER BY id DESC LIMIT 1"
        ).fetchone()
    return dict(row) if row else None


def get_recent_sync_logs(limit: int = 10) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM sync_logs ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(r) for r in rows]


def upsert_flight_price_snapshot(
    origin_code: str,
    dest_code: str,
    currency: str,
    observed_date: str,
    summary: dict[str, Any],
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO flight_price_history (
                origin_code, dest_code, currency, observed_date, fetched_at,
                min_price, median_price, p25_price, p75_price, sample_count,
                direct_min_price, transfers, airline, affiliate_path,
                annual_p25_price, annual_p75_price, window_label, sample_depart_date, sample_return_date
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(origin_code, dest_code, currency, observed_date) DO UPDATE SET
                fetched_at = excluded.fetched_at,
                min_price = excluded.min_price,
                median_price = excluded.median_price,
                p25_price = excluded.p25_price,
                p75_price = excluded.p75_price,
                sample_count = excluded.sample_count,
                direct_min_price = excluded.direct_min_price,
                transfers = excluded.transfers,
                airline = excluded.airline,
                affiliate_path = excluded.affiliate_path,
                annual_p25_price = excluded.annual_p25_price,
                annual_p75_price = excluded.annual_p75_price,
                window_label = excluded.window_label,
                sample_depart_date = excluded.sample_depart_date,
                sample_return_date = excluded.sample_return_date
            """,
            (
                origin_code.upper(),
                dest_code.upper(),
                currency.upper(),
                observed_date,
                utc_now_iso(),
                int(summary["min_price"]),
                int(summary["median_price"]),
                int(summary["p25_price"]),
                int(summary["p75_price"]),
                int(summary["sample_count"]),
                summary.get("direct_min_price"),
                summary.get("transfers"),
                summary.get("airline"),
                summary.get("affiliate_path"),
                summary.get("annual_p25_price"),
                summary.get("annual_p75_price"),
                summary.get("window_label"),
                summary.get("sample_depart_date"),
                summary.get("sample_return_date"),
            ),
        )
    bump_cache_version()


def get_flight_price_history(
    origin_code: str,
    dest_code: str,
    currency: str,
    limit: int = 90,
) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT * FROM flight_price_history
            WHERE origin_code = ? AND dest_code = ? AND currency = ?
            ORDER BY observed_date DESC
            LIMIT ?
            """,
            (origin_code.upper(), dest_code.upper(), currency.upper(), limit),
        ).fetchall()
    return [dict(r) for r in rows]


def needs_flight_p75_upgrade() -> bool:
    """True when legacy flight rows exist without annual_p75_price (triggers one-time deploy refresh)."""
    with get_conn() as conn:
        has_any = conn.execute("SELECT 1 FROM flight_price_history LIMIT 1").fetchone()
        if not has_any:
            return False
        has_upgraded = conn.execute(
            "SELECT 1 FROM flight_price_history WHERE annual_p75_price IS NOT NULL LIMIT 1"
        ).fetchone()
    return has_upgraded is None
