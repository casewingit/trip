/** Client analytics: GA4 + Microsoft Clarity (loaded only when the server provides IDs), zero PII. */

export type TripEventName =
  | "city_view"
  | "origin_change"
  | "fx_preset_click"
  | "fx_track_click"
  | "flight_track_click"
  | "clock_compare_toggle"
  | "layout_save"
  | "checklist_toggle"
  | "affiliate_rec_toggle"
  | "affiliate_outbound_click"
  | "faq_toggle"
  | "realtime_refresh";

export interface AnalyticsConfig {
  ga4_measurement_id: string | null;
  clarity_project_id: string | null;
}

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ClarityFn;
  plausible?: (name: string, options?: { props?: Record<string, string | number | boolean> }) => void;
};

let initializedGa4: string | null = null;
let initializedClarity: string | null = null;

function loadScript(src: string): void {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

/**
 * Loads GA4 and Microsoft Clarity from server-validated IDs (no inline scripts).
 * Page views come from GA4 enhanced measurement (history changes), so none are sent manually.
 */
export function initAnalytics(config: AnalyticsConfig | undefined): void {
  if (typeof window === "undefined" || !config) return;
  const win = window as AnalyticsWindow;

  const ga4Id = config.ga4_measurement_id;
  if (ga4Id && initializedGa4 !== ga4Id && /^G-[A-Z0-9]+$/i.test(ga4Id)) {
    initializedGa4 = ga4Id;
    win.dataLayer = win.dataLayer || [];
    win.gtag = function gtag() {
      // gtag.js expects the arguments object itself, not an array copy.
      // eslint-disable-next-line prefer-rest-params
      win.dataLayer?.push(arguments);
    };
    win.gtag("js", new Date());
    win.gtag("config", ga4Id, { anonymize_ip: true });
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`);
  }

  const clarityId = config.clarity_project_id;
  if (clarityId && initializedClarity !== clarityId && /^[a-z0-9]+$/i.test(clarityId)) {
    initializedClarity = clarityId;
    if (!win.clarity) {
      const queue: ClarityFn = (...args: unknown[]) => {
        (queue.q = queue.q || []).push(args);
      };
      win.clarity = queue;
    }
    loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`);
  }
}

export function trackEvent(
  name: TripEventName,
  props: Record<string, string | number | boolean> = {}
): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("trip:event", { detail: { name, props, ts: Date.now() } }));
    const win = window as AnalyticsWindow;
    if (typeof win.gtag === "function") win.gtag("event", name, props);
    if (initializedClarity && typeof win.clarity === "function") {
      win.clarity("event", name);
      for (const [key, val] of Object.entries(props)) win.clarity("set", `${name}_${key}`, String(val));
    }
    if (typeof win.plausible === "function") win.plausible(name, { props });
  } catch {
    // Non-blocking telemetry hook.
  }
}
