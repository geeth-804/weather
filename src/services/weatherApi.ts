import {
  AirQualityData,
  DailyPoint,
  GeoLocation,
  HourlyPoint,
  TempUnit,
  WeatherBundle,
} from '../types/weather';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const REVERSE_GEO_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

export const DEFAULT_LOCATIONS: GeoLocation[] = [
  {
    id: 'san-francisco-us',
    name: 'San Francisco',
    admin1: 'California',
    country: 'United States',
    countryCode: 'US',
    latitude: 37.7749,
    longitude: -122.4194,
    timezone: 'America/Los_Angeles',
  },
  {
    id: 'tokyo-jp',
    name: 'Tokyo',
    admin1: 'Tokyo',
    country: 'Japan',
    countryCode: 'JP',
    latitude: 35.6762,
    longitude: 139.6503,
    timezone: 'Asia/Tokyo',
  },
  {
    id: 'london-gb',
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    countryCode: 'GB',
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: 'Europe/London',
  },
  {
    id: 'new-york-us',
    name: 'New York',
    admin1: 'New York',
    country: 'United States',
    countryCode: 'US',
    latitude: 40.7128,
    longitude: -74.006,
    timezone: 'America/New_York',
  },
];

export const BACKDROP_IMAGES = {
  clearDay: '/src/assets/images/sky_clear_day_1797848870963.jpg',
  partlyCloudy: '/src/assets/images/sky_partly_cloudy_1797848872849.jpg',
  rainStorm: '/src/assets/images/sky_rain_storm_1797848870935.jpg',
  clearNight: '/src/assets/images/sky_clear_night_1797848873167.jpg',
  snowWinter: '/src/assets/images/sky_snow_winter_1797848873903.jpg',
} as const;

export interface WmoMeta {
  label: string;
  shortLabel: string;
  category: 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
}

const WMO_MAP: Record<number, WmoMeta> = {
  0: { label: 'Clear sky', shortLabel: 'Clear', category: 'clear' },
  1: { label: 'Mainly clear', shortLabel: 'Mostly clear', category: 'clear' },
  2: { label: 'Partly cloudy', shortLabel: 'Partly cloudy', category: 'partly' },
  3: { label: 'Overcast', shortLabel: 'Overcast', category: 'cloudy' },
  45: { label: 'Fog', shortLabel: 'Fog', category: 'fog' },
  48: { label: 'Depositing rime fog', shortLabel: 'Rime fog', category: 'fog' },
  51: { label: 'Light drizzle', shortLabel: 'Drizzle', category: 'rain' },
  53: { label: 'Moderate drizzle', shortLabel: 'Drizzle', category: 'rain' },
  55: { label: 'Dense drizzle', shortLabel: 'Heavy drizzle', category: 'rain' },
  56: { label: 'Light freezing drizzle', shortLabel: 'Freezing drizzle', category: 'snow' },
  57: { label: 'Dense freezing drizzle', shortLabel: 'Freezing drizzle', category: 'snow' },
  61: { label: 'Slight rain', shortLabel: 'Light rain', category: 'rain' },
  63: { label: 'Moderate rain', shortLabel: 'Rain', category: 'rain' },
  65: { label: 'Heavy rain', shortLabel: 'Heavy rain', category: 'rain' },
  66: { label: 'Light freezing rain', shortLabel: 'Freezing rain', category: 'snow' },
  67: { label: 'Heavy freezing rain', shortLabel: 'Freezing rain', category: 'snow' },
  71: { label: 'Slight snow fall', shortLabel: 'Light snow', category: 'snow' },
  73: { label: 'Moderate snow fall', shortLabel: 'Snow', category: 'snow' },
  75: { label: 'Heavy snow fall', shortLabel: 'Heavy snow', category: 'snow' },
  77: { label: 'Snow grains', shortLabel: 'Snow grains', category: 'snow' },
  80: { label: 'Slight rain showers', shortLabel: 'Showers', category: 'rain' },
  81: { label: 'Moderate rain showers', shortLabel: 'Showers', category: 'rain' },
  82: { label: 'Violent rain showers', shortLabel: 'Heavy showers', category: 'storm' },
  85: { label: 'Slight snow showers', shortLabel: 'Snow showers', category: 'snow' },
  86: { label: 'Heavy snow showers', shortLabel: 'Snow showers', category: 'snow' },
  95: { label: 'Thunderstorm', shortLabel: 'Thunderstorm', category: 'storm' },
  96: { label: 'Thunderstorm with slight hail', shortLabel: 'Storm & hail', category: 'storm' },
  99: { label: 'Thunderstorm with heavy hail', shortLabel: 'Severe storm', category: 'storm' },
};

