import type { CoupangBannerConfig, TravelPartner } from "../types";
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
}: {
  banner?: CoupangBannerConfig;
  disclosure?: string;
}) {
  if (!banner?.enabled || !safeHttps(banner.src)) return null;
  const height = banner.height || 140;

  return (
    <aside className="tb-coupang-banner" aria-label="쿠팡 파트너스 추천 배너">
      <div className="tb-partners-head">
        <span className="tb-partners-title">추천 여행 아이템</span>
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
