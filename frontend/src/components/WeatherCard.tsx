import { CloudRain, Droplets, Shirt, Sunrise, Sunset, Wind } from "lucide-react";
import type { DestinationDetail, WeatherSnapshot } from "../types";
import {
  formatShortWeekday,
  getAqiMeta,
  getOutfitTip,
  getWeatherMeta,
} from "../utils/time";

interface Props {
  destination: DestinationDetail;
  weather: WeatherSnapshot | null;
}

export function WeatherCard({ destination, weather }: Props) {
  if (!weather) {
    return (
      <section className="flex flex-col justify-center rounded-3xl border border-slate-200/80 bg-white p-6 text-center shadow-xs">
        <p className="text-sm font-medium text-slate-500">
          {destination.city_name_ko} 날씨 데이터를 수집하는 중입니다...
        </p>
        <p className="mt-1 text-xs text-slate-400">잠시 후 새로고침하시면 반영됩니다.</p>
      </section>
    );
  }

  const curr = weather.current || {};
  const today = weather.daily?.[0];
  const meta = getWeatherMeta(curr.weather_code);
  const aqi = getAqiMeta(weather.aqi?.us_aqi);
  const outfit = getOutfitTip(
    curr.temperature_2m,
    today?.temp_min,
    today?.temp_max,
    today?.precip_prob
  );

  const sunriseStr = today?.sunrise ? today.sunrise.slice(11, 16) : "--:--";
  const sunsetStr = today?.sunset ? today.sunset.slice(11, 16) : "--:--";

  return (
    <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
      {/* Header */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <span className="text-base leading-none">{meta.emoji}</span>
            <span>{destination.city_name_ko} 날씨 & 7일 예보</span>
          </div>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${aqi.badgeClass}`}>
            {aqi.label}
          </span>
        </div>

        {/* Main temp row */}
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="text-5xl leading-none">{meta.emoji}</div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-bold tracking-tight tabular-nums text-slate-900">
                  {curr.temperature_2m !== undefined ? `${Math.round(curr.temperature_2m)}°` : "--"}
                </span>
                <span className="text-sm font-semibold text-slate-600">{meta.label}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>
                  체감{" "}
                  <strong className="text-slate-700">
                    {curr.apparent_temperature !== undefined
                      ? `${Math.round(curr.apparent_temperature)}°`
                      : "--"}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  최저{" "}
                  <strong className="text-sky-600">
                    {today?.temp_min != null ? `${Math.round(today.temp_min)}°` : "--"}
                  </strong>{" "}
                  / 최고{" "}
                  <strong className="text-rose-500">
                    {today?.temp_max != null ? `${Math.round(today.temp_max)}°` : "--"}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Mini metrics */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-500 tabular-nums">
            <div className="flex items-center gap-1.5">
              <Droplets className="h-3.5 w-3.5 text-sky-500" />
              <span>습도 {curr.relative_humidity_2m ?? "--"}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Wind className="h-3.5 w-3.5 text-slate-400" />
              <span>바람 {curr.wind_speed_10m != null ? `${Math.round(curr.wind_speed_10m)}km/h` : "--"}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Sunrise className="h-3.5 w-3.5 text-amber-500" />
              <span>일출 {sunriseStr}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Sunset className="h-3.5 w-3.5 text-orange-400" />
              <span>일몰 {sunsetStr}</span>
            </div>
          </div>
        </div>

        {/* Smart Outfit Recommendation */}
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-sky-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-sky-900">
          <Shirt className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <span>
            <strong className="font-semibold">오늘의 옷차림:</strong> {outfit}
          </span>
        </div>
      </div>

      {/* 7-day forecast strip */}
      <div className="mt-4 grid grid-cols-7 gap-1.5 pt-2">
        {(weather.daily || []).slice(0, 7).map((day, idx) => {
          const dMeta = getWeatherMeta(day.weather_code);
          const { md, day: wd } = formatShortWeekday(day.date);
          return (
            <div
              key={day.date}
              className={`flex flex-col items-center rounded-2xl px-1 py-2 text-center transition ${
                idx === 0 ? "bg-slate-900 text-white" : "bg-slate-50 text-slate-700"
              }`}
            >
              <span
                className={`text-[11px] font-semibold ${
                  idx === 0 ? "text-sky-300" : "text-slate-500"
                }`}
              >
                {idx === 0 ? "오늘" : wd}
              </span>
              <span
                className={`text-[10px] tabular-nums ${
                  idx === 0 ? "text-slate-400" : "text-slate-400"
                }`}
              >
                {md}
              </span>
              <span className="my-1 text-lg leading-none">{dMeta.emoji}</span>
              <div className="text-[11px] font-bold tabular-nums">
                {day.temp_max != null ? `${Math.round(day.temp_max)}°` : "-"}
              </div>
              <div
                className={`text-[10px] tabular-nums ${
                  idx === 0 ? "text-slate-400" : "text-slate-400"
                }`}
              >
                {day.temp_min != null ? `${Math.round(day.temp_min)}°` : "-"}
              </div>
              {day.precip_prob != null && day.precip_prob >= 20 ? (
                <div
                  className={`mt-0.5 flex items-center gap-0.5 text-[9px] tabular-nums ${
                    idx === 0 ? "text-sky-300" : "text-sky-600"
                  }`}
                >
                  <CloudRain className="h-2.5 w-2.5" />
                  {day.precip_prob}%
                </div>
              ) : (
                <div className="mt-0.5 h-3" />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
