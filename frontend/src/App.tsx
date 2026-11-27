import { useEffect, useState } from "react";
import type { BootstrapResponse, TripBriefingResponse } from "./types";
import { HeaderSelector } from "./components/HeaderSelector";
import { BriefSection, BriefingCover } from "./components/BriefingCover";
import { EntryDecision } from "./components/EntryDecision";
import { CurrencyExchange, LocalEssentials, LocalWeather, SafetyBrief } from "./components/TravelConditions";
import { PackingSection } from "./components/PackingSection";
import { ReservedAd } from "./components/ReservedAd";
import { BrandMark } from "./components/BrandMark";
import { BRAND_DOMAIN, BRAND_TAGLINE } from "./config/brand";
import { PolicyPage } from "./components/PolicyPage";
import { applyPageMeta, cityAt, cityHref, followLocalLink, isPolicyPath, POLICY_LINKS, type FollowLink } from "./utils/routes";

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
    const onPopState = () => {setFocusRequest(null);setRoute(new URL(window.location.href));};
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
        if (!controller.signal.aborted) setBootstrap(data);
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

  const handleSelectOrigin = (code: string) => {
    setFocusRequest("entry");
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
  const [focusRequest, setFocusRequest] = useState<"title" | "entry" | null>(null);
  useEffect(() => {
    if (!focusRequest || (!policyPath && !currentBriefing)) return;
    const target = document.querySelector<HTMLElement>(focusRequest === "entry" ? "#entry select" : "main h1");
    target?.focus();
    setFocusRequest(null);
  }, [policyPath, currentBriefing, focusRequest]);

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

  return <div className="tb-book">
    <HeaderSelector destinations={isBriefing ? bootstrap?.destinations ?? [] : []}
      selectedDest={destId} favorites={favorites} onNavigate={onNavigate} onToggleFavorite={handleToggleFavorite} />
    {policyPath ? <PolicyPage key={policyPath} path={policyPath} onNavigate={onNavigate} /> : <main className="tb-wrap" id="tb-main">
      {error && <div className="tb-soft tb-load" role="alert"><p>{error}</p><button type="button" className="tb-action" onClick={() => setAttempt(count => count + 1)}>다시 시도</button></div>}
      {!currentBriefing && !error && <p className="tb-load tb-label" role="status">여행 브리핑을 불러오는 중입니다.</p>}
      {currentBriefing && bootstrap && <>
        <BriefingCover trip={currentBriefing} explicitCity={!!explicitCity} onNavigate={onNavigate} />
        <BriefSection id="entry" chapter="01 / 출국 전" title="조건과 안전">
          <EntryDecision trip={currentBriefing} origins={bootstrap.origins} destinations={bootstrap.destinations} passport={passport}
            onPassport={setPassport} onOrigin={handleSelectOrigin} onDestination={id => navigate(cityHref(id), true)} />
          <SafetyBrief trip={currentBriefing} />
        </BriefSection>
        <BriefSection id="local" chapter="02 / 현지에서" title="날씨와 생활">
          <LocalWeather weather={currentBriefing.weather} destination={currentBriefing.destination} />
          <CurrencyExchange key={`${destId}/${originCode}`} fx={currentBriefing.fx} />
          <LocalEssentials trip={currentBriefing} />
        </BriefSection>
        <BriefSection id="packing" chapter={`03 / ${BRAND_TAGLINE}`} title="준비물 챙기기">
          <PackingSection key={`${destId}/${originCode}`} destination={currentBriefing.destination} pinFit={currentBriefing.pin_fit}
            electricalFit={currentBriefing.electrical_fit} gear={currentBriefing.recommended_gear} disclosure={currentBriefing.coupang_disclosure} />
        </BriefSection>
        <aside className="tb-sources-note tb-prose" aria-label="브리핑 이용 안내">
          <h2 className="tb-sub">출발 전 한 번 더 확인하세요</h2>
          <p>원문의 발효일과 이 수첩의 검수·수집 시각은 다를 수 있습니다. <a href="/sources" onClick={onNavigate} className="tb-link">데이터 출처와 갱신 기준</a>을 확인하세요.</p>
        </aside>
        <ReservedAd client={bootstrap.ads.adsense_client} slot={bootstrap.ads.adsense_slot} />
      </>}
    </main>}
    <footer className="tb-footer"><div className={policyPath ? "document-shell tb-footer-grid" : "tb-wrap tb-footer-grid"}>
      <div><BrandMark onNavigate={onNavigate} /><p className="tb-label">{BRAND_TAGLINE} · {BRAND_DOMAIN}</p></div>
      <nav aria-label="서비스 안내">{Object.entries(POLICY_LINKS).map(([path, label]) => <a key={path} className="tb-link" href={path} onClick={onNavigate}
        aria-current={pathname === path ? "page" : undefined}>{label}</a>)}</nav>
    </div></footer>
  </div>;
}
