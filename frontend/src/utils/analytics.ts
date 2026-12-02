/** Lightweight, privacy-safe client event dispatcher (zero PII, zero third-party script injection). */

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

type AnalyticsWindow = Window & {
  gtag?: (cmd: "event", name: string, params: Record<string, string | number | boolean>) => void;
  plausible?: (name: string, options?: { props?: Record<string, string | number | boolean> }) => void;
};

export function trackEvent(
  name: TripEventName,
  props: Record<string, string | number | boolean> = {}
): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("trip:event", { detail: { name, props, ts: Date.now() } }));
    const win = window as AnalyticsWindow;
    if (typeof win.gtag === "function") win.gtag("event", name, props);
    if (typeof win.plausible === "function") win.plausible(name, { props });
  } catch {
    // Non-blocking telemetry hook.
  }
}
