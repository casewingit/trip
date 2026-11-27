import { useRef, useState } from "react";
import { PanelsTopLeft, Search, Star, X } from "lucide-react";
import type { BootstrapResponse, DestinationCompact } from "../types";
import { BRAND_TAGLINE } from "../config/brand";
import { cityHref, type FollowLink } from "../utils/routes";
import { BrandMark } from "./BrandMark";
import { formatSyncTimeKst } from "../utils/time";

interface Props {
  destinations: DestinationCompact[];
  origins: BootstrapResponse["origins"];
  originCode: string;
  sync?: BootstrapResponse["sync"];
  selectedDest: string;
  onOrigin: (code: string) => void;
  onConfigure: () => void;
  favorites: string[];
  onNavigate: FollowLink;
  onToggleFavorite: (id: string) => void;
}

export function HeaderSelector({ destinations, origins, originCode, sync, selectedDest, favorites, onNavigate, onToggleFavorite, onOrigin, onConfigure }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const term = query.trim().toLowerCase();
  const results = [...destinations].filter(d => (!onlyFavorites || favorites.includes(d.id)) &&
    [d.city_name_ko, d.city_name_en, d.country_name_ko, d.country_name_en, d.region].some(name => name.toLowerCase().includes(term)))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || Number(b.popular) - Number(a.popular));
  const current = destinations.find(d => d.id === selectedDest);
  const rank = (id: string) => id === selectedDest ? -1 : favorites.includes(id) ? favorites.indexOf(id) : favorites.length;
  const quick = [...destinations].filter(d => d.id === selectedDest || favorites.includes(d.id) || d.popular)
    .sort((a, b) => rank(a.id) - rank(b.id))
    .slice(0, 8);
  const last = sync?.latest?.finished_at;
  const close = () => dialog.current?.close();
  const open = () => {dialog.current?.showModal();input.current?.focus();};
  return (
    <header className="tb-header">
      <div className="tb-wrap">
        <div className="tb-header-bar">
          <BrandMark onNavigate={onNavigate} />
          {current ? <>
            <div className="tb-journey" role="group" aria-label="여행지 설정">
              <select className="tb-field" aria-label="출발국" value={originCode} onChange={event => onOrigin(event.target.value)}>
                {origins.map(origin => <option key={origin.code} value={origin.code}>{origin.name_ko}</option>)}
              </select>
              <span aria-hidden="true" className="tb-label">→</span>
              <button type="button" className="tb-search" aria-label={`도시 선택 · ${current.city_name_ko}`} aria-haspopup="dialog" onClick={open}><Search size={16} aria-hidden="true" />{current.city_name_ko}</button>
              <button type="button" className="tb-icon" aria-label={`${current.city_name_ko} 즐겨찾기`} aria-pressed={favorites.includes(current.id)} onClick={() => onToggleFavorite(current.id)}>
                <Star size={18} fill={favorites.includes(current.id) ? "currentColor" : "none"} aria-hidden="true" />
              </button>
            </div>
            <button type="button" className="tb-search tb-configure" aria-haspopup="dialog" onClick={onConfigure}><PanelsTopLeft size={17} aria-hidden="true" />화면 구성</button>
          </> : <span className="tb-header-tagline">{BRAND_TAGLINE}</span>}
        </div>
        {current && <div className="tb-header-status">
          <nav className="tb-quick" aria-label="인기·즐겨찾기 도시">{quick.map(d =>
            <a key={d.id} className="tb-chip" href={cityHref(d.id)} onClick={onNavigate} aria-current={d.id === selectedDest ? "page" : undefined}>
              {d.city_name_ko}{typeof d.temp === "number" && Number.isFinite(d.temp) && <span>{Math.round(d.temp)}°</span>}
            </a>)}</nav>
          {sync && <p className="tb-label tb-sync">{sync.schedule_label} · {last ? `최근 ${formatSyncTimeKst(last).replace(/ KST$/, "")}${sync.latest?.status === "partial" ? " (일부)" : ""}` : "최근 수집 기록 없음"}</p>}
        </div>}
      </div>
      {current && <dialog ref={dialog} className="tb-directory" aria-labelledby="tb-directory-title" onClose={() => {setQuery("");setOnlyFavorites(false);}} onClick={event => {if(event.target === dialog.current) close();}}>
        <div className="tb-directory-inner">
          <div className="tb-inline-between"><h2 id="tb-directory-title">여행지 찾기</h2><button type="button" className="tb-icon" onClick={close} aria-label="도시 검색 닫기"><X size={20} /></button></div>
          <label className="tb-label" htmlFor="tb-city-search">도시 또는 국가</label>
          <input ref={input} id="tb-city-search" className="tb-input" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="예: 도쿄, 런던, 두바이" />
          <div className="tb-filter"><button type="button" aria-pressed={!onlyFavorites} onClick={() => setOnlyFavorites(false)}>전체 {destinations.length}곳</button><button type="button" aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(true)}>즐겨찾기</button></div>
          {results.length ? <ul className="tb-city-list">{results.map(d => <li key={d.id}>
            <a href={cityHref(d.id)} aria-current={d.id === selectedDest ? "page" : undefined} onClick={event => { if (onNavigate(event)) close(); }}>
              <strong>{d.city_name_ko}</strong><span className="tb-label">{d.country_name_ko} · {d.region}</span>
            </a>
            <button type="button" className="tb-icon" aria-label={`${d.city_name_ko} 즐겨찾기`} aria-pressed={favorites.includes(d.id)} onClick={() => onToggleFavorite(d.id)}><Star size={19} fill={favorites.includes(d.id) ? "currentColor" : "none"} aria-hidden="true" /></button>
          </li>)}</ul> : <p className="tb-label">조건에 맞는 도시가 없습니다.</p>}
        </div>
      </dialog>}
    </header>
  );
}
