import { useState } from "react";
import type { FreshnessItem, PublicHoliday, RefreshFeedback, TripBriefingResponse } from "../types";
import { formatShortWeekday, getAqiMeta, getOutfitTip, getWeatherMeta } from "../utils/time";
import { WeatherIcon } from "./WeatherIcon";
import { trackEvent } from "../utils/analytics";

function FreshnessFooter({
  item,
  refreshing,
  feedback,
  onRefresh,
  refreshLabel = "최신 확인",
}: {
  item?: FreshnessItem;
  refreshing?: boolean;
  feedback?: RefreshFeedback | null;
  onRefresh?: () => void;
  refreshLabel?: string;
}) {
  if (!item && !onRefresh && !feedback) return null;
  return (
    <div className="tb-freshness-wrap">
      <div className="tb-freshness-bar">
        {item && (
          <span className={item.is_stale ? "tb-freshness-label tb-freshness-stale" : "tb-freshness-label"}>
            {item.label}
          </span>
        )}
        {onRefresh && (
          <button
            type="button"
            className="tb-refresh-btn"
            disabled={refreshing}
            onClick={onRefresh}
          >
            {refreshing ? "확인 중..." : refreshLabel}
          </button>
        )}
      </div>
      {feedback && (
        <p className="tb-refresh-note" role="status" data-status={feedback.status}>
          {feedback.message}
        </p>
      )}
    </div>
  );
}

export const MOFA = "https://www.0404.go.kr/ntnSafetyInfo/list";
export function SafetyBrief({ trip }: {trip: TripBriefingResponse}) {
  const {advisory: a, destination: d} = trip;
  return <section id="safety" tabIndex={-1} aria-labelledby="tb-safety-heading">
    <h2 id="tb-safety-heading" className="tb-sub">여행경보와 긴급 연락처</h2>
    <p className="tb-safety" data-level={a?.mofa_level ?? "unknown"} data-state={a?.mofa_state ?? "unavailable"}>{a?.mofa_label ?? "공식 경보 확인 필요"}</p>
    {a?.mofa_summary && <p>{a.mofa_summary}</p>}
    {d.safety_review && <p className="tb-label">{d.safety_review.summary}</p>}
    <p className="tb-safety-link"><a className="tb-link" href={d.safety_review?.official_sources[0] ?? MOFA} target="_blank" rel="noopener noreferrer">외교부 지역별 경보 지도 ↗</a></p>
    <dl className="tb-emergency-grid" aria-label="현지 긴급 연락처">
      <div><dt>경찰</dt><dd>{d.emergency.police}</dd></div>
      <div><dt>구급/소방</dt><dd>{d.emergency.ambulance}</dd></div>
      <div><dt>영사관/대사관</dt><dd>{d.emergency.embassy}</dd></div>
      <div><dt>외교부 영사콜센터</dt><dd><a href="tel:+82232100404">+82-2-3210-0404</a></dd></div>
    </dl>
  </section>;
}

