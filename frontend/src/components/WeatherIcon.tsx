import { useId } from "react";

type WeatherKind =
  | "clear"
  | "mostly_clear"
  | "partly_cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "thunder";

function classifyWeather(code: number): WeatherKind {
  if (code === 0) return "clear";
  if (code === 1) return "mostly_clear";
  if (code === 2) return "partly_cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return "snow";
  if (code >= 95) return "thunder";
  return "rain";
}

const CLOUD_PATH =
  "M46.5 39H19.2c-5.4 0-9.7-4.1-9.7-9.3 0-4.7 3.6-8.6 8.3-9.2C19.6 14.4 25.2 10 31.8 10c7.4 0 13.5 5.4 14.5 12.5h.2c4.5 0 8.2 3.7 8.2 8.2S51 39 46.5 39z";
const CLOUD_LOW =
  "M47 43H18.5c-5.2 0-9.5-4-9.5-9 0-4.6 3.5-8.4 8.1-8.9C18.9 19.3 24.3 15 30.8 15c7.2 0 13.1 5.2 14.1 12.1h.3c4.6 0 8.3 3.5 8.3 7.9S51.5 43 47 43z";

export function WeatherIcon({ code, size = 32 }: { code?: number | null; size?: number }) {
  const uid = useId().replace(/:/g, "");
  if (code == null) {
    return (
      <span className="tb-wx-unknown" aria-hidden="true">
        —
      </span>
    );
  }
  const kind = classifyWeather(code);
  const sunId = `${uid}_sun`;
  const glowId = `${uid}_glow`;
  const cloudId = `${uid}_cloud`;
  const darkId = `${uid}_dark`;
  const shId = `${uid}_sh`;
  const dropId = `${uid}_drop`;
  const boltId = `${uid}_bolt`;

  const sunDef = (
    <radialGradient id={sunId} cx="38%" cy="32%" r="68%">
      <stop offset="0%" stopColor="#FFE066" />
      <stop offset="55%" stopColor="#FFB800" />
      <stop offset="100%" stopColor="#F59E0B" />
    </radialGradient>
  );

  const cloudDefs = (
    <>
      <linearGradient id={cloudId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="68%" stopColor="#EEF3F8" />
        <stop offset="100%" stopColor="#CBD5E1" />
      </linearGradient>
      <linearGradient id={darkId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>
      <filter id={shId} x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="1.8" stdDeviation="1.6" floodColor="#191F28" floodOpacity="0.14" />
      </filter>
    </>
  );

  const dropDef = (
    <linearGradient id={dropId} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#38BDF8" />
      <stop offset="100%" stopColor="#0284C7" />
    </linearGradient>
  );

  const boltDef = (
    <linearGradient id={boltId} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#FDE047" />
      <stop offset="100%" stopColor="#F59E0B" />
    </linearGradient>
  );

  return (
    <svg
      className="tb-wx-icon"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      {kind === "clear" && (
        <>
          <defs>
            {sunDef}
            <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#F59E0B" floodOpacity="0.38" />
            </filter>
          </defs>
          <circle cx="32" cy="32" r="15.5" fill={`url(#${sunId})`} filter={`url(#${glowId})`} />
          <g stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round">
            <line x1="32" y1="7" x2="32" y2="11.5" />
            <line x1="32" y1="52.5" x2="32" y2="57" />
            <line x1="7" y1="32" x2="11.5" y2="32" />
            <line x1="52.5" y1="32" x2="57" y2="32" />
            <line x1="14.3" y1="14.3" x2="17.5" y2="17.5" />
            <line x1="46.5" y1="46.5" x2="49.7" y2="49.7" />
            <line x1="49.7" y1="14.3" x2="46.5" y2="17.5" />
            <line x1="17.5" y1="46.5" x2="14.3" y2="49.7" />
          </g>
        </>
      )}

      {kind === "mostly_clear" && (
        <>
          <defs>
            {sunDef}
            {cloudDefs}
          </defs>
          <circle cx="24" cy="23" r="11.5" fill={`url(#${sunId})`} />
          <g stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round">
            <line x1="24" y1="6.5" x2="24" y2="9.2" />
            <line x1="7.5" y1="23" x2="10.2" y2="23" />
            <line x1="12.3" y1="11.3" x2="14.3" y2="13.3" />
            <line x1="35.7" y1="11.3" x2="33.7" y2="13.3" />
          </g>
          <path
            d="M48 48H23.5c-4.5 0-8.2-3.5-8.2-7.8 0-3.9 3-7.2 6.9-7.7 1.6-5.1 6.3-8.8 11.9-8.8 6.3 0 11.4 4.5 12.3 10.4h.2c4 0 7.2 3.1 7.2 7S52 48 48 48z"
            fill={`url(#${cloudId})`}
            stroke="#D8E1EC"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
        </>
      )}

      {kind === "partly_cloudy" && (
        <>
          <defs>
            {sunDef}
            {cloudDefs}
          </defs>
          <circle cx="22" cy="23" r="10.5" fill={`url(#${sunId})`} />
          <path
            d="M49 34H30c-3.3 0-6-2.5-6-5.7 0-2.9 2.2-5.3 5-5.6 1.2-3.7 4.6-6.4 8.7-6.4 4.6 0 8.3 3.3 9 7.6h.1c2.9 0 5.2 2.2 5.2 5s-1.3 5.1-3 5.1z"
            fill={`url(#${darkId})`}
            opacity="0.88"
          />
          <path
            d={CLOUD_LOW}
            fill={`url(#${cloudId})`}
            stroke="#D8E1EC"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
        </>
      )}

      {kind === "cloudy" && (
        <>
          <defs>{cloudDefs}</defs>
          <path
            d="M48 33H27c-3.8 0-7-2.9-7-6.5 0-3.3 2.5-6.1 5.8-6.4 1.4-4.3 5.3-7.4 10-7.4 5.2 0 9.5 3.8 10.3 8.7h.2c3.3 0 6 2.6 6 5.8S51.3 33 48 33z"
            fill={`url(#${darkId})`}
          />
          <path
            d={CLOUD_LOW}
            fill={`url(#${cloudId})`}
            stroke="#D8E1EC"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
        </>
      )}

      {kind === "fog" && (
        <>
          <defs>{cloudDefs}</defs>
          <path
            d="M46.5 35H19.2c-5 0-9-3.7-9-8.3 0-4.2 3.3-7.7 7.6-8.2 1.7-5.4 6.9-9.3 13-9.3 6.9 0 12.6 4.9 13.6 11.2h.2c4.2 0 7.6 3.3 7.6 7.3S50.7 35 46.5 35z"
            fill={`url(#${cloudId})`}
            stroke="#D8E1EC"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
          <g stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round">
            <line x1="14" y1="42" x2="50" y2="42" />
            <line x1="19" y1="49" x2="45" y2="49" stroke="#CBD5E1" />
            <line x1="23" y1="55.5" x2="41" y2="55.5" stroke="#94A3B8" />
          </g>
        </>
      )}

      {kind === "drizzle" && (
        <>
          <defs>
            {cloudDefs}
            {dropDef}
          </defs>
          <path
            d={CLOUD_PATH}
            fill={`url(#${cloudId})`}
            stroke="#D8E1EC"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
          <g fill={`url(#${dropId})`}>
            <path d="M23 44.5c0 0-3 4.2-3 6.2a3 3 0 006 0c0-2-3-6.2-3-6.2z" />
            <path d="M35 46.5c0 0-3 4.2-3 6.2a3 3 0 006 0c0-2-3-6.2-3-6.2z" />
          </g>
        </>
      )}

      {kind === "rain" && (
        <>
          <defs>
            {cloudDefs}
            {dropDef}
          </defs>
          <path
            d={CLOUD_PATH}
            fill={`url(#${cloudId})`}
            stroke="#CBD5E1"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
          <g fill={`url(#${dropId})`}>
            <path d="M21 43.5c0 0-3.2 4.6-3.2 6.8a3.2 3.2 0 006.4 0c0-2.2-3.2-6.8-3.2-6.8z" />
            <path d="M32 46.5c0 0-3.2 4.6-3.2 6.8a3.2 3.2 0 006.4 0c0-2.2-3.2-6.8-3.2-6.8z" />
            <path d="M43 43.5c0 0-3.2 4.6-3.2 6.8a3.2 3.2 0 006.4 0c0-2.2-3.2-6.8-3.2-6.8z" />
          </g>
        </>
      )}

      {kind === "snow" && (
        <>
          <defs>{cloudDefs}</defs>
          <path
            d={CLOUD_PATH}
            fill={`url(#${cloudId})`}
            stroke="#D8E1EC"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
          <g stroke="#38BDF8" strokeWidth="2.1" strokeLinecap="round">
            <g transform="translate(21 49)">
              <line x1="0" y1="-4.5" x2="0" y2="4.5" />
              <line x1="-3.9" y1="-2.2" x2="3.9" y2="2.2" />
              <line x1="3.9" y1="-2.2" x2="-3.9" y2="2.2" />
            </g>
            <g transform="translate(32.5 52)">
              <line x1="0" y1="-4.5" x2="0" y2="4.5" />
              <line x1="-3.9" y1="-2.2" x2="3.9" y2="2.2" />
              <line x1="3.9" y1="-2.2" x2="-3.9" y2="2.2" />
            </g>
            <g transform="translate(43.5 48.5)">
              <line x1="0" y1="-4.5" x2="0" y2="4.5" />
              <line x1="-3.9" y1="-2.2" x2="3.9" y2="2.2" />
              <line x1="3.9" y1="-2.2" x2="-3.9" y2="2.2" />
            </g>
          </g>
        </>
      )}

      {kind === "thunder" && (
        <>
          <defs>
            {cloudDefs}
            {dropDef}
            {boltDef}
          </defs>
          <path
            d={CLOUD_PATH}
            fill={`url(#${darkId})`}
            stroke="#94A3B8"
            strokeWidth="1"
            filter={`url(#${shId})`}
          />
          <polygon
            points="34,35 25.5,48.5 32,48.5 29.5,58.5 40.5,44 33.8,44"
            fill={`url(#${boltId})`}
            stroke="#D97706"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          <path d="M19.5 44c0 0-2.6 3.7-2.6 5.5a2.6 2.6 0 005.2 0c0-1.8-2.6-5.5-2.6-5.5z" fill={`url(#${dropId})`} />
          <path d="M46 44c0 0-2.6 3.7-2.6 5.5a2.6 2.6 0 005.2 0c0-1.8-2.6-5.5-2.6-5.5z" fill={`url(#${dropId})`} />
        </>
      )}
    </svg>
  );
}

type DayPhase = "dawn" | "day" | "dusk" | "night";

function classifyHour(hour: number): { phase: DayPhase; label: string } {
  if (hour >= 6 && hour < 9) return { phase: "dawn", label: "아침" };
  if (hour >= 9 && hour < 17) return { phase: "day", label: "낮" };
  if (hour >= 17 && hour < 20) return { phase: "dusk", label: "저녁" };
  return { phase: "night", label: "밤" };
}

export function TimeOfDayIcon({ hour, size = 22 }: { hour?: number | null; size?: number }) {
  const uid = useId().replace(/:/g, "");
  if (hour == null) return null;
  const { phase, label } = classifyHour(hour);
  const sunId = `${uid}_tod_sun`;
  const duskId = `${uid}_tod_dusk`;
  const moonId = `${uid}_tod_moon`;

  return (
    <svg
      className="tb-tod-icon"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={label}
      focusable="false"
    >
      <title>{label}</title>
      {phase === "day" && (
        <>
          <defs>
            <radialGradient id={sunId} cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#FFE066" />
              <stop offset="55%" stopColor="#FFB800" />
              <stop offset="100%" stopColor="#F59E0B" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="14.5" fill={`url(#${sunId})`} />
          <g stroke="#FBBF24" strokeWidth="3.4" strokeLinecap="round">
            <line x1="32" y1="8" x2="32" y2="12.5" />
            <line x1="32" y1="51.5" x2="32" y2="56" />
            <line x1="8" y1="32" x2="12.5" y2="32" />
            <line x1="51.5" y1="32" x2="56" y2="32" />
            <line x1="15" y1="15" x2="18.2" y2="18.2" />
            <line x1="45.8" y1="45.8" x2="49" y2="49" />
            <line x1="49" y1="15" x2="45.8" y2="18.2" />
            <line x1="18.2" y1="45.8" x2="15" y2="49" />
          </g>
        </>
      )}

      {phase === "dawn" && (
        <>
          <defs>
            <linearGradient id={sunId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE066" />
              <stop offset="100%" stopColor="#FB923C" />
            </linearGradient>
          </defs>
          <path d="M18 42a14 14 0 0128 0z" fill={`url(#${sunId})`} />
          <g stroke="#FCD34D" strokeWidth="3" strokeLinecap="round">
            <line x1="32" y1="14" x2="32" y2="20" />
            <line x1="17" y1="22" x2="21" y2="26" />
            <line x1="47" y1="22" x2="43" y2="26" />
          </g>
          <line x1="10" y1="44" x2="54" y2="44" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <line x1="18" y1="51" x2="46" y2="51" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}

      {phase === "dusk" && (
        <>
          <defs>
            <linearGradient id={duskId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          <path d="M18 42a14 14 0 0128 0z" fill={`url(#${duskId})`} />
          <g stroke="#FB923C" strokeWidth="2.8" strokeLinecap="round">
            <line x1="17" y1="24" x2="21" y2="27" />
            <line x1="47" y1="24" x2="43" y2="27" />
            <line x1="32" y1="16" x2="32" y2="21" />
          </g>
          <line x1="10" y1="44" x2="54" y2="44" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <line x1="18" y1="51" x2="46" y2="51" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}

      {phase === "night" && (
        <>
          <defs>
            <linearGradient id={moonId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="55%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path
            d="M44.5 39.2A16.5 16.5 0 0124.8 19.5a16.6 16.6 0 012.2-8.2 18.5 18.5 0 1025.7 25.7 16.6 16.6 0 01-8.2 2.2z"
            fill={`url(#${moonId})`}
          />
          <circle cx="46" cy="18" r="2.2" fill="#FEF08A" />
          <circle cx="52" cy="26" r="1.4" fill="#FDE68A" opacity="0.85" />
        </>
      )}
    </svg>
  );
}
