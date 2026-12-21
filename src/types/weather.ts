export type TempUnit = 'C' | 'F';
export type ThemeMode = 'light' | 'dark';
export type HourlyMetric = 'temperature' | 'precipitation' | 'wind' | 'uv';

export interface GeoLocation {
  id: string;
  name: string;
  admin1?: string;
  country: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface CurrentWeather {
  time: string;
  temperature: number; // °C
  apparentTemperature: number; // °C
  relativeHumidity: number; // %
  isDay: boolean;
  precipitation: number; // mm
  weatherCode: number;
  cloudCover: number; // %
  pressureMsl: number; // hPa
  windSpeed: number; // km/h
  windDirection: number; // degrees
  windGusts: number; // km/h
  dewPoint: number; // °C (derived from current hour)
  visibility: number; // meters (derived from current hour)
  uvIndex: number; // derived from current hour
}

export interface HourlyPoint {
  time: string; // ISO local string from API
  temperature: number; // °C
  apparentTemperature: number; // °C
  relativeHumidity: number; // %
  dewPoint: number; // °C
  precipitationProbability: number; // %
  precipitation: number; // mm
  weatherCode: number;
  visibility: number; // m
  windSpeed: number; // km/h
  windDirection: number; // degrees
  uvIndex: number;
  isDay: boolean;
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  weatherCode: number;
  temperatureMax: number; // °C
  temperatureMin: number; // °C
  apparentTemperatureMax: number; // °C
  apparentTemperatureMin: number; // °C
  sunrise: string;
  sunset: string;
  uvIndexMax: number;
  precipitationSum: number; // mm
  precipitationProbabilityMax: number; // %
  windSpeedMax: number; // km/h
  windGustsMax: number; // km/h
  windDirectionDominant: number; // degrees
}

export interface AirQualityData {
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  nitrogenDioxide: number | null;
}

export interface WeatherBundle {
  location: GeoLocation;
  timezone: string;
  timezoneAbbreviation: string;
  utcOffsetSeconds: number;
  elevation: number;
  current: CurrentWeather;
  hourly: HourlyPoint[]; // Next 24 hours starting at current hour
  daily: DailyPoint[]; // 7 days
  airQuality: AirQualityData;
  fetchedAt: number;
}
