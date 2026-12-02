import type { CountryPick, CoupangBannerConfig, TravelBrand, TravelPartner } from "../types";
import { CountryFlag } from "./CountryFlag";
import { trackEvent } from "../utils/analytics";

const cleanCopy = (text: string) => text.replace(/\s*·\s*/g, ", ");

function safeHttps(url?: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

export function TravelPartnersStrip({
  partners,
  disclosure,
  cityId,
}: {
  partners: TravelPartner[];
  disclosure?: string;
  cityId: string;
}) {
  const valid = partners.filter((p) => safeHttps(p.url));
  if (!valid.length) return null;

  return (
    <aside className="tb-partners-strip" aria-label="출국 전 추천 준비물 제휴">
      <div className="tb-partners-head">
        <span className="tb-partners-title">출국 전 자주 찾는 준비물</span>
        <span className="tb-label tb-partners-disclosure" data-disclosure>
          {cleanCopy(
            disclosure ||
              "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다."
          )}
        </span>
      </div>
      <div className="tb-partners-grid">
        {valid.map((p) => (
          <a
            key={p.id}
            href={p.url}
            target="_blank"
            rel="sponsored noopener noreferrer"
            className="tb-partner-card"
            onClick={() =>
              trackEvent("affiliate_outbound_click", {
                city: cityId,
                offer_id: `strip-${p.id}`,
              })
            }
          >
            <div>
              <span className="tb-partner-badge">{cleanCopy(p.badge)}</span>
              <h3>{cleanCopy(p.title)}</h3>
              <p>{cleanCopy(p.description)}</p>
            </div>
            <span className="tb-partner-cta">{cleanCopy(p.cta || "쿠팡에서 보기")} ↗</span>
          </a>
        ))}
      </div>
    </aside>
  );
}

export function CoupangBottomBanner({
  banner,
  disclosure,
  title = "추천 여행 아이템",
  className = "",
}: {
  banner?: CoupangBannerConfig;
  disclosure?: string;
  title?: string;
  className?: string;
}) {
  if (!banner?.enabled || !safeHttps(banner.src)) return null;
  const height = banner.height || 140;

  return (
    <aside className={`tb-coupang-banner ${className}`.trim()} aria-label="쿠팡 파트너스 추천 배너">
      <div className="tb-partners-head">
        <span className="tb-partners-title">{title}</span>
        <span className="tb-label tb-partners-disclosure" data-disclosure>
          {cleanCopy(
            disclosure ||
              "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다."
          )}
        </span>
      </div>
      <div className="tb-coupang-frame" style={{ height }}>
        <iframe
          src={banner.src}
          title="쿠팡 파트너스 추천 상품 배너"
          width="100%"
          height={height}
          loading="lazy"
          frameBorder={0}
          scrolling="no"
          referrerPolicy="unsafe-url"
        />
      </div>
    </aside>
  );
}

/** "Things travellers to this country always pack": destination hook first, product second. */
export function CountryPicksStrip({
  picks,
  countryCode,
  countryName,
  cityId,
  disclosure,
}: {
  picks: CountryPick[];
  countryCode: string;
  countryName: string;
  cityId: string;
  disclosure?: string;
}) {
  const valid = picks.filter((p) => safeHttps(p.url));
  if (!valid.length) return null;
  return (
    <aside className="tb-country-picks" aria-label={`${countryName} 여행 필수 준비물 제휴`}>
      <div className="tb-partners-head">
        <span className="tb-partners-title tb-country-picks-title">
          <CountryFlag code={countryCode} size="sm" />
          {countryName} 여행자가 꼭 챙기는 것
        </span>
        <span className="tb-label tb-partners-disclosure" data-disclosure>
          {cleanCopy(disclosure || "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.")}
        </span>
      </div>
      <ol className="tb-country-picks-grid">
        {valid.map((p, index) => (
          <li key={p.id}>
            <a
              href={p.url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="tb-country-pick"
              onClick={() => trackEvent("affiliate_outbound_click", { city: cityId, offer_id: `country-${p.id}`, rank: index + 1 })}
            >
              <span className="tb-country-pick-rank" aria-hidden="true">{index + 1}</span>
              <strong className="tb-country-pick-hook">{cleanCopy(p.hook)}</strong>
              <span className="tb-country-pick-why">{cleanCopy(p.why)}</span>
              <span className="tb-country-pick-item">{cleanCopy(p.name)}{p.price_hint ? <small> {p.price_hint}</small> : null}</span>
              <span className="tb-partner-cta">쿠팡에서 보기 ↗</span>
            </a>
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** Travelpayouts brand booking cards for the destination ("다음은 예약"), each a sponsored link. */
export function TravelBrandsStrip({
  brands,
  cityName,
  cityId,
  disclosure,
}: {
  brands: TravelBrand[];
  cityName: string;
  cityId: string;
  disclosure?: string;
}) {
  const valid = brands.filter((b) => safeHttps(b.url));
  if (!valid.length) return null;
  return (
    <aside className="tb-partners-strip tb-brands-strip" aria-label={`${cityName} 여행 예약 제휴`}>
      <div className="tb-partners-head">
        <span className="tb-partners-title">{cityName} 여행 예약</span>
        <span className="tb-label tb-partners-disclosure" data-disclosure>
          {cleanCopy(disclosure || "아래 링크는 Travelpayouts 제휴 링크로, 예약이나 구매가 이루어지면 일정액의 수수료를 제공받을 수 있습니다.")}
        </span>
      </div>
      <div className="tb-partners-grid tb-brands-grid">
        {valid.map((b) => (
          <a
            key={b.id}
            href={b.url}
            target="_blank"
            rel="sponsored noopener noreferrer"
            className="tb-partner-card"
            onClick={() => trackEvent("affiliate_outbound_click", { city: cityId, offer_id: `brand-${b.id}` })}
          >
            <div>
              <span className="tb-partner-badge">{cleanCopy(b.badge)}</span>
              <h3>{cleanCopy(b.title)}</h3>
              <p>{cleanCopy(b.description)}</p>
            </div>
            <span className="tb-partner-cta">{cleanCopy(b.cta)} ↗</span>
          </a>
        ))}
      </div>
    </aside>
  );
}
