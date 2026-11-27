import {
  CalendarDays,
  CreditCard,
  Droplet,
  ExternalLink,
  Plane,
  PlugZap,
  Stamp,
} from "lucide-react";
import type { DestinationDetail, OriginCountry, PublicHoliday, TripBriefingResponse } from "../types";

interface Props {
  origin: OriginCountry;
  destination: DestinationDetail;
  pinFit: TripBriefingResponse['pin_fit'];
  electricalFit: TripBriefingResponse['electrical_fit'];
  flight: string | null;
  holidayState: TripBriefingResponse['holidays_state'];
  holidays: PublicHoliday[];
}

export function PracticalInfoGrid({
  origin,
  destination,
  pinFit, electricalFit, flight, holidayState,
  holidays,
}: Props) {
  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      {/* Voltage & Plug */}
      <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <PlugZap className="h-4 w-4 text-amber-500" />
              전압 & 플러그
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                pinFit === "compatible"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {{compatible: "핀 규격 일치", partial: "콘센트별 핀 확인", adapter_needed: "핀 어댑터 필요"}[pinFit]}
            </span>
          </div>
          <div className="mt-3 text-lg font-bold text-slate-900">
            {destination.voltage}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {destination.plug_types.map((t) => (
              <span
                key={t}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700"
              >
                {t} 타입
              </span>
            ))}
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
            {{compatible: "정격 전압이 같습니다.", voltage_mismatch: "출발지와 전압대가 다릅니다. 단일 전압 기기를 바로 연결하지 마세요.", check_label: "기기의 입력 전압 범위를 확인하세요."}[electricalFit]}
            {" "}핀 어댑터는 변압기가 아닙니다. 사용 전 기기의 허용 전압·주파수를 확인하세요.
          </p>
        </div>
        <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
          {origin.name_ko} 기준 ({origin.voltage}V · {origin.plug_types.join("/")}) 비교 결과
        </p>
      </div>

      {/* Visa & Entry */}
      <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Stamp className="h-4 w-4 text-indigo-500" />
            <span>비자 & 입국 준비</span>
          </div>
          <p className="mt-3 text-sm font-semibold leading-snug text-slate-900">
            {destination.entry_requirements.verified_at ? "한국 일반여권 단기 관광 기준 · " : "미검수 참고 정보 · "}{destination.visa_summary}
          </p>
          {destination.entry_requirements.verified_at && <div className="mt-2 text-xs text-slate-600">
            검수 {destination.entry_requirements.verified_at} · 공식 근거:
            {destination.entry_requirements.official_sources.map((url, i) => <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="ml-1 underline">{i+1}. {new URL(url).hostname}</a>)}
          </div>}
          <div className="mt-3 space-y-1.5 text-xs text-slate-500">
            <div className="flex items-center gap-1.5">
              <Plane className="h-3.5 w-3.5 text-slate-400" />
              {flight ? <span>한국 출발 소요 참고: <strong className="text-slate-700">{flight}</strong></span> : <span>선택 출발지의 직항 정보 미제공</span>}
            </div>
            <div>
              추천 시즌: <strong className="text-slate-700">{destination.best_season}</strong>
            </div>
            <div>
              현지 언어: <strong className="text-slate-700">{destination.language}</strong>
            </div>
          </div>
        </div>
        {destination.entry_link_url && (
          <a
            href={destination.entry_link_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
          >
            <span>{destination.entry_link_label} 바로가기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {/* Water, Tip & Payment */}
      <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <CreditCard className="h-4 w-4 text-sky-600" />
            <span>현지 생활 팁</span>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
              <Droplet className="h-3 w-3 text-sky-500" />
              수돗물 음용
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-700">
              {destination.tap_water}
            </p>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-slate-400">팁 문화</div>
            <p className="mt-0.5 text-xs font-medium text-slate-700">
              {destination.tip_culture}
            </p>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-slate-400">결제 · 환전 팁</div>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              {destination.payment_tip}
            </p>
          </div>
        </div>
      </div>

      {/* Upcoming Public Holidays */}
      <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <CalendarDays className="h-4 w-4 text-rose-500" />
              다가오는 현지 공휴일
            </span>
          </div>

          {holidays.length === 0 ? (
            <p className="mt-4 text-xs leading-relaxed text-slate-400">
              {{confirmed_empty: "조회 기간에 등록된 공휴일이 없습니다.", unsupported: "이 국가·지역의 공휴일 피드는 지원되지 않습니다.", unavailable: "공휴일 데이터를 확인할 수 없습니다.", has_events: "공휴일 목록을 확인하세요."}[holidayState]}
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {holidays.slice(0, 4).map((h, i) => (
                <li
                  key={`${h.date}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-800">
                      {h.localName || h.name}
                    </div>
                    {h.name && h.name !== h.localName && (
                      <div className="truncate text-[10px] text-slate-400">{h.name}</div>
                    )}
                  </div>
                  <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-rose-600 shadow-2xs">
                    {h.date.slice(5)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-3 text-[11px] text-slate-400">
          공휴일에는 상점 휴무·관광지 혼잡 여부를 미리 확인하세요.
        </p>
      </div>
    </section>
  );
}
