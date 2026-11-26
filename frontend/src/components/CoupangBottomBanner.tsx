import type { CoupangBannerConfig } from "../types";

interface Props {
  banner?: CoupangBannerConfig;
  disclosure?: string;
}

export function CoupangBottomBanner({ banner, disclosure }: Props) {
  if (!banner?.enabled || !banner.src) return null;

  return (
    <section
      aria-label="쿠팡 파트너스 추천 배너"
      className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">
          추천 여행 · 쇼핑 아이템
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
          쿠팡 파트너스
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl bg-slate-50/50">
        <iframe
          src={banner.src}
          title="쿠팡 파트너스 추천 상품 배너"
          width="100%"
          height={banner.height || 140}
          frameBorder={0}
          scrolling="no"
          referrerPolicy="unsafe-url"
          className="block w-full"
        />
      </div>

      {disclosure && (
        <p className="mt-3 text-center text-[11px] text-slate-500">
          {disclosure}
        </p>
      )}
    </section>
  );
}
