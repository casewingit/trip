import type { FlightPriceInfo, TripBriefingResponse } from "../types";
import { trackEvent } from "../utils/analytics";

function roundDisplayFare(amount: number, currency: string): number {
  const val = Math.round(amount);
  if (currency === "KRW" && val >= 10000) return Math.round(val / 1000) * 1000;
  if (currency === "JPY" && val >= 1000) return Math.round(val / 100) * 100;
  return val;
}

function formatFare(amount: number, currency: string): string {
  const formatted = roundDisplayFare(amount, currency).toLocaleString("ko-KR");
  if (currency === "KRW") return `약 ${formatted}원`;
  if (currency === "USD") return `약 $${formatted}`;
  if (currency === "JPY") return `약 ¥${formatted}`;
  if (currency === "EUR") return `약 €${formatted}`;
  if (currency === "GBP") return `약 £${formatted}`;
  return `약 ${formatted} ${currency}`;
}

function safeHttps(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function PriceGauge({ price }: { price: FlightPriceInfo }) {
  const today = price.today_price ?? 0;
  const typical = price.typical_price ?? today;
  const status = price.status ?? "typical";
  const pos = Math.max(6, Math.min(94, price.gauge_position ?? 50));
  const baselineLabel = price.baseline_label || "평균 시세";
  const ariaLabel = `항공권 예상 시세 ${formatFare(today, price.currency)}은 ${baselineLabel} ${formatFare(typical, price.currency)} 대비 ${price.status_label || "평균 수준"}입니다.`;

  return (
    <div className="tb-flight-gauge" role="img" aria-label={ariaLabel} data-status={status}>
      <div className="tb-flight-gauge-stage">
        <div className="tb-flight-pin" style={{ left: `${pos}%` }}>
          <span className="tb-flight-pin-tag">{price.is_stale ? "최근" : "오늘"}</span>
          <span className="tb-flight-pin-dot" aria-hidden="true" />
        </div>
        <div className="tb-flight-track-bar" aria-hidden="true">
          <span className="tb-flight-zone tb-flight-zone-low" data-active={status === "low" || undefined} />
          <span className="tb-flight-zone tb-flight-zone-typical" data-active={status === "typical" || undefined} />
          <span className="tb-flight-zone tb-flight-zone-high" data-active={status === "high" || undefined} />
        </div>
      </div>
      <div className="tb-flight-scale">
        <span>저렴</span>
        <span className="tb-flight-scale-avg">{baselineLabel} {formatFare(typical, price.currency)}</span>
        <span>비쌈</span>
      </div>
    </div>
  );
}

/** L2 unified soft-card layout: header inside soft card, white inset price/gauge panel, clean action footer. */
export function FlightPriceTracker({ trip }: { trip: TripBriefingResponse }) {
  const search = trip.flight_search;
  const price = search?.price;
  const hasPrice = Boolean(price && price.state === "available" && typeof price.today_price === "number");
  const isUnavailable = price?.state === "unavailable";
  const affiliateUrl = hasPrice ? safeHttps(price?.affiliate_url) : null;
  const flightHours = trip.origin.code === "KR" ? trip.flight_from_origin : null;
  const freshness = trip.freshness?.items.flight_price;
  const eyebrowBase = price?.window_label
    ? `${price.window_label} 시세`
    : price?.is_stale
      ? "최근 왕복 시세 (캐시)"
      : "오늘 왕복 시세";

  return (
    <section aria-labelledby="tb-flights-heading">
      <div className="tb-inline-between tb-flight-head">
        <h2 id="tb-flights-heading" className="tb-sub">항공권 가격</h2>
        {search && (
          <span className="tb-flight-route-chip">
            <strong>{search.origin.code}</strong>
            <span aria-hidden="true">→</span>
            <strong>{search.destination.code}</strong>
            {flightHours && <small>{flightHours}</small>}
          </span>
        )}
      </div>

      {!search ? (
        <p className="tb-flight-empty">출발지와 여행지가 같은 도시라 항공권 조회가 필요하지 않습니다.</p>
      ) : hasPrice && price ? (
        <>
          <div className="tb-flight-panel">
            <div className="tb-flight-hero">
              <div className="tb-flight-amount">
                <div className="tb-flight-eyebrow">
                  <span>{eyebrowBase}</span>
                  {price.is_direct !== null && price.is_direct !== undefined && (
                    <span className="tb-flight-direct-tag">{price.is_direct ? "직항" : "경유 포함"}</span>
                  )}
                </div>
                <p className="tb-flight-price-value">{formatFare(price.today_price!, price.currency)}</p>
              </div>
              <span className="tb-flight-status" data-status={price.status || "typical"}>
                {price.status_label || "평균 수준"}
              </span>
            </div>

            <PriceGauge price={price} />
          </div>

          <div className="tb-flight-bottom">
            <div className="tb-flight-foot-meta">
              <p className="tb-flight-meta-route">{search.origin.label} → {search.destination.label}</p>
              {freshness && (
                <p className={freshness.is_stale ? "tb-freshness-label tb-freshness-stale" : "tb-freshness-label"}>
                  {freshness.label}
                </p>
              )}
            </div>
            <div className="tb-flight-actions">
              <a
                href={search.google_flights_url}
                className={affiliateUrl ? "tb-flight-btn tb-flight-btn-outline" : "tb-flight-btn tb-flight-btn-primary"}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("flight_track_click", { from: search.origin.code, to: search.destination.code })}
              >
                Google 항공편 날짜별 추적 ↗
              </a>
              {affiliateUrl && (
                <a
                  href={affiliateUrl}
                  className="tb-flight-btn tb-flight-btn-primary"
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  onClick={() => trackEvent("affiliate_outbound_click", {
                    city: trip.destination.id,
                    offer_id: "flight-aviasales",
                  })}
                >
                  최저가 항공권 보기 ↗
                </a>
              )}
            </div>
          </div>
          {affiliateUrl && (
            <p className="tb-flight-disclosure" data-disclosure>
              최저가 항공권 보기 링크는 제휴 링크로, 예약 시 일정 수수료를 제공받을 수 있습니다.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="tb-flight-panel tb-flight-panel-pending">
            <div className="tb-flight-pending-top">
              <p className="tb-flight-route">
                <span><strong>{search.origin.code}</strong><small>{search.origin.label}</small></span>
                <span aria-hidden="true">→</span>
                <span><strong>{search.destination.code}</strong><small>{search.destination.label}</small></span>
              </p>
              <span className="tb-flight-status" data-status="pending">
                {isUnavailable ? "오늘 수집된 왕복 시세 없음" : "오늘 기준 시세 연동 준비 중"}
              </span>
            </div>
            <p className="tb-flight-meta-sub">
              {isUnavailable
                ? "현재 이 노선의 캐시된 왕복 시세가 없어 Google 항공편으로 안내합니다. 날짜별 최저가와 가격 변동 알림을 바로 확인할 수 있습니다."
                : "날짜별 최저가 그래프와 가격 변동 알림은 Google 항공편에서 바로 확인할 수 있습니다."}
            </p>
          </div>
          <div className="tb-flight-bottom">
            <p className="tb-flight-meta-route">{search.origin.label} → {search.destination.label}</p>
            <div className="tb-flight-actions">
              <a
                href={search.google_flights_url}
                className="tb-flight-btn tb-flight-btn-primary"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("flight_track_click", { from: search.origin.code, to: search.destination.code })}
              >
                Google 항공편에서 가격 확인 ↗
              </a>
            </div>
          </div>
        </>
      )}

      {search?.destination.note && <p className="tb-flight-note">{search.destination.note}</p>}
    </section>
  );
}
