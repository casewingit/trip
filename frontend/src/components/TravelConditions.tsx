import { useState } from "react";
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun } from "lucide-react";
import type { TripBriefingResponse } from "../types";
import { formatShortWeekday, formatSyncTimeKst, getAqiMeta, getOutfitTip, getWeatherMeta } from "../utils/time";

export const MOFA = "https://www.0404.go.kr/ntnSafetyInfo/list";
export function SafetyBrief({ trip }: {trip: TripBriefingResponse}) {
  const {advisory: a, destination: d} = trip;
  return <section className="tb-block" id="safety" tabIndex={-1} aria-labelledby="tb-safety-heading">
    <h3 id="tb-safety-heading" className="tb-sub">여행경보와 안전</h3>
    <p className="tb-safety" data-level={a?.mofa_level ?? "unknown"} data-state={a?.mofa_state ?? "unavailable"}>{a?.mofa_label ?? "공식 경보 확인 필요"}</p>
    {a?.mofa_summary && <p>{a.mofa_summary}</p>}
    {d.safety_review && <p className="tb-label">원문 검수 {d.safety_review.verified_at} · {d.safety_review.summary}</p>}
    <p><a className="tb-link" href={d.safety_review?.official_sources[0] ?? MOFA}>외교부 지역별 경보 지도 ↗</a></p>
    <details className="tb-details"><summary>지역별 근거와 긴급 연락처</summary>
      {a && [a.mofa_feed, a.mofa_special_feed].map((feed, i) => <div className="tb-feed" key={i}>
        <p><strong>{i === 0 ? "외교부 일반 경보" : "외교부 특별여행주의보"}</strong> · {({available:"수집 완료", stale:"오래된 자료", unavailable:"조회 불가", not_configured:"자동 수집 미설정"} as Record<string,string>)[feed.state] ?? "확인 필요"}</p>
        {feed.last_good_at && <p className="tb-label">마지막 정상 수집 {formatSyncTimeKst(feed.last_good_at)}{feed.state !== "available" ? " · 이전 자료" : ""}</p>}
        {feed.records.length > 0 && <ul className="tb-bullets">{feed.records.map((record, j) => <li key={j}>
          {[record.written_dt, record.alarm_lvl ? `${record.alarm_lvl}단계` : null, record.region_ty, record.remark, record.evacuate_region_ty, record.evacuate_rcmnd_remark, record.forbidden_region_ty, record.forbidden_rcmnd_remark].filter(Boolean).join(" · ") || "공식 지도에서 적용 지역 확인"}
        </li>)}</ul>}
      </div>)}
      <p><strong>미국 국무부</strong> · {a?.us_state === "not_applicable" ? "해외경보 대상 아님" : a?.us_level ? `Level ${a.us_level} · ${a.us_updated_at ?? "발표일 미확인"}` : "조회 불가"}{a?.us_link && a.us_level ? <> · <a className="tb-link" href={a.us_link}>미국 국무부 원문 ↗</a></> : null}</p>
      <p><strong>생활·여행 참고사항</strong> (공식 경보와 별도)</p>
      <ul className="tb-bullets">{d.safety_notes.map(note => <li key={note}>{note}</li>)}</ul>
      <dl className="tb-data">
        <div><dt>경찰</dt><dd>{d.emergency.police}</dd></div><div><dt>구급·소방</dt><dd>{d.emergency.ambulance}</dd></div>
        <div><dt>영사관·대사관</dt><dd>{d.emergency.embassy}</dd></div><div><dt>24시간 외교부 영사콜센터</dt><dd><a href="tel:+82232100404">+82-2-3210-0404</a></dd></div>
      </dl>
    </details>
  </section>;
}

