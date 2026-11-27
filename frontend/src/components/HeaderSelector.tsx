import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Globe2,
  MapPin,
  Search,
  Star,
  X,
} from "lucide-react";
import type { DestinationCompact, OriginCountry } from "../types";
import { formatSyncTimeKst, getWeatherMeta } from "../utils/time";

interface Props {
  origins: OriginCountry[];
  destinations: DestinationCompact[];
  selectedOrigin: string;
  selectedDest: string;
  favorites: string[];
  lastSyncAt: string | null;
  scheduleLabel: string;
  onSelectOrigin: (code: string) => void;
  onSelectDest: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

const REGIONS = ["전체", "즐겨찾기", "동아시아", "동남아시아", "유럽", "미주", "대양주", "중동"];

export function HeaderSelector({
  origins,
  destinations,
  selectedOrigin,
  selectedDest,
  favorites,
  lastSyncAt,
  scheduleLabel,
  onSelectOrigin,
  onSelectDest,
  onToggleFavorite,
}: Props) {
  const [destModalOpen, setDestModalOpen] = useState(false);
  const [originMenuOpen, setOriginMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeRegion, setActiveRegion] = useState("전체");
  const originRef = useRef<HTMLDivElement>(null);

  const currentOrigin = useMemo(
    () => origins.find((o) => o.code === selectedOrigin) || origins[0],
    [origins, selectedOrigin]
  );
  const currentDest = useMemo(
    () => destinations.find((d) => d.id === selectedDest) || destinations[0],
    [destinations, selectedDest]
  );

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (originRef.current && !originRef.current.contains(e.target as Node)) {
        setOriginMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDestModalOpen(false);
        setOriginMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const filteredDestinations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return destinations.filter((d) => {
      if (activeRegion === "즐겨찾기" && !favorites.includes(d.id)) return false;
      if (
        activeRegion !== "전체" &&
        activeRegion !== "즐겨찾기" &&
        d.region !== activeRegion
      ) {
        return false;
      }
      if (!q) return true;
      return (
        d.country_name_ko.toLowerCase().includes(q) ||
        d.country_name_en.toLowerCase().includes(q) ||
        d.city_name_ko.toLowerCase().includes(q) ||
        d.city_name_en.toLowerCase().includes(q) ||
        d.region.toLowerCase().includes(q)
      );
    });
  }, [destinations, query, activeRegion, favorites]);

  const quickDestinations = useMemo(() => {
    const favs = destinations.filter((d) => favorites.includes(d.id));
    const pops = destinations.filter((d) => d.popular && !favorites.includes(d.id));
    return [...favs, ...pops].slice(0, 10);
  }, [destinations, favorites]);

