import { useState, type FormEvent } from "react";
import type { DestinationDetail, GearItem, TripBriefingResponse } from "../types";

interface Props {
  destination: DestinationDetail;
  pinFit: TripBriefingResponse['pin_fit'];
  electricalFit: TripBriefingResponse['electrical_fit'];
  gear: GearItem[];
  disclosure: string;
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
    base.push({id: "voltage", label: `기기 입력 전압, 주파수와 ${dest.voltage} 대조`, checked: false});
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

// Tags are assigned to explicit preparation needs, not to arbitrary custom text.
const TAGS: Record<string, string> = { adapter: "adapter", filter: "water_filter", strap: "pickpocket" };
const FALLBACK_DISCLOSURE = "쿠팡 파트너스 활동의 일환으로, 구매 시 일정액의 수수료를 제공받을 수 있습니다.";

function savedItems(key: string, defaults: CheckItem[]) {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(stored)) return defaults;
    const previous = stored.filter((it): it is CheckItem => it && typeof it.id === "string" && typeof it.label === "string" && typeof it.checked === "boolean");
    return [...defaults.map(item => ({...item, checked: previous.some(old => old.id === item.id && old.label === item.label && old.checked)})),
      ...previous.filter(item => item.id.startsWith("custom-"))];
  } catch { return defaults; }
}
function safeLink(href: string) {
  try { return new URL(href).protocol === "https:"; } catch { return false; }
}

export function PackingSection({ destination, pinFit, electricalFit, gear, disclosure }: Props) {
  const key = `wingcraft_trip_checklist_${destination.id}`;
  const defaults = () => buildDefaultChecklist(destination, pinFit, electricalFit);
  const [items, setItems] = useState(() => savedItems(key, defaults()));
  const [chosen, setChosen] = useState<string[]>([]);
  const [text, setText] = useState("");
  const tagFor = (item: CheckItem) => item.id === "adapter" && pinFit !== "adapter_needed" ? undefined : TAGS[item.id];
  const matches = (tag?: string) => !!tag && gear.some(item => safeLink(item.url) && item.tags.includes(tag));
  const active = new Set(items.filter(item => !item.checked && chosen.includes(item.id)).map(tagFor));
  const seen = new Set<string>();
  const recs = gear.filter(item => {
    if (seen.has(item.id) || !safeLink(item.url) || !item.tags.some(tag => active.has(tag))) return false;
    seen.add(item.id);
    return true;
  }).slice(0, 2);
  const save = (next: CheckItem[]) => {setItems(next); try {localStorage.setItem(key, JSON.stringify(next));} catch { /* session state remains usable */ }};
  const toggle = (item: CheckItem) => {
    if (!item.checked) setChosen(previous => previous.filter(id => id !== item.id));
    save(items.map(it => it.id === item.id ? {...it, checked: !it.checked} : it));
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    save([...items, { id: `custom-${crypto.randomUUID()}`, label: text.trim(), checked: false }]);
    setText("");
  };
  return <section aria-labelledby="tb-check-heading">
    <div className="tb-inline-between"><h2 className="tb-sub" id="tb-check-heading">출국 체크리스트</h2><span className="tb-label">{items.filter(it => it.checked).length}/{items.length} 준비 완료</span></div>
    <p>준비한 항목에 체크하세요. 상품은 아직 준비하지 않은 항목에서 추천을 선택할 때만 보입니다.</p>
    <ul className="tb-checklist">{items.map(item => <li key={item.id}>
      <label><input type="checkbox" checked={item.checked} onChange={() => toggle(item)} /><span>{item.label}</span></label>
      {!item.checked && matches(tagFor(item)) && <button className="tb-link tb-rec-toggle" type="button" aria-pressed={chosen.includes(item.id)} aria-label={`${item.label} 추천 ${chosen.includes(item.id) ? "숨기기" : "보기"}`} onClick={() => setChosen(prev => prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev,item.id])}>추천 {chosen.includes(item.id) ? "숨기기" : "보기"}</button>}
    </li>)}</ul>
    {recs.length > 0 && <aside className="tb-soft tb-commerce" aria-label="선택한 준비물의 제휴 추천">
      <p className="tb-label" data-disclosure>{disclosure || FALLBACK_DISCLOSURE}</p>
      <ul>{recs.map(item => <li key={item.id}><h3>{item.name}</h3>
        <p>{item.tags.includes("adapter") ? "선택한 플러그 규격에 맞는지 확인하세요. 핀 어댑터는 변압기가 아닙니다." : item.tags.includes("water_filter") ? "샤워용 필터입니다. 식수 기준은 현지 안내를 따르세요." : "이동 중 휴대품을 정리할 때 쓰는 물품입니다. 수납 규격을 확인하세요."}</p>
        <a href={item.url} className="tb-link" target="_blank" rel="sponsored noopener noreferrer">쿠팡에서 상품 확인 ↗</a>
      </li>)}</ul>
    </aside>}
    <form onSubmit={add} className="tb-check-form"><label htmlFor="tb-custom-item">나만의 준비물</label><div><input id="tb-custom-item" className="tb-input" placeholder="예: 선글라스" value={text} maxLength={100} onChange={event => setText(event.target.value)} /><button className="tb-action" type="submit">추가</button></div></form>
    <button type="button" className="tb-link tb-reset" onClick={() => {save(defaults());setChosen([]);}}>체크리스트 초기화</button>
  </section>;
}
