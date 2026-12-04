import type { AnalyticsConfig } from "./utils/analytics";
export interface OriginCountry {
  code: string;
  name_ko: string;
  name_en: string;
  city_ko: string;
  flag: string;
  timezone: string;
  currency_code: string;
  currency_symbol: string;
  currency_name_ko: string;
  voltage: number;
  plug_types: string[];
}

export interface DestinationCompact {
  id: string;
  country_code: string;
  country_name_ko: string;
  country_name_en: string;
  city_name_ko: string;
  city_name_en: string;
  flag: string;
  region: string;
  popular: boolean;
  timezone: string;
  currency_code: string;
  safety_level: number;
  safety_label: string;
  temp: number | null;
  weather_code: number | null;
}

export interface DestinationDetail {
  id: string;
  country_code: string;
  country_name_ko: string;
  country_name_en: string;
  city_name_ko: string;
  city_name_en: string;
  flag: string;
  region: string;
  popular: boolean;
  lat: number;
  lon: number;
  timezone: string;
  currency_code: string;
  currency_symbol: string;
  currency_name_ko: string;
  fx_unit: number;
  voltage: string;
  plug_types: string[];
  plug_note: string;
  visa_summary: string;
  entry_link_label: string;
  entry_link_url: string;
  flight_hours_from_kr: string;
  best_season: string;
  language: string;
  tip_culture: string;
  tap_water: string;
  payment_tip: string;
  emergency: {
    police: string;
    ambulance: string;
    embassy: string;
  };
  entry_requirements: {verified_at: string | null; official_sources: string[]};
  /** country_level: country-wide level confirmed at review (not a live reading). */
  safety_review: {summary: string; verified_at: string; official_sources: string[]; country_level?: number} | null;
  safety_notes: string[];
  baseline_safety: {
    level: number;
    label: string;
    summary: string;
    cautions: string[];
  };
  gear_tags: string[];
}

export interface WeatherDay {
  date: string;
  weather_code: number | null;
  temp_max: number | null;
  temp_min: number | null;
  precip_prob: number | null;
  uv_max: number | null;
  sunrise: string | null;
  sunset: string | null;
}

export interface WeatherSnapshot {
  fetched_at: string;
  current: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    is_day?: number;
  };
  daily: WeatherDay[];
  aqi: {
    us_aqi?: number;
    european_aqi?: number;
    pm2_5?: number;
    pm10?: number;
  };
}

export interface FxInfo {
  origin_currency: string;
  origin_symbol: string;
  origin_name_ko: string;
  dest_currency: string;
  dest_symbol: string;
  dest_name_ko: string;
  unit: number;
  unit_in_origin: number;
  one_dest_in_origin: number;
  one_origin_in_dest: number;
  fetched_at: string;
  provider_updated_at?: string;
}

interface AdvisoryFeed {
  state: string;
  records: {region_ty?: string; alarm_lvl?: string | number; remark?: string;
            evacuate_region_ty?: string; evacuate_rcmnd_remark?: string;
            forbidden_region_ty?: string; forbidden_rcmnd_remark?: string; written_dt?: string}[];
  last_good_at: string | null;
}
export interface TravelAdvisory {
  mofa_state: string;
  mofa_label: string;
  mofa_feed: AdvisoryFeed;
  mofa_special_feed: AdvisoryFeed;
  us_state: string;
  country_code: string;
  fetched_at: string | null;
  us_level: number | null;
  us_title: string | null;
  us_updated_at: string | null;
  us_link: string | null;
  mofa_level: number | null;
  mofa_summary: string | null;
}

export interface FlightEndpoint {
  code: string;
  label: string;
  note?: string;
}

export interface FlightPriceInfo {
  state: 'available' | 'not_configured' | 'unavailable';
  provider: string;
  currency: string;
  observed_date?: string;
  fetched_at?: string;
  is_stale?: boolean;
  window_label?: string | null;
  today_price?: number;
  price_low?: number;
  price_high?: number;
  typical_price?: number;
  diff_pct?: number;
  status?: 'low' | 'typical' | 'high';
  status_label?: string;
  gauge_position?: number;
  baseline_kind?: 'history_days' | 'annual_p25' | 'upcoming_samples';
  baseline_count?: number;
  baseline_label?: string;
  direct_min_price?: number | null;
  is_direct?: boolean | null;
  airline?: string | null;
  affiliate_url?: string | null;
}

export interface FlightSearch {
  origin: FlightEndpoint;
  destination: FlightEndpoint;
  google_flights_url: string;
  price?: FlightPriceInfo;
}

export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
  /** Korean display name; null when unmapped (fall back to English `name`). */
  name_ko?: string | null;
  /** Last day when consecutive days of one holiday are merged (e.g. Spring Festival break). */
  end_date?: string;
}