const measure = (value: number | null | undefined, unit: string) => typeof value === "number" && Number.isFinite(value) ? `${Math.round(value)}${unit}` : "—";
const localDate = (zone: string) => new Intl.DateTimeFormat("sv-SE", {timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());
const sunTime = (value?: string | null) => value?.match(/T(\d{2}:\d{2})/)?.[1] ?? "—";
function WeatherIcon({ code }: {code?: number | null}) {
  if (code == null) return <span className="tb-wx-unknown" aria-hidden="true">—</span>;
  const Icon = code === 0 ? Sun : code <= 2 ? CloudSun : code === 3 ? Cloud : code <= 48 ? CloudFog :
    code >= 95 ? CloudLightning : (code >= 71 && code <= 77) || (code >= 85 && code <= 86) ? CloudSnow : CloudRain;
  return <Icon size={19} strokeWidth={1.65} aria-hidden="true" className={code <= 2 ? "tb-wx-sun" : "tb-wx-cloud"} />;
}
export function LocalWeather({ weather, destination }: Pick<TripBriefingResponse, "weather" | "destination">) {
  const current = weather?.current;
  const first = weather?.daily[0];
  const aq = weather?.aqi.us_aqi;
  const today = localDate(destination.timezone);
  return <section aria-labelledby="tb-weather-heading">
    <div className="tb-inline-between tb-weather-heading"><h2 id="tb-weather-heading" className="tb-sub">날씨와 7일 예보</h2>{weather &&
      <details className="tb-aqi"><summary aria-label={`미국 AQI 기준 · ${aq == null ? "자료 없음" : getAqiMeta(aq).label}`}>
        {aq == null ? "대기질 미확인" : getAqiMeta(aq).label}</summary>
        <p>미국 AQI 기준 · PM2.5 {measure(weather.aqi.pm2_5, " µg/m³")} · PM10 {measure(weather.aqi.pm10, " µg/m³")}</p>
      </details>}</div>
    {weather ? <>
      <div className="tb-weather-now">
        <p className="tb-temp" aria-label={`현재 기온 ${measure(current?.temperature_2m, "°C")}`}>{measure(current?.temperature_2m, "°")} </p>
        <div><p className="tb-weather-condition"><WeatherIcon code={current?.weather_code} /> {getWeatherMeta(current?.weather_code).label}</p>
          <p className="tb-label">체감 {measure(current?.apparent_temperature, "°")} · 최저 {measure(first?.temp_min, "°")} / 최고 {measure(first?.temp_max, "°")}</p></div>
      </div>
      <dl className="tb-weather-readings">
        <div><dt>습도</dt><dd>{measure(current?.relative_humidity_2m, "%")}</dd></div>
        <div><dt>바람</dt><dd>{measure(current?.wind_speed_10m, " km/h")}</dd></div>
        <div><dt>일출</dt><dd>{sunTime(first?.sunrise)}</dd></div>
        <div><dt>일몰</dt><dd>{sunTime(first?.sunset)}</dd></div>
      </dl>
      {current?.temperature_2m != null && <p className="tb-outfit">{getOutfitTip(current.temperature_2m, first?.temp_min, first?.temp_max, first?.precip_prob)}</p>}
      {weather.daily.length ? <ul className="tb-forecast" aria-label={`${destination.city_name_ko} 현지 날짜 기준 7일 예보`}>{weather.daily.slice(0, 7).map(day => {
        const {md, day: weekday} = formatShortWeekday(day.date);
        return <li key={day.date}>
          <time dateTime={day.date}><b>{day.date === today ? "오늘" : weekday}</b><span className="tb-forecast-date">{md}</span></time>
          <WeatherIcon code={day.weather_code} /><span className="tb-forecast-state">{getWeatherMeta(day.weather_code).label}</span>
          <span className="tb-forecast-temps" aria-label={`최저 ${measure(day.temp_min, "도")}, 최고 ${measure(day.temp_max, "도")}`}>
            {measure(day.temp_min, "°")} <strong>{measure(day.temp_max, "°")}</strong></span>
          <span className="tb-forecast-rain" aria-label={`강수확률 ${measure(day.precip_prob, "%")}`}>{measure(day.precip_prob, "%")}</span>
        </li>;
      })}</ul> : <p>예보를 확인할 수 없습니다.</p>}
      <p className="tb-label tb-module-source"><a href="https://open-meteo.com/" className="tb-link">Open-Meteo ↗</a> · 수집 {formatSyncTimeKst(weather.fetched_at)}</p>
    </> : <p>현재 날씨를 확인할 수 없습니다.</p>}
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
export function CurrencyExchange({fx}: Pick<TripBriefingResponse, "fx">) {
  const [amount, setAmount] = useState({ side: "dest", value: String(fx?.unit ?? 1) });
  return <section aria-labelledby="tb-fx-heading"><h2 id="tb-fx-heading" className="tb-sub">환율 계산기</h2>
    {fx ? <>
      <p className="tb-fx-rate"><strong>{money.format(fx.unit)} {fx.dest_currency}</strong> ≈ {money.format(fx.unit_in_origin)} {fx.origin_currency}</p>
      <div className="tb-converter">
        <label>현지 통화 · {fx.dest_currency}<input className="tb-input" type="text" inputMode="decimal" value={amount.side === "dest" ? amount.value : convert(amount.value, fx.one_origin_in_dest)} onChange={e => setAmount({side:"dest", value:e.target.value})} /></label>
        <span aria-hidden="true">⇄</span>
        <label>출발지 통화 · {fx.origin_currency}<input className="tb-input" type="text" inputMode="decimal" value={amount.side === "origin" ? amount.value : convert(amount.value, fx.one_dest_in_origin)} onChange={e => setAmount({side:"origin", value:e.target.value})} /></label>
      </div>
      <div className="tb-fx-presets" role="group" aria-label="현지 지출 빠른 입력">{[10, 30, 50, 100].map(multiplier => {
        const value = fx.unit * multiplier;
        return <button type="button" key={value} className="tb-chip" aria-pressed={amount.side === "dest" && amount.value === String(value)}
          onClick={() => setAmount({side: "dest", value: String(value)})}>{fx.dest_symbol}{money.format(value)}</button>;
      })}</div>
      <p className="tb-label tb-module-source">고시 {fx.provider_updated_at ? formatSyncTimeKst(fx.provider_updated_at) : "시각 미제공"} · 수집 {formatSyncTimeKst(fx.fetched_at)}. 결제·환전 수수료 제외.</p>
    </> : <p>환율을 확인할 수 없습니다.</p>}
  </section>;
}

export function LocalEssentials({trip}: {trip: TripBriefingResponse}) {
  const d = trip.destination;
  const pin = {compatible:"핀 규격 일치", partial:"콘센트별 핀 확인", adapter_needed:"핀 어댑터 필요"}[trip.pin_fit];
  const voltage = {compatible:"정격 전압이 같습니다.", voltage_mismatch:"출발지와 전압대가 다릅니다. 단일 전압 기기를 바로 연결하지 마세요.", check_label:"기기의 입력 전압 범위를 확인하세요."}[trip.electrical_fit];

  return <section aria-labelledby="tb-living-heading"><h2 id="tb-living-heading" className="tb-sub">전압·플러그와 생활</h2>
    <dl className="tb-data">
      <div><dt>전압</dt><dd>{d.voltage} · {voltage}</dd></div>
      <div><dt>플러그</dt><dd>{d.plug_types.join(" / ")} 타입 · {pin}. 핀 어댑터는 변압기가 아닙니다.</dd></div>
      <div><dt>항공 이동</dt><dd>{trip.origin.code === "KR" && trip.flight_from_origin ? `한국 출발 소요 참고: ${trip.flight_from_origin}` : "선택 출발지의 직항 정보 미제공"}</dd></div>
      <div><dt>현지 결제</dt><dd>{d.payment_tip}</dd></div><div><dt>식수</dt><dd>{d.tap_water}</dd></div>
      <div><dt>언어와 팁</dt><dd>{d.language} · {d.tip_culture}</dd></div>

    </dl>
  </section>;
}

export function LocalHolidays({ trip }: {trip: TripBriefingResponse}) {
  const { destination, holidays_state: state, holidays } = trip;
  const today = localDate(destination.timezone);
  const upcoming = holidays.filter(day => day.date >= today).sort((a,b) => a.date.localeCompare(b.date));
  const message = {
    has_events: "수집된 목록에서 오늘 이후의 공휴일이 없습니다.",
    confirmed_empty: "조회 기간에 등록된 공휴일이 없습니다.",
    unsupported: "이 국가·지역의 공휴일 피드는 지원되지 않습니다.",
    unavailable: "공휴일 데이터를 확인할 수 없습니다.",
  }[state];
  return <section aria-labelledby="tb-holidays-heading" data-holidays-state={state}>
    <h2 id="tb-holidays-heading" className="tb-sub">다가오는 현지 공휴일</h2>
    {state === "has_events" && upcoming.length ? <ul className="tb-holiday-list">{upcoming.map((day, index) => <li key={`${day.date}-${index}`}>
      <time dateTime={day.date}>{day.date.slice(5)}</time><span>{day.localName || day.name}</span>
    </li>)}</ul> : <p>{message}</p>}
  </section>;
}