export function getWeatherMeta(code: number): WmoMeta {
  return WMO_MAP[code] ?? { label: 'Variable conditions', shortLabel: 'Variable', category: 'partly' };
}

export function getBackdropForCondition(code: number, isDay: boolean): {
  src: string;
  alt: string;
  fallbackClass: string;
} {
  const { category } = getWeatherMeta(code);

  if (category === 'snow') {
    return {
      src: BACKDROP_IMAGES.snowWinter,
      alt: 'Winter snow sky above misty ridges',
      fallbackClass: 'from-slate-500 via-slate-600 to-slate-800',
    };
  }
  if (category === 'rain' || category === 'storm') {
    return {
      src: BACKDROP_IMAGES.rainStorm,
      alt: 'Overcast rain clouds above a calm sea',
      fallbackClass: 'from-slate-700 via-slate-800 to-slate-950',
    };
  }
  if (!isDay) {
    return {
      src: BACKDROP_IMAGES.clearNight,
      alt: 'Calm night sky with faint stars',
      fallbackClass: 'from-indigo-950 via-slate-900 to-slate-950',
    };
  }
  if (category === 'partly' || category === 'cloudy' || category === 'fog') {
    return {
      src: BACKDROP_IMAGES.partlyCloudy,
      alt: 'Sunlit cumulus clouds drifting across a cool blue sky',
      fallbackClass: 'from-sky-700 via-slate-600 to-slate-800',
    };
  }
  return {
    src: BACKDROP_IMAGES.clearDay,
    alt: 'Clear blue daylight sky with soft cirrus clouds',
    fallbackClass: 'from-sky-600 via-blue-700 to-slate-900',
  };
}

export async function searchCities(
  query: string,
  signal?: AbortSignal
): Promise<GeoLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = new URL(GEOCODING_URL);
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const res = await fetch(url.toString(), { signal });
  if (!res.ok) {
    throw new Error('Could not search locations right now.');
  }

  const data = await res.json();
  if (!Array.isArray(data.results)) return [];

  return data.results.map((item: {
    id: number;
    name: string;
    admin1?: string;
    country?: string;
    country_code?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }) => ({
    id: `${item.id ?? `${item.latitude.toFixed(3)}-${item.longitude.toFixed(3)}`}`,
    name: item.name,
    admin1: item.admin1,
    country: item.country || item.country_code || 'Unknown',
    countryCode: item.country_code,
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone,
  }));
}

export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<GeoLocation> {
  try {
    const url = new URL(REVERSE_GEO_URL);
    url.searchParams.set('latitude', String(latitude));
    url.searchParams.set('longitude', String(longitude));
    url.searchParams.set('localityLanguage', 'en');

    const res = await fetch(url.toString());
    if (res.ok) {
      const data = await res.json();
      const city = data.city || data.locality || data.principalSubdivision || 'Current Location';
      return {
        id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
        name: city,
        admin1: data.principalSubdivision && data.principalSubdivision !== city
          ? data.principalSubdivision
          : undefined,
        country: data.countryName || '',
        countryCode: data.countryCode,
        latitude,
        longitude,
      };
    }
  } catch {
    // Fall back to coordinate label cleanly if reverse geocoding fails
  }

  return {
    id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
    name: 'Current Location',
    country: `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`,
    latitude,
    longitude,
  };
}