const measure = (value: number | null | undefined, unit: string) => typeof value === "number" && Number.isFinite(value) ? `${Math.round(value)}${unit}` : "—";
const localDate = (zone: string) => new Intl.DateTimeFormat("sv-SE", {timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());
const sunTime = (value?: string | null) => value?.match(/T(\d{2}:\d{2})/)?.[1] ?? null;

export function LocalWeather({
  weather,
  destination,
  freshness,
  refreshing,
  feedback,
  onRefresh,
}: Pick<TripBriefingResponse, "weather" | "destination"> & {
  freshness?: FreshnessItem;
  refreshing?: boolean;
  feedback?: RefreshFeedback | null;
  onRefresh?: () => void;
}) {
  const current = weather?.current;
  const first = weather?.daily[0];
  const aq = weather?.aqi.us_aqi;
  const today = localDate(destination.timezone);
  const sunrise = sunTime(first?.sunrise);
  const sunset = sunTime(first?.sunset);
  return <section aria-labelledby="tb-weather-heading">
    <div className="tb-inline-between tb-weather-heading"><h2 id="tb-weather-heading" className="tb-sub">날씨와 7일 예보</h2>{weather &&
      <details className="tb-aqi"><summary aria-label={`미국 AQI 기준 ${aq == null ? "자료 없음" : getAqiMeta(aq).label}`}>
        {aq == null ? "대기질 미확인" : getAqiMeta(aq).label}</summary>
        <p>PM2.5 {measure(weather.aqi.pm2_5, " µg/m³")}, PM10 {measure(weather.aqi.pm10, " µg/m³")}</p>
      </details>}</div>
    {weather ? <>
      <div className="tb-weather-now">
        <WeatherIcon code={current?.weather_code} size={52} />
        <p className="tb-temp" aria-label={`현재 기온 ${measure(current?.temperature_2m, "°C")}`}>{measure(current?.temperature_2m, "°")} </p>
        <div><p className="tb-weather-condition">{getWeatherMeta(current?.weather_code).label}</p>
          <p className="tb-label">체감 {measure(current?.apparent_temperature, "°")}, 최저 {measure(first?.temp_min, "°")} / 최고 {measure(first?.temp_max, "°")}</p></div>
      </div>
      <dl className="tb-weather-readings">
        <div><dt>습도</dt><dd>{measure(current?.relative_humidity_2m, "%")}</dd></div>
        <div><dt>바람</dt><dd>{measure(current?.wind_speed_10m, " km/h")}</dd></div>
        {sunrise && <div><dt>일출</dt><dd>{sunrise}</dd></div>}
        {sunset && <div><dt>일몰</dt><dd>{sunset}</dd></div>}
      </dl>
      {current?.temperature_2m != null && <p className="tb-outfit">{getOutfitTip(current.temperature_2m, first?.temp_min, first?.temp_max, first?.precip_prob)}</p>}
      {weather.daily.length ? <ul className="tb-forecast" aria-label={`${destination.city_name_ko} 현지 날짜 기준 7일 예보`}>{weather.daily.slice(0, 7).map(day => {
        const {md, day: weekday} = formatShortWeekday(day.date);
        return <li key={day.date}>
          <time dateTime={day.date}><b>{day.date === today ? "오늘" : weekday}</b><span className="tb-forecast-date">{md}</span></time>
          <WeatherIcon code={day.weather_code} size={32} /><span className="tb-forecast-state">{getWeatherMeta(day.weather_code).label}</span>
          <span className="tb-forecast-temps" aria-label={`최저 ${measure(day.temp_min, "도")}, 최고 ${measure(day.temp_max, "도")}`}>
            {measure(day.temp_min, "°")} <strong>{measure(day.temp_max, "°")}</strong></span>
          <span className="tb-forecast-rain" aria-label={`강수확률 ${measure(day.precip_prob, "%")}`}>{measure(day.precip_prob, "%")}</span>
        </li>;
      })}</ul> : <p>예보를 확인할 수 없습니다.</p>}
    </> : <p>현재 날씨를 확인할 수 없습니다.</p>}
    <FreshnessFooter item={freshness} refreshing={refreshing} feedback={feedback} onRefresh={onRefresh} refreshLabel="실시간 날씨 확인" />
  </section>;
}

const money = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 4 });
function convert(value: string, rate: number) {
  if (!/^\d+(?:\.\d*)?$|^\.\d+$/.test(value)) return "";
  const result = Number(value) * rate;
  if (!Number.isFinite(result)) return "";
  const decimals = result >= 1 ? 2 : 4;
  return String(Number(result.toFixed(decimals)));
}
export function CurrencyExchange({
  fx,
  freshness,
  refreshing,
  feedback,
  onRefresh,
}: Pick<TripBriefingResponse, "fx"> & {
  freshness?: FreshnessItem;
  refreshing?: boolean;
  feedback?: RefreshFeedback | null;
  onRefresh?: () => void;
}) {
  const [amount, setAmount] = useState({ side: "dest", value: String(fx?.unit ?? 1) });
  return <section aria-labelledby="tb-fx-heading"><h2 id="tb-fx-heading" className="tb-sub">환율 계산기</h2>
    {fx ? <>
      <p className="tb-fx-rate"><strong>{money.format(fx.unit)} {fx.dest_currency}</strong> ≈ {money.format(fx.unit_in_origin)} {fx.origin_currency}</p>
      <div className="tb-converter">
        <label>현지 통화 ({fx.dest_currency})<input className="tb-input" type="text" inputMode="decimal" value={amount.side === "dest" ? amount.value : convert(amount.value, fx.one_origin_in_dest)} onChange={e => setAmount({side:"dest", value:e.target.value})} /></label>
        <span aria-hidden="true">⇄</span>
        <label>출발지 통화 ({fx.origin_currency})<input className="tb-input" type="text" inputMode="decimal" value={amount.side === "origin" ? amount.value : convert(amount.value, fx.one_dest_in_origin)} onChange={e => setAmount({side:"origin", value:e.target.value})} /></label>
      </div>
      <div className="tb-fx-actions">
        <div className="tb-fx-presets" role="group" aria-label="현지 지출 빠른 입력">{[10, 30, 50, 100].map(multiplier => {
          const value = fx.unit * multiplier;
          return <button type="button" key={value} className="tb-chip tb-fx-preset" aria-pressed={amount.side === "dest" && amount.value === String(value)}
            onClick={() => {
              trackEvent("fx_preset_click", { currency: fx.dest_currency, amount: value });
              setAmount({side: "dest", value: String(value)});
            }}>{fx.dest_symbol}{money.format(value)}</button>;
        })}</div>
        {fx.dest_currency !== fx.origin_currency && (
          <a
            href={`https://www.google.com/finance/quote/${encodeURIComponent(fx.dest_currency)}-${encodeURIComponent(fx.origin_currency)}?hl=ko`}
            className="tb-link tb-fx-track"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent("fx_track_click", { from: fx.dest_currency, to: fx.origin_currency })}
          >
            환율 추적하기 ↗
          </a>
        )}
      </div>
    </> : <p>환율을 확인할 수 없습니다.</p>}
    <FreshnessFooter item={freshness} refreshing={refreshing} feedback={feedback} onRefresh={onRefresh} refreshLabel="실시간 환율 확인" />
  </section>;
}

