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
  const sources = d.entry_requirements.official_sources;
  const primaryUrl = sources[0] ?? d.entry_link_url;
  const isKoreanScope = passport === "KR" || passport === "";

  return <section aria-labelledby="tb-entry-heading">
    <h3 className="sr-only" id="tb-entry-heading">입국 조건</h3>
    <div className="tb-conditions">
      <label>출발지<select className="tb-field" value={trip.origin.code} onChange={e => onOrigin(e.target.value)}>{origins.map(o => <option key={o.code} value={o.code}>{o.name_ko}</option>)}</select></label>
      <label>도착지<select className="tb-field" value={d.id} onChange={e => onDestination(e.target.value)}>{destinations.map(city => <option key={city.id} value={city.id}>{city.city_name_ko}</option>)}</select></label>
      <label>여권 발급국<select className="tb-field" value={passport} onChange={e => onPassport(e.target.value)}>
        <option value="">대한민국 (기본 참고)</option><option value="KR">대한민국</option><option value="US">미국</option><option value="JP">일본</option><option value="GB">영국</option><option value="TW">대만</option><option value="OTHER">그 밖의 국가/지역</option>
      </select></label>
    </div>
    <div className="tb-soft tb-decision">
      {isKoreanScope ? <>
        <p className="tb-state" data-state="eta">한국 일반여권 단기 관광 기준</p>
        <p className="tb-entry-summary">{d.visa_summary}</p>
        <p className="tb-entry-links">
          <a href={primaryUrl} className="tb-link" target="_blank" rel="noopener noreferrer">{d.entry_link_label || "공식 입국 안내"} ↗</a>
        </p>
      </> : <>
        <p className="tb-state" data-state="unknown">직접 확인 필요</p>
        <p className="tb-entry-summary">선택한 여권 발급국의 입국 요건은 도착지 정부 또는 대사관 공식 안내를 확인하세요.</p>
        <p className="tb-entry-links">
          <a href={OFFICIAL_TRAVEL} className="tb-link" target="_blank" rel="noopener noreferrer">외교부 해외안전여행 ↗</a>
        </p>
      </>}
    </div>
  </section>;
}