export interface HolidaySource {
  url: string;
  label: string;
  verified_at: string;
}

export interface AirportTransfer {
  airport: string;
  mode: string;
  duration: string;
  fare: string;
  note: string;
}

export interface PriceAnchor {
  item: string;
  range: string;
  basis: string;
}

export interface LocalPitfall {
  when: string;
  tip: string;
}

export interface CityFaq {
  q: string;
  a: string;
}

export interface CityGuide {
  as_of: string;
  airport_transfers: AirportTransfer[];
  price_anchors: PriceAnchor[];
  local_pitfalls: LocalPitfall[];
  faqs: CityFaq[];
}

export interface GearItem {
  id: string;
  name: string;
  reason: string;
  tag_label: string;
  price_hint: string;
  icon: string;
  tags: string[];
  url: string;
}

/** Country-specific must-have item with a destination hook (Coupang Partners link). */
export interface CountryPick {
  id: string;
  hook: string;
  why: string;
  name: string;
  price_hint?: string | null;
  url: string;
}

/** Travelpayouts brand card (Klook, Airalo, Kiwitaxi, Aviasales...) with an account-generated affiliate link. */
export interface TravelBrand {
  id: string;
  brand: string;
  badge: string;
  title: string;
  description: string;
  cta: string;
  url: string;
}

export interface TravelPartner {
  id: string;
  badge: string;
  title: string;
  description: string;
  cta: string;
  url: string;
  accent: string;
}

export interface CoupangBannerConfig {
  enabled: boolean;
  src: string;
  height: number;
}

export interface PageMeta {
  path: string;
  title: string;
  description: string;
  canonical: string;
  og_type: string;
  schema: Record<string, unknown>;
}

export interface PolicyContent {
  heading: string;
  sections: { heading: string; text: string; links: [string, string][] }[];
  page_meta: PageMeta;
}

export interface FreshnessItem {
  fetched_at: string | null;
  observed_date?: string | null;
  provider_updated_at?: string | null;
  is_stale: boolean;
  source: 'daily_cache' | 'stale_cache' | 'static_seed' | 'unavailable' | 'not_configured';
  label: string;
}

export interface DataFreshness {
  mode: string;
  schedule_label: string;
  last_sync_at: string | null;
  items: {
    weather: FreshnessItem;
    fx: FreshnessItem;
    holidays: FreshnessItem;
    flight_price: FreshnessItem;
    advisory: FreshnessItem;
  };
  realtime_policy: {
    rpm_limit: number;
    client_rpm_limit: number;
    cooldown_sec: number;
  };
}

export interface RefreshFeedback {
  status: 'refreshed' | 'cooldown' | 'rate_limited' | 'fallback_cache' | 'network_fallback';
  scope: 'weather' | 'fx' | 'all';
  refreshed: string[];
  retry_after_sec: number;
  rpm_limit?: number;
  client_rpm_limit?: number;
  message: string;
}

export interface TripRefreshResponse {
  refresh: RefreshFeedback;
  briefing: TripBriefingResponse;
}

export interface BootstrapResponse {
  page_meta: PageMeta;
  origins: OriginCountry[];
  destinations: DestinationCompact[];
  sync: {
    latest: {
      finished_at?: string;
      status?: string;
      weather_ok?: number;
      weather_total?: number;
    } | null;
    next_run_at: string | null;
    schedule_label: string;
    cache_mode?: string;
  };
  ads: {
    coupang_disclosure: string;
    coupang_banner?: CoupangBannerConfig;
    adsense_client: string;
    adsense_slot: string;
    travel_partners: TravelPartner[];
  };
  analytics?: AnalyticsConfig;
}

export interface TripBriefingResponse {
  page_meta: PageMeta;
  origin: OriginCountry;
  destination: DestinationDetail;
  plug_compatible: boolean;
  pin_fit: 'compatible' | 'adapter_needed' | 'partial';
  electrical_fit: 'compatible' | 'voltage_mismatch' | 'check_label';
  holidays_state: 'has_events' | 'unsupported' | 'unavailable' | 'confirmed_empty';
  flight_from_origin: string | null;
  /** Outbound price-tracking link only (no fares); null when origin and destination share a city. */
  flight_search: FlightSearch | null;
  weather: WeatherSnapshot | null;
  fx: FxInfo | null;
  advisory: TravelAdvisory | null;
  holidays: PublicHoliday[];
  /** Official publication used to fill or correct the feed for this country, if any. */
  holidays_source?: HolidaySource | null;
  city_guide: CityGuide | null;
  recommended_gear: GearItem[];
  country_picks: CountryPick[];
  travel_brands: TravelBrand[];
  travel_brands_disclosure: string;
  coupang_disclosure: string;
  travel_partners: TravelPartner[];
  last_sync_at: string | null;
  freshness?: DataFreshness;
}
