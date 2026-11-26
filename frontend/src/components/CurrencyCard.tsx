import { useEffect, useState } from "react";
import { ArrowLeftRight, Coins } from "lucide-react";
import type { FxInfo } from "../types";

interface Props {
  fx: FxInfo | null;
}

function formatNumber(val: number): string {
  if (!Number.isFinite(val)) return "0";
  if (val >= 100) return Math.round(val).toLocaleString("ko-KR");
  return val.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

export function CurrencyCard({ fx }: Props) {
  const [destAmount, setDestAmount] = useState<string>("100");
  const [originAmount, setOriginAmount] = useState<string>("");

  useEffect(() => {
    if (!fx) return;
    const defaultVal = fx.unit === 1000 ? 100000 : fx.unit === 100 ? 10000 : 100;
    setDestAmount(String(defaultVal));
    setOriginAmount(formatNumber(defaultVal * fx.one_dest_in_origin));
  }, [fx?.dest_currency, fx?.origin_currency, fx?.unit]);

  if (!fx) {
    return (
      <section className="flex flex-col justify-center rounded-3xl border border-slate-200/80 bg-white p-6 text-center shadow-xs">
        <p className="text-sm text-slate-500">환율 데이터를 불러오는 중입니다...</p>
      </section>
    );
  }

  const sameCurrency = fx.origin_currency === fx.dest_currency;

  const handleDestChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    setDestAmount(cleaned);
    const num = parseFloat(cleaned);
    if (Number.isFinite(num)) {
      setOriginAmount(formatNumber(num * fx.one_dest_in_origin));
    } else {
      setOriginAmount("");
    }
  };

  const handleOriginChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    setOriginAmount(cleaned);
    const num = parseFloat(cleaned);
    if (Number.isFinite(num)) {
      setDestAmount(formatNumber(num * fx.one_origin_in_dest).replace(/,/g, ""));
    } else {
      setDestAmount("");
    }
  };

  const presets =
    fx.unit === 1000
      ? [50000, 100000, 500000, 1000000]
      : fx.unit === 100
      ? [1000, 3000, 5000, 10000]
      : [10, 50, 100, 300];

  return (
    <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Coins className="h-4 w-4 text-emerald-600" />
            <span>오늘의 환율 & 빠른 계산기</span>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            매일 오전 DB 갱신
          </span>
        </div>

        {/* Main rate */}
        <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3.5">
          <div className="text-xs text-slate-500">기준 환율</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-lg font-bold text-slate-700">
              {fx.unit.toLocaleString("ko-KR")} {fx.dest_currency}
            </span>
            <span className="text-slate-400">=</span>
            <span className="text-2xl font-extrabold text-slate-900">
              {formatNumber(fx.unit_in_origin)} {fx.origin_currency}
            </span>
          </div>
        </div>

        {/* Interactive two-way calculator */}
        {sameCurrency ? (
          <div className="mt-4 rounded-2xl border border-slate-100 p-4 text-center text-xs text-slate-500">
            출발국과 여행지가 동일한 통화({fx.dest_currency})를 사용합니다.
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 focus-within:border-sky-500">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>현지 금액 ({fx.dest_name_ko})</span>
                <span className="font-bold text-slate-600">{fx.dest_currency}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-400">{fx.dest_symbol}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={destAmount}
                  onChange={(e) => handleDestChange(e.target.value)}
                  className="w-full bg-transparent text-lg font-bold tabular-nums text-slate-900 focus:outline-none"
                  placeholder="0"
                />
              </div>
            </div>

            <div className="flex justify-center">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <ArrowLeftRight className="h-3 w-3 rotate-90" />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 focus-within:border-sky-500 focus-within:bg-white">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>내 나라 금액 ({fx.origin_name_ko})</span>
                <span className="font-bold text-slate-600">{fx.origin_currency}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-400">{fx.origin_symbol}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={originAmount}
                  onChange={(e) => handleOriginChange(e.target.value)}
                  className="w-full bg-transparent text-lg font-bold tabular-nums text-sky-700 focus:outline-none"
                  placeholder="0"
                />
              </div>
            </div>

            {/* Quick preset pills */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {presets.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleDestChange(String(val))}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-600 transition hover:bg-slate-200"
                >
                  {fx.dest_symbol}
                  {val.toLocaleString("ko-KR")}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <p className="mt-4 text-[11px] text-slate-400">
        * 참고용 매매기준 환율이며 실제 카드·환전소 수수료와 소폭 차이가 있을 수 있습니다.
      </p>
    </section>
  );
}
