import { useEffect } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import type { TravelPartner } from "../types";

interface Props {
  partners: TravelPartner[];
  adsenseClient?: string;
  adsenseSlot?: string;
}

const ACCENT_MAP: Record<string, { badge: string; border: string; cta: string }> = {
  sky: {
    badge: "bg-sky-50 text-sky-700",
    border: "hover:border-sky-300",
    cta: "text-sky-600",
  },
  emerald: {
    badge: "bg-emerald-50 text-emerald-700",
    border: "hover:border-emerald-300",
    cta: "text-emerald-600",
  },
  amber: {
    badge: "bg-amber-50 text-amber-700",
    border: "hover:border-amber-300",
    cta: "text-amber-600",
  },
};

export function AdSlotCard({ partners, adsenseClient, adsenseSlot }: Props) {
  useEffect(() => {
    if (!adsenseClient || !adsenseSlot) return;
    const existing = document.querySelector(
      `script[src*="adsbygoogle.js?client=${adsenseClient}"]`
    );
    if (!existing) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
    try {
      // @ts-expect-error adsbygoogle global
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // ignore before script load
    }
  }, [adsenseClient, adsenseSlot]);

  return (
    <section className="space-y-4">
      {/* Native Travel Partner Cards */}
      {partners && partners.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {partners.map((p) => {
            const theme = ACCENT_MAP[p.accent] || ACCENT_MAP.sky;
            return (
              <a
                key={p.id}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className={`group flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${theme.border}`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${theme.badge}`}
                    >
                      <Sparkles className="h-3 w-3" />
                      {p.badge}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">AD · 제휴</span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{p.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {p.description}
                  </p>
                </div>
                <div
                  className={`mt-4 inline-flex items-center gap-1 text-xs font-bold ${theme.cta}`}
                >
                  <span>{p.cta}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </a>
            );
          })}
        </div>
      )}

      {/* Optional Google AdSense Responsive Unit (only renders when configured) */}
      {adsenseClient && adsenseSlot && (
        <div className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white p-3 text-center">
          <div className="mb-1 text-[10px] text-slate-400">SPONSORED</div>
          <ins
            className="adsbygoogle block"
            style={{ display: "block" }}
            data-ad-client={adsenseClient}
            data-ad-slot={adsenseSlot}
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        </div>
      )}
    </section>
  );
}
