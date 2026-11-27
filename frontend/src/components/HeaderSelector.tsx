import { useRef, useState } from "react";
import { Search, Star, X } from "lucide-react";
import type { DestinationCompact } from "../types";
import { BRAND_TAGLINE } from "../config/brand";
import { cityHref, type FollowLink } from "../utils/routes";
import { BrandMark } from "./BrandMark";

interface Props {
  destinations: DestinationCompact[];
  selectedDest: string;
  favorites: string[];
  onNavigate: FollowLink;
  onToggleFavorite: (id: string) => void;
}

export function HeaderSelector({ destinations, selectedDest, favorites, onNavigate, onToggleFavorite }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const term = query.trim().toLowerCase();
  const results = [...destinations].filter(d => (!onlyFavorites || favorites.includes(d.id)) &&
    [d.city_name_ko, d.city_name_en, d.country_name_ko, d.country_name_en, d.region].some(name => name.toLowerCase().includes(term)))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || Number(b.popular) - Number(a.popular));
  const current = destinations.find(d => d.id === selectedDest);
  const quick = [...destinations].sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || Number(b.popular) - Number(a.popular)).slice(0, 2);
  const close = () => dialog.current?.close();
  return (
    <header className="tb-header">
      <div className="tb-wrap tb-header-bar">
        <BrandMark onNavigate={onNavigate} />
        <div className="tb-header-tools">
          <span className="tb-header-tagline">{BRAND_TAGLINE}</span>
          {current && <nav className="tb-quick" aria-label="빠른 도시 이동">{quick.map(d =>
            <a key={d.id} href={cityHref(d.id)} onClick={onNavigate} aria-current={d.id === selectedDest ? "page" : undefined}>{d.city_name_ko}</a>)}</nav>}
          {current && <button type="button" className="tb-search" aria-haspopup="dialog" onClick={() => {
            dialog.current?.showModal(); input.current?.focus();
          }}><Search size={17} aria-hidden="true" /> <span>도시 찾기</span></button>}
        </div>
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