export async function fetchWeatherBundle(
  location: GeoLocation,
  signal?: AbortSignal
): Promise<WeatherBundle> {
  const forecastUrl = new URL(FORECAST_URL);
  forecastUrl.searchParams.set('latitude', location.latitude.toFixed(4));
  forecastUrl.searchParams.set('longitude', location.longitude.toFixed(4));
  forecastUrl.searchParams.set(
    'current',
    [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'weather_code',
      'cloud_cover',
      'pressure_msl',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(',')
  );
  forecastUrl.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'relative_humidity_2m',
      'dew_point_2m',
      'apparent_temperature',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'visibility',
      'wind_speed_10m',
      'wind_direction_10m',
      'uv_index',
      'is_day',
    ].join(',')
  );
  forecastUrl.searchParams.set(
    'daily',
    [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_max',
      'apparent_temperature_min',
      'sunrise',
      'sunset',
      'uv_index_max',
      'precipitation_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_gusts_10m_max',
      'wind_direction_10m_dominant',
    ].join(',')
  );
  forecastUrl.searchParams.set('timezone', 'auto');
  forecastUrl.searchParams.set('forecast_days', '7');

  const aqUrl = new URL(AIR_QUALITY_URL);
  aqUrl.searchParams.set('latitude', location.latitude.toFixed(4));
  aqUrl.searchParams.set('longitude', location.longitude.toFixed(4));
  aqUrl.searchParams.set(
    'current',
    ['us_aqi', 'european_aqi', 'pm10', 'pm2_5', 'ozone', 'nitrogen_dioxide'].join(',')
  );
  aqUrl.searchParams.set('timezone', 'auto');

  const [forecastRes, aqRes] = await Promise.all([
    fetch(forecastUrl.toString(), { signal }),
    fetch(aqUrl.toString(), { signal }).catch(() => null),
  ]);

  if (!forecastRes.ok) {
    throw new Error('Unable to load weather forecast data from the API.');
  }

  const fData = await forecastRes.json();
  let airQuality: AirQualityData = {
    usAqi: null,
    europeanAqi: null,
    pm25: null,
    pm10: null,
    ozone: null,
    nitrogenDioxide: null,
  };

  if (aqRes && aqRes.ok) {
    try {
      const aqData = await aqRes.json();
      if (aqData?.current) {
        airQuality = {
          usAqi: typeof aqData.current.us_aqi === 'number' ? aqData.current.us_aqi : null,
          europeanAqi:
            typeof aqData.current.european_aqi === 'number' ? aqData.current.european_aqi : null,
          pm25: typeof aqData.current.pm2_5 === 'number' ? aqData.current.pm2_5 : null,
          pm10: typeof aqData.current.pm10 === 'number' ? aqData.current.pm10 : null,
          ozone: typeof aqData.current.ozone === 'number' ? aqData.current.ozone : null,
          nitrogenDioxide:
            typeof aqData.current.nitrogen_dioxide === 'number'
              ? aqData.current.nitrogen_dioxide
              : null,
        };
      }
    } catch {
      // Leave air quality fields null if payload is malformed
    }
  }

  const allHourlyTimes: string[] = fData.hourly?.time ?? [];
  const currentTimeStr: string = fData.current?.time ?? '';
  const currentHourPrefix = currentTimeStr.slice(0, 13); // YYYY-MM-DDTHH
  let startIdx = allHourlyTimes.findIndex((t) => t.startsWith(currentHourPrefix));
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyPoint[] = allHourlyTimes
    .slice(startIdx, startIdx + 24)
    .map((time, offset) => {
      const i = startIdx + offset;
      return {
        time,
        temperature: fData.hourly.temperature_2m?.[i] ?? 0,
        apparentTemperature: fData.hourly.apparent_temperature?.[i] ?? 0,
        relativeHumidity: fData.hourly.relative_humidity_2m?.[i] ?? 0,
        dewPoint: fData.hourly.dew_point_2m?.[i] ?? 0,
        precipitationProbability: fData.hourly.precipitation_probability?.[i] ?? 0,
        precipitation: fData.hourly.precipitation?.[i] ?? 0,
        weatherCode: fData.hourly.weather_code?.[i] ?? 0,
        visibility: fData.hourly.visibility?.[i] ?? 10000,
        windSpeed: fData.hourly.wind_speed_10m?.[i] ?? 0,
        windDirection: fData.hourly.wind_direction_10m?.[i] ?? 0,
        uvIndex: fData.hourly.uv_index?.[i] ?? 0,
        isDay: fData.hourly.is_day?.[i] === 1,
      };
    });

  const dailyTimes: string[] = fData.daily?.time ?? [];
  const daily: DailyPoint[] = dailyTimes.map((date, i) => ({
    date,
    weatherCode: fData.daily.weather_code?.[i] ?? 0,
    temperatureMax: fData.daily.temperature_2m_max?.[i] ?? 0,
    temperatureMin: fData.daily.temperature_2m_min?.[i] ?? 0,
    apparentTemperatureMax: fData.daily.apparent_temperature_max?.[i] ?? 0,
    apparentTemperatureMin: fData.daily.apparent_temperature_min?.[i] ?? 0,
    sunrise: fData.daily.sunrise?.[i] ?? '',
    sunset: fData.daily.sunset?.[i] ?? '',
    uvIndexMax: fData.daily.uv_index_max?.[i] ?? 0,
    precipitationSum: fData.daily.precipitation_sum?.[i] ?? 0,
    precipitationProbabilityMax: fData.daily.precipitation_probability_max?.[i] ?? 0,
    windSpeedMax: fData.daily.wind_speed_10m_max?.[i] ?? 0,
    windGustsMax: fData.daily.wind_gusts_10m_max?.[i] ?? 0,
    windDirectionDominant: fData.daily.wind_direction_10m_dominant?.[i] ?? 0,
  }));

  const currentHour = hourly[0];

  return {
    location: {
      ...location,
      timezone: fData.timezone || location.timezone,
    },
    timezone: fData.timezone || 'UTC',
    timezoneAbbreviation: fData.timezone_abbreviation || '',
    utcOffsetSeconds: fData.utc_offset_seconds ?? 0,
    elevation: typeof fData.elevation === 'number' ? Math.round(fData.elevation) : 0,
    current: {
      time: currentTimeStr,
      temperature: fData.current.temperature_2m,
      apparentTemperature: fData.current.apparent_temperature,
      relativeHumidity: fData.current.relative_humidity_2m,
      isDay: fData.current.is_day === 1,
      precipitation: fData.current.precipitation ?? 0,
      weatherCode: fData.current.weather_code ?? 0,
      cloudCover: fData.current.cloud_cover ?? 0,
      pressureMsl: fData.current.pressure_msl ?? 1013,
      windSpeed: fData.current.wind_speed_10m ?? 0,
      windDirection: fData.current.wind_direction_10m ?? 0,
      windGusts: fData.current.wind_gusts_10m ?? 0,
      dewPoint: currentHour?.dewPoint ?? 0,
      visibility: currentHour?.visibility ?? 10000,
      uvIndex: currentHour?.uvIndex ?? 0,
    },
    hourly,
    daily,
    airQuality,
    fetchedAt: Date.now(),
  };
}

