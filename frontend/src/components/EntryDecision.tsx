import type { BootstrapResponse, TripBriefingResponse } from "../types";

interface Props {
  trip: TripBriefingResponse;
  origins: BootstrapResponse["origins"];
  destinations: BootstrapResponse["destinations"];
  passport: string;
  onPassport: (value: string) => void;
  onOrigin: (value: string) => void;
  onDestination: (id: string) => void;
}

const OFFICIAL_TRAVEL = "https://www.0404.go.kr/ntnSafetyInfo/list";

export function EntryDecision({trip, origins, destinations, passport, onPassport, onOrigin, onDestination}: Props) {
  const d = trip.destination;
  const checked = d.entry_requirements.verified_at;
  const sources = d.entry_requirements.official_sources;
  // The current API has editorial reference text, not verified itinerary verdicts
  // or reviewed action URLs. Do not infer a verdict or reuse an application URL.
  return <section aria-labelledby="tb-entry-heading">
    <h3 className="tb-sub" id="tb-entry-heading">입국 조건</h3>
    <p>출발지와 도착지, 여권 발급국을 각각 선택하세요. 여권 번호는 필요하지 않습니다.</p>
    <div className="tb-conditions">
      <label>출발지<select className="tb-field" value={trip.origin.code} onChange={e => onOrigin(e.target.value)}>{origins.map(o => <option key={o.code} value={o.code}>{o.name_ko}</option>)}</select></label>
      <label>도착지<select className="tb-field" value={d.id} onChange={e => onDestination(e.target.value)}>{destinations.map(city => <option key={city.id} value={city.id}>{city.city_name_ko}</option>)}</select></label>
      <label>여권 발급국<select className="tb-field" value={passport} onChange={e => onPassport(e.target.value)}>
        <option value="">선택 안 함</option><option value="KR">대한민국</option><option value="US">미국</option><option value="JP">일본</option><option value="GB">영국</option><option value="TW">대만</option><option value="OTHER">그 밖의 국가·지역</option>
      </select></label>
    </div>
    <div className="tb-soft tb-decision">
      <p className="tb-state" data-state="unknown">미확인 · 판단 보류</p>
      <p className="tb-judgment">이 여정의 입국 요건은 판정할 수 없습니다.</p>
      <details className="tb-details">
        <summary>근거와 공식 자료</summary>
        <p>이 화면에는 선택한 출발지·도착지·여권 조합을 판정할 자료가 없습니다. 방문 목적, 체류 기간, 경유 조건은 도착지 정부에 확인하세요.</p>
        {(passport === "KR" || passport === "") && <>
          <p className="tb-label">{checked ? <>한국 일반여권 단기 관광 참고 · 원문 검수 <time dateTime={checked}>{checked}</time></> : "기존 여행 참고 · 검수일 미기록"} · 선택한 여정의 판정이 아닙니다.</p>
          <p>{d.visa_summary}</p>
          {sources.length > 0 && <ul className="tb-links">{sources.map(source => <li key={source}><a href={source} className="tb-link" target="_blank" rel="noopener noreferrer">공식 근거 · {new URL(source).hostname} ↗</a></li>)}</ul>}
          {!sources.length && <p><a href={d.entry_link_url} className="tb-link" target="_blank" rel="noopener noreferrer">여행지 참고 자료 ↗</a></p>}
        </>}
        <p><a href={OFFICIAL_TRAVEL} className="tb-link" target="_blank" rel="noopener noreferrer">외교부 해외안전여행 국가별 공식 자료 ↗</a></p>
      </details>
    </div>
  </section>;
}
