export const MODULES = {
  clock: "두 도시 시계",
  weather: "날씨와 7일 예보",
  currency: "환율 계산기",
  entry_safety: "입국 조건과 여행경보",
  holidays: "다가오는 현지 공휴일",
  living: "전압, 플러그와 생활",
  packing: "출국 체크리스트",
  guide: "공항 이동과 체감 물가",
} as const;

export type ModuleId = keyof typeof MODULES;
export type ModuleLayout = { order: ModuleId[]; hidden: ModuleId[] };
export const LAYOUT_KEY = "wingcraft_trip_layout_v1";
export const DEFAULT_ORDER = Object.keys(MODULES) as ModuleId[];
export const PRESETS: {name: string; order: ModuleId[]}[] = [
  {name: "기본 추천", order: DEFAULT_ORDER},
  {name: "출국 준비", order: ["entry_safety", "weather", "clock", "currency", "holidays", "living", "packing", "guide"]},
  {name: "현지 여행", order: ["clock", "currency", "weather", "holidays", "entry_safety", "living", "packing", "guide"]},
];

const validIds = (value: unknown): ModuleId[] => Array.isArray(value)
  ? [...new Set(value.filter((id): id is ModuleId => typeof id === "string" && Object.hasOwn(MODULES, id)))] : [];

function normalize(value: unknown): ModuleLayout {
  const saved = value && typeof value === "object" ? value as Partial<ModuleLayout> : {};
  const order = [...new Set([...validIds(saved.order), ...DEFAULT_ORDER])];
  const hidden = validIds(saved.hidden);
  return {order, hidden: hidden.length < order.length ? hidden : hidden.filter(id => id !== order[0])};
}

let sessionLayout: ModuleLayout | undefined;
export function readLayout(): ModuleLayout {
  if (sessionLayout) return sessionLayout;
  try { return normalize(JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "null")); }
  catch { return normalize(null); }
}
export function saveLayout(layout: ModuleLayout) {
  const next = normalize(layout);
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(next)); sessionLayout = undefined; }
  catch { sessionLayout = next; }
  return next;
}

export function moveModule(order: ModuleId[], source: ModuleId, index: number) {
  if (index < 0 || index >= order.length || order[index] === source) return order;
  const next = order.filter(id => id !== source);
  next.splice(index, 0, source);
  return next;
}
