export const MODULES = {
  clock: "두 도시 시계",
  currency: "환율 계산기",
  weather: "날씨와 7일 예보",
  entry: "입국 조건",
  holidays: "다가오는 현지 공휴일",
  safety: "여행경보와 긴급 연락처",
  living: "전압, 플러그와 생활",
  packing: "출국 체크리스트",
  guide: "공항 이동과 체감 물가",
  flights: "항공권 가격 추적",
} as const;

export type ModuleId = keyof typeof MODULES;
export type ModuleLayout = { order: ModuleId[]; hidden: ModuleId[] };
export const LAYOUT_KEY = "wingcraft_trip_layout_v1";
export const DEFAULT_ORDER = Object.keys(MODULES) as ModuleId[];
export const PRESETS: {name: string; order: ModuleId[]}[] = [
  {name: "기본 추천", order: DEFAULT_ORDER},
  {name: "출국 준비", order: ["entry", "safety", "flights", "weather", "holidays", "clock", "currency", "living", "packing", "guide"]},
  {name: "현지 여행", order: ["clock", "currency", "weather", "safety", "holidays", "entry", "living", "packing", "guide", "flights"]},
];

function migrateIds(value: unknown): ModuleId[] {
  if (!Array.isArray(value)) return [];
  const expanded: string[] = [];
  for (const id of value) {
    if (id === "entry_safety") expanded.push("entry", "safety");
    else if (typeof id === "string") expanded.push(id);
  }
  return [...new Set(expanded.filter((id): id is ModuleId => Object.hasOwn(MODULES, id)))];
}

function normalize(value: unknown): ModuleLayout {
  const saved = value && typeof value === "object" ? value as Partial<ModuleLayout> : {};
  const order = [...new Set([...migrateIds(saved.order), ...DEFAULT_ORDER])];
  const hidden = migrateIds(saved.hidden);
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
