import { useCallback, useEffect, useState } from "react";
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
  const [originCode, setOriginCode] = useState<string>(() =>
    readStorage(STORAGE_ORIGIN_KEY, "KR")
  );
  const [destId, setDestId] = useState<string>(() =>
    readStorage(STORAGE_DEST_KEY, "jp-tokyo")
  );
  const [favorites, setFavorites] = useState<string[]>(() => readFavorites());

  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [briefing, setBriefing] = useState<TripBriefingResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const resp = await fetch("/api/bootstrap");
      if (!resp.ok) throw new Error("초기 데이터를 불러오지 못했습니다.");
      const data: BootstrapResponse = await resp.json();
      setBootstrap(data);

      // Validate saved selections exist
      if (!data.origins.some((o) => o.code === originCode) && data.origins[0]) {
        setOriginCode(data.origins[0].code);
      }
      if (!data.destinations.some((d) => d.id === destId) && data.destinations[0]) {
        setDestId(data.destinations[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "네트워크 오류");
    }
  }, []);

  const loadBriefing = useCallback(async (from: string, to: string) => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(
        `/api/trip?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      );
      if (!resp.ok) throw new Error("여행지 브리핑을 불러오지 못했습니다.");
      const data: TripBriefingResponse = await resp.json();
      setBriefing(data);
      document.title = `${data.destination.city_name_ko} (${data.destination.country_name_ko}) 여행 브리핑 — Trip Briefing`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "불러오기 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    loadBriefing(originCode, destId);
  }, [originCode, destId, loadBriefing]);

  // If DB was still populating on very first startup, auto-retry once after 4s
  useEffect(() => {
    if (briefing && !briefing.weather) {
      const t = setTimeout(() => {
        loadBootstrap();
        loadBriefing(originCode, destId);
      }, 4500);
      return () => clearTimeout(t);
    }
  }, [briefing, originCode, destId, loadBootstrap, loadBriefing]);

  const handleSelectOrigin = (code: string) => {
    setOriginCode(code);
    try {
      localStorage.setItem(STORAGE_ORIGIN_KEY, code);
    } catch {
      // ignore
    }
  };

  const handleSelectDest = (id: string) => {
    setDestId(id);
    try {
      localStorage.setItem(STORAGE_DEST_KEY, id);
    } catch {
      // ignore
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

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      {bootstrap && (
        <HeaderSelector
          origins={bootstrap.origins}
          destinations={bootstrap.destinations}
          selectedOrigin={originCode}
          selectedDest={destId}
          favorites={favorites}
          lastSyncAt={bootstrap.sync.latest?.finished_at || briefing?.last_sync_at || null}
          scheduleLabel={bootstrap.sync.schedule_label}
          onSelectOrigin={handleSelectOrigin}
          onSelectDest={handleSelectDest}
          onToggleFavorite={handleToggleFavorite}
        />
      )}

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {error && (
          <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadBriefing(originCode, destId)}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-rose-700 shadow-2xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              다시 시도
            </button>
          </div>
        )}

        {!briefing && loading ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-3xl border border-slate-200/70 bg-white"
              />
            ))}
          </div>
        ) : (
          briefing && (
            <>
              {/* Destination Hero Heading */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-sky-700">
                    <span>{briefing.destination.region}</span>
                    <span>·</span>
                    <span>{briefing.destination.country_name_en}</span>
                    <span>·</span>
                    <span className="text-slate-400">내 설정 자동 저장됨</span>
                  </div>
                  <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                    <span>{briefing.destination.flag}</span>
                    <span>
                      {briefing.destination.country_name_ko}{" "}
                      <span className="text-slate-400 font-normal">/</span>{" "}
                      {briefing.destination.city_name_ko}
                    </span>
                  </h1>
                </div>

                <div className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-3.5 py-1.5 text-xs text-slate-500 shadow-2xs">
                  <Database className="h-3.5 w-3.5 text-emerald-500" />
                  <span>
                    DB 기준:{" "}
                    <strong className="text-slate-700">
                      {formatSyncTimeKst(briefing.last_sync_at)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Row 1: Live Clock & Weather */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <ClockCompareCard
                  origin={briefing.origin}
                  destination={briefing.destination}
                />
                <WeatherCard
                  destination={briefing.destination}
                  weather={briefing.weather}
                />
              </div>

              {/* Row 2: Safety Advisory & Currency Calculator */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <SafetyCard
                    destination={briefing.destination}
                    advisory={briefing.advisory}
                  />
                </div>
                <div className="lg:col-span-5">
                  <CurrencyCard fx={briefing.fx} />
                </div>
              </div>

              {/* Row 3: Practical Essentials Grid */}
              <PracticalInfoGrid
                origin={briefing.origin}
                destination={briefing.destination}
                pinFit={briefing.pin_fit}
                electricalFit={briefing.electrical_fit}
                flight={briefing.flight_from_origin}
                holidayState={briefing.holidays_state}
                holidays={briefing.holidays}
              />

              {/* Row 4: Optional Individual Coupang Gear Cards (only shown when configured) */}
              {briefing.recommended_gear.length > 0 && (
                <TravelGearCard
                  destination={briefing.destination}
                  items={briefing.recommended_gear}
                  disclosure={briefing.coupang_disclosure}
                />
              )}

              {/* Row 5: Personal Checklist & Usage Tip */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <ChecklistCard
                    destination={briefing.destination}
                    pinFit={briefing.pin_fit}
                    electricalFit={briefing.electrical_fit}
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
              {(briefing.travel_partners.length > 0 ||
                (bootstrap?.ads.adsense_client && bootstrap?.ads.adsense_slot)) && (
                <AdSlotCard
                  partners={briefing.travel_partners}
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

      <footer className="mt-10 border-t border-slate-200/80 bg-white/70 py-7">
        <div className="mx-auto max-w-6xl space-y-2 px-4 text-center text-xs text-slate-400 sm:px-6">
          <p className="font-medium text-slate-500">
            Trip Briefing · trip.wingcraft.co
          </p>
          <p>
            데이터 출처: Open-Meteo(날씨·대기질), ExchangeRate-API(환율), US State Dept &
            외교부 해외안전여행(안전), Nager.Date(공휴일) · 매일 오전 자동 수집
          </p>
          {bootstrap?.ads.coupang_disclosure && (
            <p className="pt-1 text-xs font-medium text-slate-500">
              {bootstrap.ads.coupang_disclosure}
            </p>
          )}
        </div>
      </footer>
    </div>
  );
}