// Conversion & formatting helpers

export function convertTemp(celsius: number, unit: TempUnit): number {
  return unit === 'F' ? celsius * (9 / 5) + 32 : celsius;
}

export function formatTemp(celsius: number, unit: TempUnit): string {
  return `${Math.round(convertTemp(celsius, unit))}°`;
}

export function formatWind(kmh: number, unit: TempUnit): { value: string; unitLabel: string } {
  if (unit === 'F') {
    return { value: Math.round(kmh * 0.621371).toString(), unitLabel: 'mph' };
  }
  return { value: Math.round(kmh).toString(), unitLabel: 'km/h' };
}

export function formatVisibility(meters: number, unit: TempUnit): { value: string; unitLabel: string } {
  if (unit === 'F') {
    const miles = meters / 1609.344;
    return { value: miles >= 10 ? Math.round(miles).toString() : miles.toFixed(1), unitLabel: 'mi' };
  }
  const km = meters / 1000;
  return { value: km >= 10 ? Math.round(km).toString() : km.toFixed(1), unitLabel: 'km' };
}

export function formatPrecip(mm: number, unit: TempUnit): string {
  if (unit === 'F') {
    return `${(mm * 0.0393701).toFixed(mm > 0 && mm < 0.3 ? 2 : 2)} in`;
  }
  return `${mm.toFixed(1)} mm`;
}

