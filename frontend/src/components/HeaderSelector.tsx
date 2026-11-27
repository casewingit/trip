import { useRef, useState } from "react";
import { PanelsTopLeft, Pause, Play, Search, Star, X } from "lucide-react";
import type { DestinationCompact } from "../types";
import { BRAND_TAGLINE } from "../config/brand";
import { cityHref, type FollowLink } from "../utils/routes";
import { BrandMark } from "./BrandMark";
import { CountryFlag } from "./CountryFlag";

interface Props {
  destinations: DestinationCompact[];
  selectedDest: string;
  isBriefing?: boolean;
  onConfigure: () => void;
  favorites: string[];
  onNavigate: FollowLink;
  onToggleFavorite: (id: string) => void;
}

export function HeaderSelector({ destinations, selectedDest, isBriefing = true, favorites, onNavigate, onToggleFavorite, onConfigure }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [paused, setPaused] = useState(false);
  const term = query.trim().toLowerCase();
  const results = [...destinations].filter(d => (!onlyFavorites || favorites.includes(d.id)) &&
    [d.city_name_ko, d.city_name_en, d.country_name_ko, d.country_name_en, d.region].some(name => name.toLowerCase().includes(term)))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || Number(b.popular) - Number(a.popular));
  const current = destinations.find(d => d.id === selectedDest);
  const rank = (d: DestinationCompact) => d.id === selectedDest ? -2 : favorites.includes(d.id) ? favorites.indexOf(d.id) - 1 : d.popular ? 100 : 200;
  const tickerCities = [...destinations].sort((a, b) => rank(a) - rank(b));
  const close = () => dialog.current?.close();
  const open = () => {dialog.current?.showModal();input.current?.focus();};

  const renderTickerChips = (duplicate = false) => tickerCities.map(d => (
    <a
      key={duplicate ? `dup-${d.id}` : d.id}
      className="tb-chip tb-ticker-chip"
      href={cityHref(d.id)}
      onClick={onNavigate}
      aria-current={!duplicate && d.id === selectedDest ? "page" : undefined}
      tabIndex={duplicate ? -1 : undefined}
    >
      <CountryFlag code={d.country_code} />
      <span className="tb-chip-city">{d.city_name_ko}</span>
      {typeof d.temp === "number" && Number.isFinite(d.temp) && <span className="tb-chip-temp">{Math.round(d.temp)}°</span>}
    </a>
  ));

  return (
    <>
      <header className="tb-header">
        <div className="tb-wrap tb-header-bar">
          <BrandMark onNavigate={onNavigate} />
          <div className="tb-header-tools">
            {current ? <>
              <button type="button" className="tb-search" aria-haspopup="dialog" onClick={open}>
                <Search size={17} aria-hidden="true" />
                <span>도시 찾기</span>
              </button>
              <button type="button" className="tb-search tb-configure" aria-haspopup="dialog" onClick={onConfigure}>
                <PanelsTopLeft size={17} aria-hidden="true" />
                <span>화면 구성</span>
              </button>
            </> : <span className="tb-header-tagline">{BRAND_TAGLINE}</span>}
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
                <CountryFlag code={d.country_code} size="md" />
                <strong>{d.city_name_ko}</strong>
                <span className="tb-label">{d.country_name_ko}, {d.region}</span>
              </a>
              <button type="button" className="tb-icon" aria-label={`${d.city_name_ko} 즐겨찾기`} aria-pressed={favorites.includes(d.id)} onClick={() => onToggleFavorite(d.id)}><Star size={19} fill={favorites.includes(d.id) ? "currentColor" : "none"} aria-hidden="true" /></button>
            </li>)}</ul> : <p className="tb-label">조건에 맞는 도시가 없습니다.</p>}
          </div>
        </dialog>}
      </header>
      {isBriefing && (
        <div className="tb-ticker-bar" data-paused={paused || undefined}>
          <div className="tb-wrap tb-ticker-inner">
            {current ? <>
              <nav className="tb-ticker-viewport" aria-label="전 세계 주요 여행지 바로가기">
                <div className="tb-ticker-track">
                  <div className="tb-ticker-group">{renderTickerChips(false)}</div>
                  <div className="tb-ticker-group tb-ticker-clone" aria-hidden="true">{renderTickerChips(true)}</div>
                </div>
              </nav>
              <button
                type="button"
                className="tb-ticker-toggle"
                aria-pressed={paused}
                aria-label={paused ? "도시 롤링 재생" : "도시 롤링 일시정지"}
                title={paused ? "롤링 재생" : "롤링 일시정지"}
                onClick={() => setPaused(prev => !prev)}
              >
                {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
              </button>
            </> : <div className="tb-ticker-placeholder" aria-hidden="true" />}
          </div>
        </div>
      )}
    </>
  );
}
