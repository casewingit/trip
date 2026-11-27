import { useEffect, useState } from "react";
import { Database, RefreshCw } from "lucide-react";
import type { BootstrapResponse, TripBriefingResponse } from "./types";
import { HeaderSelector } from "./components/HeaderSelector";
import { ClockCompareCard } from "./components/ClockCompareCard";
import { WeatherCard } from "./components/WeatherCard";
import { SafetyCard } from "./components/SafetyCard";
import { CurrencyCard } from "./components/CurrencyCard";
import { PracticalInfoGrid } from "./components/PracticalInfoGrid";
import { ChecklistCard } from "./components/ChecklistCard";
import { TravelGearCard } from "./components/TravelGearCard";
import { AdSlotCard } from "./components/AdSlotCard";
import { CoupangBottomBanner } from "./components/CoupangBottomBanner";
import { formatSyncTimeKst } from "./utils/time";
import { PolicyPage } from "./components/PolicyPage";
import { applyPageMeta, cityAt, followLocalLink, isPolicyPath, POLICY_LINKS, type FollowLink } from "./utils/routes";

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
    const onPopState = () => setRoute(new URL(window.location.href));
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

  const onNavigate: FollowLink = (event) => followLocalLink(event, (path) => {
    const id = cityAt(path);
    if (id) {
      setSavedDest(id);
      try { localStorage.setItem(STORAGE_DEST_KEY, id); } catch { /* optional storage */ }
    }
    if (pathname !== path) {
      const next = new URL(path, window.location.origin);
      if (queryOrigin && cityAt(path)) next.searchParams.set("from", originCode);
      window.history.pushState(null, "", next);
      setRoute(next);
      if (isPolicyPath(path) || policyPath) window.scrollTo(0, 0);
    }
  });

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

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      {isBriefing && bootstrap && (
        <HeaderSelector
          origins={bootstrap.origins}
          destinations={bootstrap.destinations}
          selectedOrigin={originCode}
          selectedDest={destId}
          favorites={favorites}
          lastSyncAt={bootstrap.sync.latest?.finished_at || currentBriefing?.last_sync_at || null}
          scheduleLabel={bootstrap.sync.schedule_label}
          onSelectOrigin={handleSelectOrigin}
          onNavigate={onNavigate}
          onToggleFavorite={handleToggleFavorite}
        />
      )}

      {policyPath ? <PolicyPage key={policyPath} path={policyPath} onNavigate={onNavigate} /> : (
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {error && (
          <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setAttempt((count) => count + 1)}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-rose-700 shadow-2xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              다시 시도
            </button>
          </div>
        )}

        {!currentBriefing && !error ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-3xl border border-slate-200/70 bg-white"
              />
            ))}
          </div>
        ) : (
          currentBriefing && (
            <>
              {/* Destination Hero Heading */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-700">
                    {explicitCity && (
                      <nav aria-label="현재 위치" className="flex items-center gap-1">
                        <a href="/" onClick={onNavigate} className="underline underline-offset-2">도시 목록</a>
                        <span aria-hidden="true">/</span>
                        <span aria-current="page">{currentBriefing.destination.city_name_ko}</span>
                      </nav>
                    )}
                    <span>{currentBriefing.destination.region}</span>
                    <span>·</span>
                    <span>{currentBriefing.destination.country_name_en}</span>
                    <span>·</span>
                    <span className="text-slate-400">내 설정 자동 저장됨</span>
                  </div>
                  <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                    <span>{currentBriefing.destination.flag}</span>
                    <span>
                      {currentBriefing.destination.country_name_ko}{" "}
                      <span className="text-slate-400 font-normal">/</span>{" "}
                      {currentBriefing.destination.city_name_ko}
                    </span>
                  </h1>
                </div>

                <div className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-3.5 py-1.5 text-xs text-slate-500 shadow-2xs">
                  <Database className="h-3.5 w-3.5 text-emerald-500" />
                  <span>
                    DB 기준:{" "}
                    <strong className="text-slate-700">
                      {formatSyncTimeKst(currentBriefing.last_sync_at)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Row 1: Live Clock & Weather */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <ClockCompareCard
                  origin={currentBriefing.origin}
                  destination={currentBriefing.destination}
                />
                <WeatherCard
                  destination={currentBriefing.destination}
                  weather={currentBriefing.weather}
                />
              </div>

              {/* Row 2: Safety Advisory & Currency Calculator */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <SafetyCard
                    destination={currentBriefing.destination}
                    advisory={currentBriefing.advisory}
                  />
                </div>
                <div className="lg:col-span-5">
                  <CurrencyCard fx={currentBriefing.fx} />
                </div>
              </div>

              {/* Row 3: Practical Essentials Grid */}
              <PracticalInfoGrid
                origin={currentBriefing.origin}
                destination={currentBriefing.destination}
                pinFit={currentBriefing.pin_fit}
                electricalFit={currentBriefing.electrical_fit}
                flight={currentBriefing.flight_from_origin}
                holidayState={currentBriefing.holidays_state}
                holidays={currentBriefing.holidays}
              />

              {/* Row 4: Optional Individual Coupang Gear Cards (only shown when configured) */}
              {currentBriefing.recommended_gear.length > 0 && (
                <TravelGearCard
                  destination={currentBriefing.destination}
                  items={currentBriefing.recommended_gear}
                  disclosure={currentBriefing.coupang_disclosure}
                />
              )}

              {/* Row 5: Personal Checklist & Usage Tip */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <ChecklistCard
                    destination={currentBriefing.destination}
                    pinFit={currentBriefing.pin_fit}
                    electricalFit={currentBriefing.electrical_fit}
                  />
                </div>
                <div className="flex flex-col justify-between gap-4 lg:col-span-5">
                  <div className="flex h-full flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        💡 자주 방문할수록 편해요!
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-500">
                        상단에서 <strong className="text-slate-700">내 나라</strong>와{" "}
                        <strong className="text-slate-700">여행지</strong>를 선택하면 브라우저에
                        자동 저장됩니다.
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-500">
                        출국 전까지 홈 화면에 추가해 두시면 매일 오전{" "}
                        <strong className="text-slate-700">06:30(KST)</strong>에 자동 갱신된 최신
                        날씨·환율·위험경보·공휴일을 1초 만에 확인할 수 있어요.
                      </p>
                    </div>
                    <div className="mt-4 rounded-2xl bg-slate-50 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
                      <strong className="text-slate-700">체크리스트도 여행지별로 따로 저장</strong>
                      됩니다. 상단 즐겨찾기(⭐)를 눌러 다음 여행 후보지를 편하게 비교해 보세요.
                    </div>
                  </div>
                </div>
              </div>

              {/* Optional Travel Partners / AdSense */}
              {(currentBriefing.travel_partners.length > 0 ||
                (bootstrap?.ads.adsense_client && bootstrap?.ads.adsense_slot)) && (
                <AdSlotCard
                  partners={currentBriefing.travel_partners}
                  adsenseClient={bootstrap?.ads.adsense_client}
                  adsenseSlot={bootstrap?.ads.adsense_slot}
                />
              )}

              {/* Bottom Coupang Partners Dynamic Banner */}
              <CoupangBottomBanner banner={bootstrap?.ads.coupang_banner} />
            </>
          )
        )}
      </main>
      )}

      <footer className="mt-10 border-t border-slate-200/80 bg-white/70 py-7">
        <div className="mx-auto max-w-6xl space-y-2 px-4 text-center text-xs text-slate-400 sm:px-6">
          <p className="font-medium text-slate-500">
            Trip Briefing · trip.wingcraft.co
          </p>
          <p>
            데이터 출처: Open-Meteo(날씨·대기질), ExchangeRate-API(환율), US State Dept &
            외교부 해외안전여행(안전), Nager.Date(공휴일) · 매일 오전 자동 수집
          </p>
          <nav aria-label="서비스 안내" className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-slate-600">
            {Object.entries(POLICY_LINKS).map(([path, label]) => (
              <a key={path} href={path} onClick={onNavigate} aria-current={pathname === path ? "page" : undefined}
                className="underline-offset-2 hover:underline aria-[current=page]:font-semibold">{label}</a>
            ))}
          </nav>
          {isBriefing && bootstrap?.ads.coupang_disclosure && (
            <p className="pt-1 text-xs font-medium text-slate-500">
              {bootstrap.ads.coupang_disclosure}
            </p>
          )}
        </div>
      </footer>
    </div>
  );
}
