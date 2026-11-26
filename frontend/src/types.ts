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

export interface TravelAdvisory {
  country_code: string;
  fetched_at: string;
  us_level: number | null;
  us_title: string | null;
  us_updated_at: string | null;
  us_link: string | null;
  mofa_level: number | null;
  mofa_summary: string | null;
}

export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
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

export interface BootstrapResponse {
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
  };
  ads: {
    coupang_disclosure: string;
    coupang_banner?: CoupangBannerConfig;
    adsense_client: string;
    adsense_slot: string;
    travel_partners: TravelPartner[];
  };
}

export interface TripBriefingResponse {
  origin: OriginCountry;
  destination: DestinationDetail;
  plug_compatible: boolean;
  weather: WeatherSnapshot | null;
  fx: FxInfo | null;
  advisory: TravelAdvisory | null;
  holidays: PublicHoliday[];
  recommended_gear: GearItem[];
  coupang_disclosure: string;
  travel_partners: TravelPartner[];
  last_sync_at: string | null;
}
