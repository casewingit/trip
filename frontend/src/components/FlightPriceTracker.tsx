import type { TripBriefingResponse } from "../types";
import { trackEvent } from "../utils/analytics";

/** Route summary and an outbound link to Google Flights' price graph and alerts. No fares are shown here. */
export function FlightPriceTracker({ trip }: { trip: TripBriefingResponse }) {
  const search = trip.flight_search;
  return <section aria-labelledby="tb-flights-heading">
    <h2 id="tb-flights-heading" className="tb-sub">항공권 가격 추적</h2>
    {search ? <>
      <p className="tb-flight-route">
        <span><strong>{search.origin.code}</strong><small>{search.origin.label}</small></span>
        <span aria-hidden="true">→</span>
        <span><strong>{search.destination.code}</strong><small>{search.destination.label}</small></span>
      </p>
      <dl className="tb-data">
        {trip.origin.code === "KR" && trip.flight_from_origin && <div><dt>비행 시간</dt><dd>{trip.flight_from_origin} (한국 출발 기준, 참고)</dd></div>}
        <div><dt>시세 확인</dt><dd>날짜별 최저가 그래프와 가격 변동 알림은 Google 항공편에서 확인할 수 있습니다.</dd></div>
      </dl>
      {search.destination.note && <p className="tb-flight-note">{search.destination.note}</p>}
      <a
        href={search.google_flights_url}
        className="tb-link tb-flight-track"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("flight_track_click", { from: search.origin.code, to: search.destination.code })}
      >
        Google 항공편에서 가격 추적하기 ↗
      </a>
      <p className="tb-flight-note">트립위키는 항공권 가격을 직접 수집하거나 판매하지 않습니다. 실제 운임은 날짜, 항공사, 수하물 조건에 따라 달라집니다.</p>
    </> : <p>출발지와 여행지가 같은 도시라 항공권 조회가 필요하지 않습니다.</p>}
  </section>;
}
