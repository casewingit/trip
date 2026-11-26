import { useEffect, useState } from "react";
import { Clock3, Moon, Sun } from "lucide-react";
import type { DestinationDetail, OriginCountry } from "../types";
import {
  formatDiffLabel,
  formatTimeInZone,
  getTimeDiffHours,
} from "../utils/time";

interface Props {
  origin: OriginCountry;
  destination: DestinationDetail;
}

export function ClockCompareCard({ origin, destination }: Props) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const destTime = formatTimeInZone(destination.timezone, now);
  const originTime = formatTimeInZone(origin.timezone, now);
  const diffHours = getTimeDiffHours(origin.timezone, destination.timezone, now);
  const diffLabel = formatDiffLabel(diffHours, origin.name_ko);

  // Determine whether it's a comfortable time to contact home (08:00 ~ 22:00)
  const originAwake = originTime.hour24 >= 8 && originTime.hour24 < 23;

  // 8 sample slots for visual 24h comparison (every 3 hours in destination time)
  const slotHours = [0, 3, 6, 9, 12, 15, 18, 21];

  return (
    <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
      {/* Top header */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Clock3 className="h-4 w-4 text-sky-600" />
            <span>현지 시각 & 시차 비교</span>
          </div>
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            {diffLabel}
          </span>
        </div>

        {/* Main dual clocks */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Destination clock */}
          <div className="rounded-2xl bg-slate-900 p-4 text-white">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <span>{destination.flag}</span>
                <span>
                  {destination.city_name_ko} (여행지)
                </span>
              </span>
              {destTime.isNight ? (
                <Moon className="h-3.5 w-3.5 text-indigo-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              )}
            </div>
            <div className="mt-2 flex items-baseline gap-1 tabular-nums">
              <span className="text-4xl font-bold tracking-tight">{destTime.time}</span>
              <span className="text-sm font-medium text-slate-400">:{destTime.seconds}</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">{destTime.dateStr}</p>
          </div>

          {/* Origin clock */}
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <span>{origin.flag}</span>
                <span>
                  {origin.name_ko} · {origin.city_ko}
                </span>
              </span>
              {originTime.isNight ? (
                <Moon className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              )}
            </div>
            <div className="mt-2 flex items-baseline gap-1 tabular-nums text-slate-900">
              <span className="text-4xl font-bold tracking-tight">{originTime.time}</span>
              <span className="text-sm font-medium text-slate-400">:{originTime.seconds}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
              <span>{originTime.dateStr}</span>
              <span
                className={`font-medium ${
                  originAwake ? "text-emerald-600" : "text-slate-400"
                }`}
              >
                {originAwake ? "연락 가능 시간" : "취침 시간대"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 24h quick reference strip */}
      <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
        <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
          <span>시간대 빠른 비교 ({destination.city_name_ko} 기준 → {origin.city_ko})</span>
          <span className="text-slate-400">서머타임 자동 반영</span>
        </div>
        <div className="grid grid-cols-8 gap-1 text-center tabular-nums">
          {slotHours.map((h) => {
            const originMapped = ((h - Math.round(diffHours)) % 24 + 24) % 24;
            const isNowBucket = Math.floor(destTime.hour24 / 3) * 3 === h;
            const isDay = h >= 6 && h < 21;
            return (
              <div
                key={h}
                className={`rounded-xl py-1.5 transition ${
                  isNowBucket
                    ? "bg-sky-600 text-white shadow-xs"
                    : isDay
                    ? "bg-white text-slate-700"
                    : "bg-slate-200/60 text-slate-500"
                }`}
              >
                <div className="text-[11px] font-bold">{String(h).padStart(2, "0")}시</div>
                <div
                  className={`mt-0.5 text-[10px] ${
                    isNowBucket ? "text-sky-100" : "text-slate-400"
                  }`}
                >
                  {String(originMapped).padStart(2, "0")}시
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
