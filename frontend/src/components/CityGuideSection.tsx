import type { CityGuide, DestinationDetail } from "../types";

export function CityGuideSection({
  destination,
  guide,
}: {
  destination: DestinationDetail;
  guide: CityGuide | null;
}) {
  if (!guide) return null;

  return (
    <section aria-labelledby="tb-guide-heading" className="tb-guide">
      <div className="tb-inline-between tb-guide-header">
        <h2 id="tb-guide-heading" className="tb-sub">
          공항 이동과 체감 물가
        </h2>
        <span className="tb-label">편집 참고 {guide.as_of} (시기별 변동 가능)</span>
      </div>

      <div className="tb-guide-columns">
        <div className="tb-guide-col">
          <div className="tb-guide-block">
            <h3 className="tb-guide-sub">공항에서 시내 이동</h3>
            <ul className="tb-transfer-list">
              {guide.airport_transfers.map((item) => (
                <li key={item.airport} className="tb-transfer-item">
                  <p className="tb-transfer-airport">{item.airport}</p>
                  <p className="tb-transfer-mode">{item.mode}</p>
                  <dl className="tb-transfer-meta">
                    <div>
                      <dt>소요</dt>
                      <dd>{item.duration}</dd>
                    </div>
                    <div>
                      <dt>운임</dt>
                      <dd>{item.fare}</dd>
                    </div>
                  </dl>
                  <p className="tb-label tb-transfer-note">{item.note}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="tb-guide-block">
            <h3 className="tb-guide-sub">도착 전 현장 주의</h3>
            <ul className="tb-pitfall-list">
              {guide.local_pitfalls.map((pitfall) => (
                <li key={pitfall.when}>
                  <strong className="tb-pitfall-when">{pitfall.when}</strong>
                  <p>{pitfall.tip}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="tb-guide-col">
          <div className="tb-guide-block">
            <h3 className="tb-guide-sub">현지 체감 물가 참고</h3>
            <ul className="tb-price-grid">
              {guide.price_anchors.map((anchor) => (
                <li key={anchor.item} className="tb-price-card">
                  <span className="tb-price-item">{anchor.item}</span>
                  <strong className="tb-price-range">{anchor.range}</strong>
                  <span className="tb-price-basis">{anchor.basis}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="tb-guide-block">
            <h3 className="tb-guide-sub">{destination.city_name_ko} 자주 묻는 질문</h3>
            <div className="tb-faq-list">
              {guide.faqs.map((faq) => (
                <details key={faq.q} className="tb-faq-item">
                  <summary>{faq.q}</summary>
                  <p>{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