export function LocalEssentials({trip}: {trip: TripBriefingResponse}) {
  const d = trip.destination;
  const pin = {compatible:"핀 규격 일치", partial:"콘센트별 핀 확인", adapter_needed:"핀 어댑터 필요"}[trip.pin_fit];
  const voltage = {compatible:"정격 전압 일치", voltage_mismatch:"전압대 상이 (단일 전압 기기 주의)", check_label:"기기 입력 전압 확인 필요"}[trip.electrical_fit];

  return <section aria-labelledby="tb-living-heading"><h2 id="tb-living-heading" className="tb-sub">전압, 플러그와 생활</h2>
    <dl className="tb-data">
      <div><dt>전압</dt><dd>{d.voltage} ({voltage})</dd></div>
      <div><dt>플러그</dt><dd>{d.plug_types.join(" / ")} 타입 ({pin})</dd></div>
      {trip.origin.code === "KR" && trip.flight_from_origin && <div><dt>항공 이동</dt><dd>{trip.flight_from_origin} (한국 출발 기준)</dd></div>}
      <div><dt>현지 결제</dt><dd>{d.payment_tip}</dd></div>
      <div><dt>식수</dt><dd>{d.tap_water}</dd></div>
      <div><dt>언어와 팁</dt><dd>{d.language}, {d.tip_culture}</dd></div>
    </dl>
  </section>;
}

/** Korean name first, original-language name as a muted aid for local signage. */
function HolidayName({ day }: {day: PublicHoliday}) {
  const primary = day.name_ko || day.name || day.localName;
  const original = day.localName && day.localName !== primary ? day.localName : null;
  return <span className="tb-holiday-name">{primary}{original && <small className="tb-holiday-original">{original}</small>}</span>;
}

export function LocalHolidays({ trip }: {trip: TripBriefingResponse}) {
  const { destination, holidays_state: state, holidays } = trip;
  const today = localDate(destination.timezone);
  const upcoming = holidays.filter(day => day.date >= today).sort((a,b) => a.date.localeCompare(b.date));
  const message = {
    has_events: "수집된 목록에서 오늘 이후의 공휴일이 없습니다.",
    confirmed_empty: "조회 기간에 등록된 공휴일이 없습니다.",
    unsupported: "이 국가/지역의 공휴일 피드는 지원되지 않습니다.",
    unavailable: "공휴일 데이터를 확인할 수 없습니다.",
  }[state];
  return <section aria-labelledby="tb-holidays-heading" data-holidays-state={state}>
    <h2 id="tb-holidays-heading" className="tb-sub">다가오는 현지 공휴일</h2>
    {state === "has_events" && upcoming.length ? <ul className="tb-holiday-list">{upcoming.map((day, index) => <li key={`${day.date}-${index}`}>
      <time dateTime={day.date} className={day.end_date ? "tb-holiday-range" : undefined}>
        <span>{day.date}</span>
        {day.end_date && <span className="tb-holiday-end">~ {day.end_date}</span>}
      </time>
      <HolidayName day={day} />
    </li>)}</ul> : <p>{message}</p>}
    {state === "has_events" && trip.holidays_source && <p className="tb-holiday-source">
      <a className="tb-link" href={trip.holidays_source.url} target="_blank" rel="noopener noreferrer">{trip.holidays_source.label}</a> (검수 {trip.holidays_source.verified_at})
    </p>}
    <FreshnessFooter item={trip.freshness?.items.holidays} />
  </section>;
}
