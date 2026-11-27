import {
  BatteryCharging,
  Droplets,
  ExternalLink,
  Luggage,
  Plane,
  Plug,
  Scale,
  Shield,
  ShoppingBag,
  Umbrella,
  Waves,
} from "lucide-react";
import type { DestinationDetail, GearItem } from "../types";

interface Props {
  destination: DestinationDetail;
  items: GearItem[];
  disclosure: string;
}

function GearIcon({ name }: { name: string }) {
  const cls = "h-4 w-4";
  switch (name) {
    case "plug":
      return <Plug className={cls} />;
    case "droplets":
      return <Droplets className={cls} />;
    case "shield":
      return <Shield className={cls} />;
    case "scale":
      return <Scale className={cls} />;
    case "battery":
      return <BatteryCharging className={cls} />;
    case "umbrella":
      return <Umbrella className={cls} />;
    case "plane":
      return <Plane className={cls} />;
    case "waves":
      return <Waves className={cls} />;
    default:
      return <Luggage className={cls} />;
  }
}

export function TravelGearCard({ destination, items, disclosure }: Props) {
  if (!items || items.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <ShoppingBag className="h-4 w-4 text-rose-500" />
            <span>{destination.city_name_ko} 맞춤 출국 준비물 추천</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            플러그 규격과 날씨·여행 특성을 참고한 준비물입니다. 핀 어댑터는 전압을 바꾸지 않습니다.
          </p>
        </div>
        <span className="rounded-full bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-600">
          쿠팡 로켓배송 추천
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 transition hover:-translate-y-0.5 hover:border-sky-300 hover:bg-white hover:shadow-md"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-2xs">
                  <GearIcon name={item.icon} />
                  {item.tag_label}
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  {item.price_hint}
                </span>
              </div>
              <h3 className="mt-3 text-sm font-bold text-slate-900 group-hover:text-sky-700">
                {item.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {item.reason}
              </p>
            </div>
            <div className="mt-3.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-600 group-hover:text-sky-700">
              <span>쿠팡에서 최저가 보기</span>
              <ExternalLink className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
            </div>
          </a>
        ))}
      </div>

      {disclosure && (
        <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2 text-[11px] text-slate-500">
          ※ {disclosure}
        </p>
      )}
    </section>
  );
}