  const isFav = currentDest ? favorites.includes(currentDest.id) : false;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {/* Top row */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            {/* Brand */}
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                <Globe2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-base font-bold tracking-tight text-slate-900">
                    Trip Briefing
                  </span>
                  <span className="hidden rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 sm:inline">
                    wingcraft.co
                  </span>
                </div>
                <p className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  <span>{scheduleLabel}</span>
                  <span className="hidden sm:inline">· 최근 {formatSyncTimeKst(lastSyncAt)}</span>
                </p>
              </div>
            </div>

            {/* Origin -> Destination Pill */}
            <div className="flex w-full items-center gap-2 sm:w-auto">
              {/* Origin dropdown */}
              <div className="relative" ref={originRef}>
                <button
                  type="button"
                  onClick={() => setOriginMenuOpen((v) => !v)}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
                  title="내 나라 (출발국) 변경"
                >
                  <span className="text-base leading-none">{currentOrigin?.flag}</span>
                  <span className="max-w-[78px] truncate sm:max-w-none">
                    {currentOrigin?.name_ko || "대한민국"}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {originMenuOpen && (
                  <div className="absolute left-0 top-full z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
                      원래 소속 나라 (시차·환율 기준)
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {origins.map((o) => {
                        const active = o.code === selectedOrigin;
                        return (
                          <button
                            key={o.code}
                            type="button"
                            onClick={() => {
                              onSelectOrigin(o.code);
                              setOriginMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm transition ${
                              active
                                ? "bg-slate-900 font-semibold text-white"
                                : "text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className="text-base">{o.flag}</span>
                              <span>{o.name_ko}</span>
                            </span>
                            <span
                              className={`text-xs ${
                                active ? "text-slate-300" : "text-slate-400"
                              }`}
                            >
                              {o.currency_code}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />

              {/* Destination trigger */}
              <button
                type="button"
                onClick={() => setDestModalOpen(true)}
                className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-slate-900/15 bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 sm:flex-initial sm:min-w-[195px]"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="text-base leading-none">{currentDest?.flag}</span>
                  <span className="truncate">
                    {currentDest?.country_name_ko} · {currentDest?.city_name_ko}
                  </span>
                </span>
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              </button>

              {/* Favorite toggle */}
              {currentDest && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(currentDest.id)}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                    isFav
                      ? "border-amber-200 bg-amber-50 text-amber-500"
                      : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600"
                  }`}
                  title={isFav ? "즐겨찾기 해제" : "이 여행지 즐겨찾기"}
                  aria-label="즐겨찾기 토글"
                >
                  <Star className={`h-4 w-4 ${isFav ? "fill-amber-400" : ""}`} />
                </button>
              )}
            </div>
          </div>

          {/* Quick destination chips */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-3">
            {quickDestinations.map((d) => {
              const active = d.id === selectedDest;
              const fav = favorites.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDest(d.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-sky-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                  }`}
                >
                  {fav && (
                    <Star
                      className={`h-3 w-3 ${
                        active ? "fill-amber-300 text-amber-300" : "fill-amber-400 text-amber-400"
                      }`}
                    />
                  )}
                  <span>{d.flag}</span>
                  <span>{d.city_name_ko}</span>
                  {d.temp !== null && (
                    <span
                      className={`tabular-nums ${
                        active ? "text-sky-100" : "text-slate-400"
                      }`}
                    >
                      {Math.round(d.temp)}°
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setDestModalOpen(true)}
              className="flex shrink-0 items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-medium text-slate-500 transition hover:border-slate-400 hover:text-slate-700"
            >
              <MapPin className="h-3 w-3" />
              전체 {destinations.length}개 도시
            </button>
          </div>
        </div>
      </header>

      {/* Destination Picker Modal */}
      {destModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setDestModalOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">어디로 떠나시나요?</h2>
                <p className="text-xs text-slate-500">
                  선택한 여행지는 브라우저에 자동 저장되어 다음 방문 시 바로 열립니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDestModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Search & Region Tabs */}
            <div className="space-y-3 border-b border-slate-100 px-5 py-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="나라 또는 도시 검색 (예: 도쿄, 발리, 파리, 뉴욕...)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                {REGIONS.map((region) => (
                  <button
                    key={region}
                    type="button"
                    onClick={() => setActiveRegion(region)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      activeRegion === region
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {region}
                    {region === "즐겨찾기" && favorites.length > 0 ? ` (${favorites.length})` : ""}
                  </button>
                ))}
              </div>
            </div>

            {/* Destination Grid */}
            <div className="grid grid-cols-1 gap-2 overflow-y-auto p-4 sm:grid-cols-2">
              {filteredDestinations.length === 0 ? (
                <div className="col-span-full py-12 text-center text-sm text-slate-400">
                  검색 결과가 없습니다.
                </div>
              ) : (
                filteredDestinations.map((d) => {
                  const active = d.id === selectedDest;
                  const fav = favorites.includes(d.id);
                  const wMeta = getWeatherMeta(d.weather_code);
                  return (
                    <div
                      key={d.id}
                      onClick={() => {
                        onSelectDest(d.id);
                        setDestModalOpen(false);
                        setQuery("");
                      }}
                      className={`group flex cursor-pointer items-center justify-between rounded-2xl border p-3.5 transition ${
                        active
                          ? "border-sky-500 bg-sky-50/70"
                          : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-2xl leading-none">{d.flag}</span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-slate-900">
                              {d.city_name_ko}
                            </span>
                            <span className="text-xs text-slate-400">{d.country_name_ko}</span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                            <span>{d.region}</span>
                            <span>·</span>
                            <span>{d.currency_code}</span>
                            <span>{d.safety_label}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {d.temp !== null && (
                          <div className="text-right">
                            <span className="text-sm font-semibold tabular-nums text-slate-800">
                              {wMeta.emoji} {Math.round(d.temp)}°
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(d.id);
                          }}
                          className="rounded-lg p-1 text-slate-300 hover:bg-slate-200/60 hover:text-amber-500"
                          title="즐겨찾기"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              fav ? "fill-amber-400 text-amber-400" : ""
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
