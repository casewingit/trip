import { Fragment, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { AlertTriangle, Star } from "lucide-react";
import type { BootstrapResponse, RefreshFeedback, TripBriefingResponse, TripRefreshResponse } from "./types";
import { HeaderSelector } from "./components/HeaderSelector";
import { CountryFlag } from "./components/CountryFlag";
import { ClockModule } from "./components/ClockModule";
import { LayoutEditorModal } from "./components/LayoutEditorModal";
import { EntryDecision } from "./components/EntryDecision";
import { CurrencyExchange, LocalEssentials, LocalHolidays, LocalWeather, MOFA, SafetyBrief } from "./components/TravelConditions";
import { CityGuideSection } from "./components/CityGuideSection";
import { FlightPriceTracker } from "./components/FlightPriceTracker";
import { PackingSection } from "./components/PackingSection";
import { CountryPicksStrip, CoupangBottomBanner, TravelBrandsStrip, TravelPartnersStrip } from "./components/AffiliateBlocks";
import { ReservedAd } from "./components/ReservedAd";
import { BrandMark } from "./components/BrandMark";
import { BRAND_DOMAIN, BRAND_TAGLINE } from "./config/brand";
import { PolicyPage } from "./components/PolicyPage";
import { applyPageMeta, cityAt, cityHref, followLocalLink, isPolicyPath, POLICY_LINKS, type FollowLink } from "./utils/routes";
import { formatSyncTimeKst } from "./utils/time";
import { initAnalytics, trackEvent } from "./utils/analytics";

import { DEFAULT_ORDER, readLayout, saveLayout, type ModuleId } from "./utils/layout";

const STORAGE_ORIGIN_KEY = "wingcraft_trip_origin";
const STORAGE_DEST_KEY = "wingcraft_trip_dest";
const STORAGE_FAVS_KEY = "wingcraft_trip_favorites";

function readStorage(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function readFavorites(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_FAVS_KEY);
    if (!raw) return ["jp-tokyo", "vn-danang"];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [layout, setLayout] = useState(readLayout);
  const [editing, setEditing] = useState(false);
  const [safetyOverride, setSafetyOverride] = useState<string | null>(null);
  const [route, setRoute] = useState(() => new URL(window.location.href));
  const pathname = route.pathname;
  const queryOrigin = route.searchParams.get("from");
  const [savedOrigin, setSavedOrigin] = useState(() => readStorage(STORAGE_ORIGIN_KEY, "KR"));
  const [savedDest, setSavedDest] = useState(() => readStorage(STORAGE_DEST_KEY, "jp-tokyo"));
  const [passport, setPassport] = useState("");
  const [favorites, setFavorites] = useState(readFavorites);
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [briefing, setBriefing] = useState<TripBriefingResponse | null>(null);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [tripError, setTripError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshingScope, setRefreshingScope] = useState<"weather" | "fx" | null>(null);
  const [refreshFeedback, setRefreshFeedback] = useState<Partial<Record<"weather" | "fx", RefreshFeedback>>>({});

  const policyPath = isPolicyPath(pathname) ? pathname : null;
  const isBriefing = !policyPath;
  const explicitCity = cityAt(pathname);
  const requestedOrigin = queryOrigin ?? savedOrigin;
  const originCode = bootstrap?.origins.some((o) => o.code === requestedOrigin) ? requestedOrigin : "KR";
  const destId = explicitCity ?? (bootstrap?.destinations.some((d) => d.id === savedDest) ? savedDest : "jp-tokyo");
  const canLoadTrip = isBriefing && !!bootstrap;
  // Do not display or apply metadata from the last city while its successor loads.
  const currentBriefing = briefing?.destination.id === destId && briefing.origin.code === originCode ? briefing : null;

  useEffect(() => {
    const onPopState = () => {setFocusRequest(null);setSafetyOverride(null);setEditing(false);setRoute(new URL(window.location.href));};
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!isBriefing || bootstrap) return;
    const controller = new AbortController();
    setBootstrapError(null);
    async function load() {
      try {
        const resp = await fetch("/api/bootstrap", { signal: controller.signal });
        if (!resp.ok) throw new Error("초기 데이터를 불러오지 못했습니다.");
        const data: BootstrapResponse = await resp.json();
        if (controller.signal.aborted) return;
        setBootstrap(data);
        initAnalytics(data.analytics);
      } catch (err) {
        if (!controller.signal.aborted) setBootstrapError(err instanceof Error ? err.message : "네트워크 오류");
      }
    }
    void load();
    return () => controller.abort();
  }, [isBriefing, bootstrap, attempt]);

  useEffect(() => {
    if (!canLoadTrip) return;
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    setTripError(null);
    async function load(allowRetry: boolean) {
      try {
        const params = new URLSearchParams({ from: originCode, to: destId });
        const resp = await fetch(`/api/trip?${params}`, { signal: controller.signal });
        if (!resp.ok) throw new Error("여행지 브리핑을 불러오지 못했습니다.");
        const data: TripBriefingResponse = await resp.json();
        if (controller.signal.aborted) return;
        setBriefing(data);
        // Startup may have an empty weather table. Retry only once per selection.
        if (!data.weather && allowRetry) retry = setTimeout(() => void load(false), 4500);
      } catch (err) {
        if (!controller.signal.aborted && allowRetry) setTripError(err instanceof Error ? err.message : "불러오기 실패");
      }
    }
    void load(true);
    return () => { controller.abort(); clearTimeout(retry); };
  }, [canLoadTrip, originCode, destId, attempt]);

  const meta = pathname === "/" ? bootstrap?.page_meta : currentBriefing?.page_meta;
  useEffect(() => {
    if (meta?.path === pathname) applyPageMeta(meta);
  }, [pathname, meta]);

  useEffect(() => {
    if (currentBriefing) {
      trackEvent("city_view", { city: currentBriefing.destination.id, origin: currentBriefing.origin.code });
    }
  }, [currentBriefing?.destination.id, currentBriefing?.origin.code]);

  const handleSelectOrigin = (code: string, keepSection = false) => {
    trackEvent("origin_change", { origin: code, city: destId });
    if (keepSection) setFocusRequest("entry");
    if (queryOrigin !== null) {
      const next = new URL(window.location.href);
      next.searchParams.delete("from");
      window.history.replaceState(window.history.state, "", next);
      setRoute(next);
    }
    setSavedOrigin(code);
    try {
      localStorage.setItem(STORAGE_ORIGIN_KEY, code);
    } catch {
      // Local storage can be unavailable.
    }
  };

  const navigate = (path: string, keepSection = false) => {
    const id = cityAt(path);
    if (id) {
      setSavedDest(id);
      try { localStorage.setItem(STORAGE_DEST_KEY, id); } catch { /* optional storage */ }
    }
    if (pathname === path) return;
    setSafetyOverride(null);
    const next = new URL(path, window.location.origin);
    if (queryOrigin && id) next.searchParams.set("from", originCode);
    window.history.pushState(null, "", next);
    setRoute(next);
    if (keepSection) setFocusRequest("entry");
    else {
      setFocusRequest("title");
      window.scrollTo(0, 0);
    }
  };
  const onNavigate: FollowLink = (event) => followLocalLink(event, path => navigate(path));
  const [focusRequest, setFocusRequest] = useState<"title" | "entry" | "safety" | null>(null);
  useEffect(() => {
    if (!focusRequest || (!policyPath && !currentBriefing)) return;
    const target = document.querySelector<HTMLElement>(focusRequest === "entry" ? "#entry select" : focusRequest === "safety" ? "#safety" : "main h1");
    target?.focus();
    if (focusRequest === "safety") target?.scrollIntoView({block: "start"});
    setFocusRequest(null);
  }, [policyPath, currentBriefing, focusRequest]);

  useEffect(() => {
    setRefreshingScope(null);
    setRefreshFeedback({});
  }, [destId, originCode]);

  const handleRealtimeRefresh = async (scope: "weather" | "fx") => {
    if (refreshingScope) return;
    setRefreshingScope(scope);
    try {
      const params = new URLSearchParams({ from: originCode, to: destId, scope });
      const resp = await fetch(`/api/trip/refresh?${params}`, { method: "POST" });
      if (!resp.ok) throw new Error("실시간 조회에 실패했습니다.");
      const data: TripRefreshResponse = await resp.json();
      setBriefing(data.briefing);
      setRefreshFeedback((prev) => ({ ...prev, [scope]: data.refresh }));
      trackEvent("realtime_refresh", { scope, status: data.refresh.status, city: destId });
    } catch {
      setRefreshFeedback((prev) => ({
        ...prev,
        [scope]: {
          status: "network_fallback",
          scope,
          refreshed: [],
          retry_after_sec: 0,
          message: "네트워크 지연으로 기존 캐시 데이터를 유지합니다.",
        },
      }));
    } finally {
      setRefreshingScope(null);
    }
  };

  const handleToggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const error = bootstrapError ?? tripError;
  const citySchema = currentBriefing?.page_meta.schema["@graph"];
  const cityRevision = Array.isArray(citySchema) && typeof citySchema[0]?.dateModified === "string" ? citySchema[0].dateModified : null;
  const advisory = currentBriefing?.advisory;
  const high = advisory?.mofa_state === "available" && (advisory.mofa_level === 3 || advisory.mofa_level === 4);
  const regionalLevels = advisory?.mofa_state === "regional" && advisory.mofa_feed.state === "available"
    ? [3, 4].filter(level => advisory.mofa_feed.records.some(record => String(record.alarm_lvl) === String(level))) : [];
  const regionalLabel = regionalLevels.map(level => level === 3 ? "출국권고" : "여행금지").join(", ");
  // Live MOFA feed off: surface a country-wide level of 3+ confirmed at review time, always dated.
  const review = currentBriefing?.destination.safety_review;
  const reviewedLabel = !high && !regionalLabel && advisory?.mofa_state === "not_configured" && review?.country_level && review.country_level >= 3
    ? `${review.country_level}단계 ${review.country_level === 3 ? "출국권고" : "여행금지"} (${review.verified_at} 검수 기준, 현행 경보 확인 필요)` : "";
  const visible = layout.order.filter(id => !layout.hidden.includes(id) || (id === "safety" && safetyOverride === destId));
  const isDefaultOrder = visible.length === DEFAULT_ORDER.length && visible.every((id, i) => id === DEFAULT_ORDER[i]);
  const hiddenCount = layout.order.length - visible.length;
  const firstEditorialIdx = visible.findIndex(id => id === "living" || id === "packing" || id === "guide");
  // Track complete 2-col row boundaries (full-width modules end their own row) so ads never split a row.
  const rowEnds = new Set<number>();
  let rowCol = 0;
  visible.forEach((id, idx) => {
    if (id === "flights" || id === "guide") {
      if (rowCol === 1) rowEnds.add(idx - 1);
      rowEnds.add(idx);
      rowCol = 0;
    } else if (rowCol === 1) {
      rowEnds.add(idx);
      rowCol = 0;
    } else {
      rowCol = 1;
    }
  });
  const countryPicksAfterIdx = visible[2] === "flights" ? 2 : 1;
  // Travel booking brands follow the city guide (practical "next step"); fall back to the last module.
  const guideIdx = visible.indexOf("guide");
  const brandsAfterIdx = guideIdx >= 0 ? guideIdx : visible.length - 1;
  const sync = bootstrap?.sync;
  const lastSync = sync?.latest?.finished_at;
  const openSafety = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setSafetyOverride(destId);
    setFocusRequest("safety");
  };
  const modules: Record<ModuleId, ReactNode> | null = currentBriefing && bootstrap ? {
    clock: <ClockModule key={`${destId}/${originCode}`} origin={currentBriefing.origin} destination={currentBriefing.destination} />,
    weather: <LocalWeather key={destId} weather={currentBriefing.weather} destination={currentBriefing.destination}
      freshness={currentBriefing.freshness?.items.weather}
      refreshing={refreshingScope === "weather"}
      feedback={refreshFeedback.weather}
      onRefresh={() => void handleRealtimeRefresh("weather")} />,
    currency: <CurrencyExchange key={`${destId}/${originCode}`} fx={currentBriefing.fx}
      freshness={currentBriefing.freshness?.items.fx}
      refreshing={refreshingScope === "fx"}
      feedback={refreshFeedback.fx}
      onRefresh={() => void handleRealtimeRefresh("fx")} />,
    entry: <section id="entry" aria-labelledby="tb-entry-title">
      <h2 className="tb-sub" id="tb-entry-title">입국 조건</h2>
      <EntryDecision trip={currentBriefing} origins={bootstrap.origins} destinations={bootstrap.destinations} passport={passport}
        onPassport={setPassport} onOrigin={code => handleSelectOrigin(code, true)} onDestination={id => navigate(cityHref(id), true)} />
    </section>,
    holidays: <LocalHolidays trip={currentBriefing} />,
    safety: <SafetyBrief trip={currentBriefing} />,
    living: <LocalEssentials trip={currentBriefing} />,
    packing: <PackingSection key={`${destId}/${originCode}`} destination={currentBriefing.destination} pinFit={currentBriefing.pin_fit}
      electricalFit={currentBriefing.electrical_fit} weather={currentBriefing.weather} gear={currentBriefing.recommended_gear}
      partners={currentBriefing.travel_partners} disclosure={currentBriefing.coupang_disclosure} />,
    guide: <CityGuideSection destination={currentBriefing.destination} guide={currentBriefing.city_guide} fx={currentBriefing.fx} />,
    flights: <FlightPriceTracker trip={currentBriefing} />,
  } : null;

  return <div className="tb-book">
    <HeaderSelector destinations={isBriefing ? bootstrap?.destinations ?? [] : []}
      isBriefing={isBriefing}
      onConfigure={() => setEditing(true)}
      selectedDest={destId} favorites={favorites} onNavigate={onNavigate} onToggleFavorite={handleToggleFavorite} />
    {policyPath ? <PolicyPage key={policyPath} path={policyPath} onNavigate={onNavigate} /> : <main className="tb-wrap" id="tb-main">
      {error && <div className="tb-soft tb-load" role="alert"><p>{error}</p><button type="button" className="tb-action" onClick={() => setAttempt(count => count + 1)}>다시 시도</button></div>}
      {!currentBriefing && !error && <div className="tb-skeleton-page" role="status" aria-label="여행 브리핑을 불러오는 중입니다">
        <div className="tb-skeleton-cover"><span className="tb-skel-bar tb-skel-kicker" /><span className="tb-skel-bar tb-skel-h1" /><span className="tb-skel-bar tb-skel-meta" /></div>
        <div className="tb-module-grid"><div className="tb-skel-card tb-skel-dark" /><div className="tb-skel-card" /><div className="tb-skel-card tb-skel-tall" /><div className="tb-skel-card tb-skel-tall" /></div>
      </div>}
      {currentBriefing && bootstrap && modules && <>
        {(high || regionalLabel || reviewedLabel) && <aside className="tb-alert" aria-label="여행 안전 경보">
          <AlertTriangle size={19} aria-hidden="true" />
          <p><strong>{high ? advisory.mofa_label : regionalLabel ? `일부 지역 ${regionalLabel} (적용 범위 확인)` : reviewedLabel}</strong><span> ({currentBriefing.destination.country_name_ko})</span></p>
          <div><a href="#safety" onClick={openSafety}>안전 모듈 보기</a><a href={MOFA}>외교부 0404 원문 ↗</a></div>
        </aside>}
        <div className="tb-cover">
          <div className="tb-cover-head">
            <div className="tb-cover-title">
              <p className="tb-kicker">
                <CountryFlag code={currentBriefing.destination.country_code} size="md" />
                <span>{currentBriefing.destination.country_name_ko}</span>
              </p>
              <div className="tb-cover-title-row">
                <h1 className="tb-title" tabIndex={-1}>{currentBriefing.destination.city_name_ko} 여행 준비</h1>
                <button
                  type="button"
                  className="tb-icon tb-cover-fav"
                  aria-label={`${currentBriefing.destination.city_name_ko} 즐겨찾기`}
                  aria-pressed={favorites.includes(currentBriefing.destination.id)}
                  onClick={() => handleToggleFavorite(currentBriefing.destination.id)}
                >
                  <Star size={20} fill={favorites.includes(currentBriefing.destination.id) ? "currentColor" : "none"} aria-hidden="true" />
                </button>
              </div>
            </div>
            <label className="tb-cover-origin">
              <span className="tb-label">출발지</span>
              <select className="tb-field" aria-label="출발국 선택" value={originCode} onChange={event => handleSelectOrigin(event.target.value)}>
                {bootstrap.origins.map(origin => <option key={origin.code} value={origin.code}>{origin.name_ko}</option>)}
              </select>
            </label>
          </div>
          <div className="tb-cover-description">
            {sync && <p className="tb-label tb-sync">{sync.schedule_label} 갱신 후 캐시 제공, {lastSync ? `최근 ${formatSyncTimeKst(lastSync).replace(/ KST$/, "")}${sync.latest?.status === "partial" ? " (일부)" : ""}` : "최근 수집 기록 없음"}</p>}
            <div className="tb-module-jumps" role="group" aria-label="자주 찾는 도구">
              {visible.includes("currency") && <a href="#module-currency">환율 계산 ↓</a>}
              {visible.includes("holidays") && <a href="#module-holidays">공휴일 ↓</a>}
              {visible.includes("flights") && currentBriefing.flight_search && <a href="#module-flights">항공권 가격 ↓</a>}
            </div>
          </div>
        </div>
        <div className="tb-module-grid" data-default-order={isDefaultOrder || undefined} aria-label="여행 도구">{visible.map((id, index) => <Fragment key={id}>
          {!editing && firstEditorialIdx === index && currentBriefing.travel_partners.length > 0 && (
            <TravelPartnersStrip
              partners={currentBriefing.travel_partners}
              disclosure={currentBriefing.coupang_disclosure}
              cityId={currentBriefing.destination.id}
            />
          )}
          <div className={`tb-module${id === "clock" ? " tb-module-clock" : ""}`} id={`module-${id}`} data-module={id}>{modules[id]}</div>
          {!editing && index === countryPicksAfterIdx && visible.length > index + 1 && (
            <CountryPicksStrip
              picks={currentBriefing.country_picks}
              countryCode={currentBriefing.destination.country_code}
              countryName={currentBriefing.destination.country_name_ko}
              cityId={currentBriefing.destination.id}
              disclosure={currentBriefing.coupang_disclosure}
            />
          )}
          {!editing && index === brandsAfterIdx && currentBriefing.travel_brands.length > 0 && (
            <TravelBrandsStrip
              brands={currentBriefing.travel_brands}
              cityName={currentBriefing.destination.city_name_ko}
              cityId={currentBriefing.destination.id}
              disclosure={currentBriefing.travel_brands_disclosure}
            />
          )}
          {/* AdSense slots on complete row breaks only (never stacked directly above the partners strip or below the brands strip). */}
          {!editing && visible.length > index + 1 && index > countryPicksAfterIdx && rowEnds.has(index) &&
            !(firstEditorialIdx === index + 1 && currentBriefing.travel_partners.length > 0) &&
            !(index === brandsAfterIdx && currentBriefing.travel_brands.length > 0) &&
            <ReservedAd client={bootstrap.ads.adsense_client} slot={bootstrap.ads.adsense_slot} />}
        </Fragment>)}
        {!editing && firstEditorialIdx === -1 && currentBriefing.travel_partners.length > 0 && (
          <TravelPartnersStrip
            partners={currentBriefing.travel_partners}
            disclosure={currentBriefing.coupang_disclosure}
            cityId={currentBriefing.destination.id}
          />
        )}</div>
        {!editing && (
          <CoupangBottomBanner
            banner={bootstrap.ads.coupang_banner}
            disclosure={currentBriefing.coupang_disclosure}
          />
        )}
        <aside className="tb-sources-note" aria-label="브리핑 이용 안내">
          {hiddenCount > 0 && <p className="tb-label">숨긴 모듈 {hiddenCount}개 <button type="button" className="tb-link" aria-haspopup="dialog" onClick={() => setEditing(true)}>화면 구성에서 다시 켜기</button></p>}
          <p className="tb-label">날씨(<a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="tb-link">Open-Meteo</a>), 환율(<a href="https://www.exchangerate-api.com/" target="_blank" rel="noopener noreferrer" className="tb-link">ExchangeRate-API</a>, 결제 및 환전 수수료 제외), 현지 물가와 항공권 운임은 참고 자료이며 항공권은 직접 판매하지 않습니다. {cityRevision ? `문서 기준 ${cityRevision}, ` : ""}<a href="/sources" onClick={onNavigate} className="tb-link">데이터 출처와 갱신 기준</a></p>
        </aside>
      </>}
      {editing && <LayoutEditorModal layout={layout} onClose={() => setEditing(false)} onSave={next => {
        trackEvent("layout_save", { visible_count: next.order.length - next.hidden.length, hidden_count: next.hidden.length });
        setSafetyOverride(null);setLayout(saveLayout(next));
      }} />}
    </main>}
    <footer className="tb-footer"><div className={policyPath ? "document-shell tb-footer-grid" : "tb-wrap tb-footer-grid"}>
      <div><BrandMark onNavigate={onNavigate} /><p className="tb-label">{BRAND_TAGLINE} ({BRAND_DOMAIN})</p>
        <p className="tb-label tb-footer-disclosure" data-disclosure>이 사이트의 일부 링크는 쿠팡 파트너스, Travelpayouts 등 제휴 링크로, 구매나 예약이 이루어지면 일정액의 수수료를 제공받을 수 있습니다.</p></div>
      <nav aria-label="서비스 안내">{Object.entries(POLICY_LINKS).map(([path, label]) => <a key={path} className="tb-link" href={path} onClick={onNavigate}
        aria-current={pathname === path ? "page" : undefined}>{label}</a>)}</nav>
    </div></footer>
  </div>;
}
