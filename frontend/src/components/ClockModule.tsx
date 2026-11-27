import { useEffect, useState } from "react";
import type { TripBriefingResponse } from "../types";
import { formatTimeInZone, getOffsetMinutes } from "../utils/time";
import { TimeOfDayIcon } from "./WeatherIcon";
import { trackEvent } from "../utils/analytics";

const pad = (number: number) => String(number).padStart(2, "0");
const wrapClock = (minutes: number) => ((minutes % 1440) + 1440) % 1440;

export function ClockModule({ origin, destination }: Pick<TripBriefingResponse, "origin" | "destination">) {
  const [now, setNow] = useState(() => new Date());
  const [compare, setCompare] = useState(false);
  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const cities = [{name: origin.city_ko, zone: origin.timezone}, {name: destination.city_name_ko, zone: destination.timezone}];
  const clocks = cities.map(city => {
    try { return {...formatTimeInZone(city.zone, now), offset: getOffsetMinutes(city.zone, now)}; }
    catch { return null; }
  });
  const diff = clocks[0] && clocks[1] ? clocks[1].offset - clocks[0].offset : null;
  const abs = Math.abs(diff ?? 0);
  const offsets = [Math.floor(abs / 60) ? `${Math.floor(abs / 60)}시간` : "", abs % 60 ? `${abs % 60}분` : ""].filter(Boolean).join(" ");
  const delta = diff === null ? "시차 확인 불가" : diff === 0 ? "시차 없음" : `현지가 ${offsets} ${diff > 0 ? "빠름" : "느림"}`;
  const selected = clocks[0]?.hour24 ?? 0;
  const [hour, setHour] = useState<number | null>(null);
  const referenceHour = hour ?? selected;
  const localMinutes = wrapClock(referenceHour * 60 + (diff ?? 0));
  const localDay = Math.floor((referenceHour * 60 + (diff ?? 0)) / 1440);
  return <section className="tb-times" aria-labelledby="tb-clock-title">
    <div className="tb-inline-between tb-clock-heading"><h2 id="tb-clock-title" className="tb-sub">두 도시 시계</h2><span className="tb-label">{delta}</span></div>
    <dl>{cities.map((city, i) => <div className="tb-time-row" key={city.zone + i}>
      <dt>{city.name} <small>{clocks[i]?.dateStr ?? "날짜 확인 불가"}</small></dt>
      <dd>{clocks[i] ? <><time dateTime={now.toISOString()}>{clocks[i].time.slice(0, 2)}<span className="tb-colon">:</span>{clocks[i].time.slice(3)}</time><TimeOfDayIcon hour={clocks[i].hour24} size={22} /></> : "—"}</dd>
    </div>)}</dl>
    {diff !== null && <details className="tb-clock-details" onToggle={event => {
      const open = event.currentTarget.open;
      setCompare(open);
      trackEvent("clock_compare_toggle", { city: destination.id, open });
    }}><summary>24시간 비교</summary>
      {compare && <div className="tb-hour-compare">
        <p className="tb-hour-readout"><strong>{origin.city_ko} {pad(referenceHour)}:00</strong> → {destination.city_name_ko} {localDay < 0 ? "전날 " : localDay > 0 ? "다음 날 " : ""}{pad(Math.floor(localMinutes / 60))}:{pad(localMinutes % 60)}</p>
        <input type="range" min="0" max="23" step="1" value={referenceHour} aria-label={`${origin.city_ko} 기준 시간`} aria-valuetext={`${referenceHour}시`} onChange={e => setHour(Number(e.target.value))} />
        <div className="tb-hour-scale" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
      </div>}
    </details>}
  </section>;
}
