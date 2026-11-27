import { AlertTriangle, ExternalLink, PhoneCall, ShieldAlert, ShieldCheck } from "lucide-react";
import type { DestinationDetail, TravelAdvisory } from "../types";

interface Props {
  destination: DestinationDetail;
  advisory: TravelAdvisory | null;
}

function getLevelStyle(level: number | null) {
  switch (level) {
    case null:
      return {
        badge: "bg-slate-50 text-slate-700 border-slate-200",
        dot: "bg-slate-400",
        Icon: AlertTriangle,
      };
    case 1:
      return {
        badge: "bg-sky-50 text-sky-700 border-sky-200",
        dot: "bg-sky-500",
        Icon: ShieldCheck,
      };
    case 2:
      return {
        badge: "bg-amber-50 text-amber-800 border-amber-200",
        dot: "bg-amber-500",
        Icon: AlertTriangle,
      };
    default:
      return {
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        dot: "bg-rose-500",
        Icon: ShieldAlert,
      };
  }
}

function formatUsLevelKo(level: number | null): string {
  switch (level) {
    case 1:
      return "Level 1 · 일반 주의";
    case 2:
      return "Level 2 · 주의 강화";
    case 3:
      return "Level 3 · 여행 재고";
    case 4:
      return "Level 4 · 여행 금지";
    default:
      return "글로벌 안전 경보 확인";
  }
}

export function SafetyCard({ destination, advisory }: Props) {
  const effectiveLevel = advisory?.mofa_level ?? null;
  const style = getLevelStyle(effectiveLevel);
  const StatusIcon = style.Icon;

  return (
    <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div>
        {/* Title & Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <StatusIcon className="h-4 w-4 text-slate-700" />
            <span>여행 위험경보 & 안전 브리핑</span>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${style.badge}`}
          >
            <span className={`h-2 w-2 rounded-full ${style.dot}`} />
            {advisory?.mofa_label ?? "공식 경보 확인 필요"}
          </span>
        </div>

        {/* Summary */}
        <p className="mt-3.5 text-sm leading-relaxed text-slate-700">
          {advisory?.mofa_summary}
          {destination.safety_review && <span className="block">원문 검수 {destination.safety_review.verified_at} · {destination.safety_review.summary}</span>}
          <a className="text-sky-700 underline" href={destination.safety_review?.official_sources[0] ?? "https://www.0404.go.kr/ntnSafetyInfo/list"}>외교부 지역별 경보 지도</a>
        </p>

        {advisory && [advisory.mofa_feed, advisory.mofa_special_feed].map((feed, i) => (
          feed.records.length > 0 && <details key={i} className="mt-2 text-xs text-slate-600">
            <summary>{i === 0 ? "일반 경보" : "특별여행주의보"} 자료 · 수집 {feed.last_good_at?.slice(0,10)} UTC {feed.state !== "available" && "(이전 자료)"}</summary>
            <ul>{feed.records.map((r, j) => <li key={j} className="mt-1">
              {r.written_dt} · {r.alarm_lvl && `${r.alarm_lvl}단계 `}{[r.region_ty, r.remark, r.evacuate_region_ty, r.evacuate_rcmnd_remark, r.forbidden_region_ty, r.forbidden_rcmnd_remark].filter(Boolean).join(" · ") || "지역 원문 확인"}
            </li>)}</ul>
          </details>
        ))}
        <p className="mt-3 text-xs font-medium">생활·여행 참고사항 (공식 경보와 별도)</p>
        <ul className="mt-3.5 space-y-2">
          {destination.safety_notes.map((tip, i) => (
            <li
              key={i}
              className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600"
            >
              <span className="mt-0.5 text-amber-500 font-bold">•</span>
              <span>{tip}</span>
            </li>
          ))}
        </ul>

        {/* Daily synced Global Advisory strip */}
        {advisory?.us_state === "not_applicable" && <p className="mt-2 text-xs text-slate-500">미 국무부 해외경보 대상 아님</p>}
        {advisory?.us_level && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/50 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                US State Dept
              </span>
              <span className="font-semibold text-slate-700">
                {formatUsLevelKo(advisory.us_level)} · {advisory.us_updated_at || "발표일 미확인"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {advisory.us_link && (
                <a
                  href={advisory.us_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-sky-600 hover:underline"
                >
                  원문 <ExternalLink className="h-3 w-3" />
                </a>
              )}

            </div>
          </div>
        )}
      </div>

      {/* Emergency numbers */}
      <div className="mt-4 border-t border-slate-100 pt-4">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
          <PhoneCall className="h-3.5 w-3.5" />
          <span>긴급 연락처 (저장해 두면 안심)</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-rose-50/70 px-2 py-2">
            <div className="text-[10px] font-medium text-rose-600">경찰</div>
            <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-900">
              {destination.emergency.police}
            </div>
          </div>
          <div className="rounded-xl bg-sky-50/70 px-2 py-2">
            <div className="text-[10px] font-medium text-sky-700">구급·소방</div>
            <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-900">
              {destination.emergency.ambulance}
            </div>
          </div>
          <div className="rounded-xl bg-slate-100/90 px-2 py-2">
            <div className="text-[10px] font-medium text-slate-500">영사관·대사관</div>
            <div className="mt-0.5 truncate text-[11px] font-bold tabular-nums text-slate-900" title={destination.emergency.embassy}>
              {destination.emergency.embassy}
            </div>
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] text-slate-400">
          24시간 외교부 영사콜센터 <strong className="text-slate-600">+82-2-3210-0404</strong>
        </p>
      </div>
    </section>
  );
}
