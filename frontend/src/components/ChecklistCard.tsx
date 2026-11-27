import { useEffect, useState } from "react";
import { Check, CheckSquare, Plus, RotateCcw } from "lucide-react";
import type { DestinationDetail, TripBriefingResponse } from "../types";

interface Props {
  destination: DestinationDetail;
  pinFit: TripBriefingResponse['pin_fit'];
  electricalFit: TripBriefingResponse['electrical_fit'];
}

interface CheckItem {
  id: string;
  label: string;
  checked: boolean;
}

function buildDefaultChecklist(dest: DestinationDetail, pinFit: Props["pinFit"], electricalFit: Props["electricalFit"]): CheckItem[] {
  const base: CheckItem[] = [
    { id: "passport", label: "여권 잔여 유효기간과 입국 조건 확인", checked: false },
    { id: "esim", label: "현지 eSIM / 유심 또는 로밍 준비", checked: false },
    { id: "card", label: "트래블카드 충전 & 소액 현지 현금", checked: false },
    { id: "insurance", label: "해외여행자보험 가입 완료", checked: false },
    { id: "entry", label: `${dest.entry_link_label || "입국 서류"} 사전 확인`, checked: false },
  ];
  if (pinFit !== "compatible") {
    base.push({
      id: "adapter",
      label: pinFit === "partial" ? "숙소 콘센트와 내 플러그 비교" : `${dest.plug_types.join("/")} 타입 핀 어댑터 챙기기`,
      checked: false,
    });
  }
  if (electricalFit !== "compatible") {
    base.push({id: "voltage", label: `기기 입력 전압·주파수와 ${dest.voltage} 대조`, checked: false});
  }
  if (dest.gear_tags.includes("water_filter")) {
    base.push({ id: "filter", label: "여행용 샤워기 필터 & 상비약", checked: false });
  }
  if (dest.gear_tags.includes("pickpocket")) {
    base.push({ id: "strap", label: "스마트폰 스트랩 & 도난방지 가방", checked: false });
  }
  base.push({ id: "powerbank", label: "보조배터리 기내 수하물로 챙기기", checked: false });
  return base;
}

export function ChecklistCard({ destination, pinFit, electricalFit }: Props) {
  const storageKey = `wingcraft_trip_checklist_${destination.id}`;
  const [items, setItems] = useState<CheckItem[]>([]);
  const [newText, setNewText] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const previous: CheckItem[] = JSON.parse(saved);
        const defaults = buildDefaultChecklist(destination, pinFit, electricalFit);
        setItems([...defaults.map(it => ({...it, checked: previous.some(old => old.id === it.id && old.label === it.label && old.checked)})),
          ...previous.filter(it => it.id.startsWith("custom-"))]);
        return;
      }
    } catch {
      // ignore storage read error
    }
    setItems(buildDefaultChecklist(destination, pinFit, electricalFit));
  }, [storageKey, destination.id, pinFit, electricalFit]);

  const persist = (next: CheckItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const toggle = (id: string) => {
    persist(items.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it)));
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newText.trim();
    if (!label) return;
    persist([...items, { id: `custom-${Date.now()}`, label, checked: false }]);
    setNewText("");
  };

  const reset = () => {
    persist(buildDefaultChecklist(destination, pinFit, electricalFit));
  };

  const doneCount = items.filter((i) => i.checked).length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  return (
    <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <CheckSquare className="h-4 w-4 text-sky-600" />
            <span>{destination.city_name_ko} 출국 체크리스트</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold tabular-nums text-sky-700">
              {doneCount}/{items.length} ({pct}%)
            </span>
            <button
              type="button"
              onClick={reset}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              title="체크리스트 초기화"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-sky-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Items */}
        <ul className="mt-4 space-y-1.5">
          {items.map((it) => (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => toggle(it.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition ${
                  it.checked
                    ? "bg-slate-50 text-slate-400 line-through"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition ${
                    it.checked
                      ? "border-sky-600 bg-sky-600 text-white"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  {it.checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span className="font-medium">{it.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Add item form */}
      <form onSubmit={addItem} className="mt-4 flex gap-2 border-t border-slate-100 pt-3.5">
        <input
          type="text"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="직접 준비물 추가 (예: 선글라스, 렌즈액)"
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          추가
        </button>
      </form>
    </section>
  );
}
