import { useEffect, useState, type ReactNode } from "react";
import type { TripBriefingResponse } from "../types";
import { getOffsetMinutes, formatSyncTimeKst } from "../utils/time";
import { BRAND_TAGLINE } from "../config/brand";
import type { FollowLink } from "../utils/routes";

export function BriefSection({ id, chapter, title, children }: {id: string; chapter: string; title: string; children: ReactNode}) {
  return <section className="tb-rail" id={id} aria-labelledby={`${id}-title`}>
    <div><p className="tb-kicker">{chapter}</p><h2 className="tb-section-title" id={`${id}-title`}>{title}</h2></div>
    <div className="tb-prose">{children}</div>
  </section>;
}

function zoneClock(timeZone: string, now: Date) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const day = new Intl.DateTimeFormat("ko-KR", { timeZone, month: "long", day: "numeric", weekday: "short" }).format(now);
    return { parts, day, offset: getOffsetMinutes(timeZone, now) };
  } catch { return null; }
}

function LocalTimes({ origin, destination }: Pick<TripBriefingResponse, "origin" | "destination">) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const ticker = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(ticker); }, []);
  const cities = [{name: origin.city_ko, zone: origin.timezone}, {name: destination.city_name_ko, zone: destination.timezone}];
  const clocks = cities.map(city => zoneClock(city.zone, now));
  const diff = clocks[0] && clocks[1] ? clocks[1].offset - clocks[0].offset : null;
  const abs = Math.abs(diff ?? 0);
  const delta = diff === null ? "시차 확인 불가" : diff === 0 ? "시차 없음" :
    `현지가 ${Math.floor(abs / 60) ? `${Math.floor(abs / 60)}시간` : ""}${abs % 60 ? ` ${abs % 60}분` : ""} ${diff > 0 ? "빠름" : "느림"}`;
  return <section className="tb-times" aria-label="같은 순간의 현지 시각">
    <p className="tb-label">02 / 같은 순간, 다른 시계</p>
    <dl>{cities.map((city, i) => <div className="tb-time-row" key={i}>
      <dt>{city.name} <small>{clocks[i]?.day ?? "날짜 확인 불가"}</small></dt>
      <dd><time dateTime={now.toISOString()}>{clocks[i]?.parts.map(({ type, value }, n) => type === "literal" && value === ":" ? <span className="tb-colon" key={n}>:</span> : value) ?? "—"}</time></dd>
    </div>)}</dl>
    <details><summary>{delta} · 시간대 기준</summary><p>{cities[0].zone} → {cities[1].zone}. 두 지역을 같은 순간에 대조하며 일광절약시간이 반영됩니다.</p></details>
  </section>;
}

export function BriefingCover({ trip, explicitCity, onNavigate }: {trip: TripBriefingResponse; explicitCity: boolean; onNavigate: FollowLink}) {
  const { destination: d, advisory } = trip;
  const urgent = (advisory?.mofa_level ?? 0) >= 3;
  const regional = advisory?.mofa_state === "regional";
  return <>
    <div className="tb-cover">
      <div className="tb-cover-meta">
        <nav className="tb-kicker" aria-label="현재 위치">
          {explicitCity ? <a href="/" onClick={onNavigate}>{BRAND_TAGLINE}</a> : BRAND_TAGLINE} / {d.country_name_ko} 편
        </nav>
        <p className="tb-label">{trip.origin.city_ko} 출발 기준{trip.last_sync_at ? ` · 자동 수집 ${formatSyncTimeKst(trip.last_sync_at)}` : " · 자동 수집 기록 없음"}</p>
      </div>
      <h1 className="tb-title" tabIndex={-1}>{d.city_name_ko} 여행 준비</h1>
      <p className="tb-intro">여권과 여정에 맞는 입국 조건부터 확인하세요. {d.city_name_ko}의 시간, 날씨, 현지에서 쓸 돈과 준비물을 한곳에서 대조할 수 있습니다.</p>
    </div>
    <div className="tb-mast">
      <section className="tb-soft tb-lead">
        <p className="tb-label">01 / 오늘의 브리핑</p>
        <h2 className="tb-section-title">{urgent ? "여행경보부터 확인하세요" : regional ? "이동 지역의 경보부터 확인하세요" : "여권부터 대조하세요"}</h2>
        <p>{urgent || regional ? `${advisory?.mofa_label}. ${d.city_name_ko}뿐 아니라 경유지와 이동 구간도 공식 지도에서 확인하세요.` : "출발지와 여권 발급국은 다를 수 있습니다. 같은 도시로 가더라도 내 여정에 적용되는 조건인지 확인하세요."}</p>
        <a className="tb-link" href={urgent || regional ? "#safety" : "#entry"}>{urgent || regional ? "안전 경보와 원문 보기" : "내 조건과 요건 보기"} ↓</a>
      </section>
      <LocalTimes origin={trip.origin} destination={d} />
    </div>
  </>;
}