export function getCompassLabel(degrees: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16;
  return dirs[idx];
}

export function getUvRating(uv: number): string {
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very high';
  return 'Extreme';
}

export function getAqiRating(usAqi: number | null): {
  label: string;
  description: string;
  textClass: string;
  barColor: string;
} {
  if (usAqi === null) {
    return {
      label: 'Unavailable',
      description: 'No air quality reading reported for this location.',
      textClass: 'text-slate-500 dark:text-slate-400',
      barColor: '#94a3b8',
    };
  }
  if (usAqi <= 50) {
    return {
      label: 'Good',
      description: 'Clean air with little to no health risk.',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barColor: '#10b981',
    };
  }
  if (usAqi <= 100) {
    return {
      label: 'Moderate',
      description: 'Acceptable quality; unusually sensitive individuals should limit prolonged outdoor exertion.',
      textClass: 'text-amber-700 dark:text-amber-400',
      barColor: '#f59e0b',
    };
  }
  if (usAqi <= 150) {
    return {
      label: 'Sensitive groups',
      description: 'Active children and adults with respiratory conditions should reduce heavy outdoor effort.',
      textClass: 'text-orange-700 dark:text-orange-400',
      barColor: '#f97316',
    };
  }
  if (usAqi <= 200) {
    return {
      label: 'Unhealthy',
      description: 'Everyone may experience mild effects; sensitive groups should remain indoors.',
      textClass: 'text-rose-700 dark:text-rose-400',
      barColor: '#ef4444',
    };
  }
  return {
    label: 'Very unhealthy',
    description: 'Health alert: limit all outdoor physical activity.',
    textClass: 'text-red-800 dark:text-red-400',
    barColor: '#b91c1c',
  };
}

export function formatHourLabel(isoLocal: string, index: number): string {
  if (index === 0) return 'Now';
  const hourStr = isoLocal.slice(11, 13);
  const hour = Number.parseInt(hourStr, 10);
  if (Number.isNaN(hour)) return isoLocal;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

export function formatLocalTime(isoLocal: string): string {
  // Format "2026-12-21T14:30" -> "2:30 PM"
  const timePart = isoLocal.slice(11, 16);
  const [hStr, mStr] = timePart.split(':');
  const h = Number.parseInt(hStr, 10);
  if (Number.isNaN(h) || !mStr) return timePart;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function formatLocalDateHeading(isoLocal: string): string {
  const [y, m, d] = isoLocal.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return isoLocal;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDayName(dateStr: string, index: number): { day: string; shortDate: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const shortDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
  if (index === 0) return { day: 'Today', shortDate };
  if (index === 1) return { day: 'Tomorrow', shortDate };
  const day = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
  return { day, shortDate };
}

export function formatCoords(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
}
