import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Droplets,
  Eye,
  Gauge,
  Loader2,
  Moon,
  Navigation,
  RefreshCw,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import { AirQualityCard } from './components/AirQualityCard';
import { DailyForecastList } from './components/DailyForecastList';
import { HourlyChart } from './components/HourlyChart';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PublisherCard } from './components/PublisherCard';
import { SearchBar } from './components/SearchBar';
import { SolarCompassPanel } from './components/SolarCompassPanel';
import { WeatherIcon } from './components/WeatherIcon';
import {
  DEFAULT_LOCATIONS,
  convertTemp,
  fetchWeatherBundle,
  formatCoords,
  formatLocalDateHeading,
  formatLocalTime,
  formatTemp,
  formatVisibility,
  formatWind,
  getBackdropForCondition,
  getCompassLabel,
  getUvRating,
  getWeatherMeta,
  reverseGeocode,
} from './services/weatherApi';
import { GeoLocation, TempUnit, ThemeMode, WeatherBundle } from './types/weather';

const STORAGE_KEYS = {
  unit: 'meridian_unit',
  theme: 'meridian_theme',
  saved: 'meridian_saved_locations',
  active: 'meridian_active_location',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [unit, setUnit] = useState<TempUnit>(() => readStorage<TempUnit>(STORAGE_KEYS.unit, 'C'));
  const [theme, setTheme] = useState<ThemeMode>(() =>
    readStorage<ThemeMode>(STORAGE_KEYS.theme, 'light')
  );
  const [savedLocations, setSavedLocations] = useState<GeoLocation[]>(() => {
    const stored = readStorage<GeoLocation[]>(STORAGE_KEYS.saved, DEFAULT_LOCATIONS);
    return Array.isArray(stored) && stored.length > 0 ? stored : DEFAULT_LOCATIONS;
  });
  const [activeLocation, setActiveLocation] = useState<GeoLocation>(() => {
    const stored = readStorage<GeoLocation | null>(STORAGE_KEYS.active, null);
    return stored && typeof stored.latitude === 'number' ? stored : DEFAULT_LOCATIONS[0];
  });

  const [weather, setWeather] = useState<WeatherBundle | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState<boolean>(false);

  // Sync Tailwind v4 class-based dark mode
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.unit, JSON.stringify(unit));
    } catch {
      // Ignore storage quota errors
    }
  }, [unit]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(savedLocations));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedLocations]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.active, JSON.stringify(activeLocation));
    } catch {
      // Ignore storage quota errors
    }
  }, [activeLocation]);

  const loadWeather = useCallback(
    async (loc: GeoLocation, options?: { silent?: boolean; signal?: AbortSignal }) => {
      if (options?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const bundle = await fetchWeatherBundle(loc, options?.signal);
        setWeather(bundle);
        setBackdropFailed(false);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Could not retrieve live weather data. Check your connection and try again.');
        }
      } finally {
        if (!options?.signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadWeather(activeLocation, { signal: controller.signal });
    return () => controller.abort();
  }, [activeLocation, loadWeather]);

  // Auto-dismiss transient inline notices
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const savedIds = useMemo(() => new Set(savedLocations.map((l) => l.id)), [savedLocations]);
  const isCurrentPinned = savedIds.has(activeLocation.id);

  function handleSelectLocation(loc: GeoLocation) {
    setActiveLocation(loc);
    setNotice(null);
  }

  function handleTogglePin(loc: GeoLocation) {
    setSavedLocations((prev) => {
      if (prev.some((item) => item.id === loc.id)) {
        return prev.filter((item) => item.id !== loc.id);
      }
      return [loc, ...prev].slice(0, 8);
    });
  }

  function handleRemoveSaved(id: string) {
    setSavedLocations((prev) => prev.filter((item) => item.id !== id));
  }

  function handleLocateMe() {
    if (!navigator.geolocation) {
      setNotice('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resolved = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
          setActiveLocation(resolved);
        } catch {
          setNotice('Unable to resolve your location name.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setNotice('Location access was denied. Search for any city above instead.');
      },
      { timeout: 10000, maximumAge: 300000 }
    );
  }

  const backdrop = weather
    ? getBackdropForCondition(weather.current.weatherCode, weather.current.isDay)
    : getBackdropForCondition(0, theme === 'light');

  const today = weather?.daily[0];
  const currentMeta = weather ? getWeatherMeta(weather.current.weatherCode) : null;
  const currentWind = weather ? formatWind(weather.current.windSpeed, unit) : null;
  const currentVis = weather ? formatVisibility(weather.current.visibility, unit) : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f8fb] dark:bg-[#090e18] text-slate-900 dark:text-slate-100">
      {/* Strict 3-zone top bar contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#f6f8fb]/90 dark:bg-[#090e18]/90 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Meridian
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#overview"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#hourly"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Hourly
            </a>
            <a
              href="#daily"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              7-Day
            </a>
            <a
              href="#atmosphere"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Atmosphere
            </a>
          </nav>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {locating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {locating ? 'Locating...' : 'Locate Me'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {/* Workspace Toolbar: Search, Saved Locations, Unit & Theme Controls */}
        <section
          aria-label="Location and display controls"
          className="flex flex-col gap-3.5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <SearchBar onSelect={handleSelectLocation} savedIds={savedIds} />

            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
              {/* Unit Segmented Control */}
              <div
                role="group"
                aria-label="Temperature units"
                className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90"
              >
                <button
                  type="button"
                  onClick={() => setUnit('C')}
                  aria-pressed={unit === 'C'}
                  className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    unit === 'C'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  °C
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('F')}
                  aria-pressed={unit === 'F'}
                  className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    unit === 'F'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  °F
                </button>
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                    Dark
                  </>
                ) : (
                  <>
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                    Light
                  </>
                )}
              </button>

              <PWAInstallButton />
            </div>
          </div>

          {/* Saved cities quick switcher */}
          {savedLocations.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
              {savedLocations.map((loc) => {
                const isActive = loc.id === activeLocation.id;
                return (
                  <div
                    key={loc.id}
                    className={`group inline-flex items-center rounded-md border transition-colors shrink-0 ${
                      isActive
                        ? 'border-slate-900 dark:border-slate-200 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectLocation(loc)}
                      className="pl-3 pr-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      {loc.name}
                    </button>
                    {savedLocations.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSaved(loc.id)}
                        aria-label={`Remove ${loc.name} from pinned locations`}
                        className={`pr-2 py-1.5 transition-opacity cursor-pointer ${
                          isActive
                            ? 'text-white/70 hover:text-white dark:text-slate-900/60 dark:hover:text-slate-900'
                            : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900/60 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
            >
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
                className="text-amber-700 dark:text-amber-400 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* Error State */}
        {error && !loading && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Forecast unavailable
              </h2>
              <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => loadWeather(activeLocation)}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-rose-700 text-white hover:bg-rose-800 transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading Skeleton matching final geometry */}
        {loading && !weather && (
          <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading weather data">
            <div className="h-[260px] md:h-[300px] rounded-xl bg-slate-200 dark:bg-slate-800/80" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="h-24 bg-white dark:bg-slate-900" />
              ))}
            </div>
            <div className="h-[340px] rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 h-[420px] rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
              <div className="lg:col-span-5 h-[420px] rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
            </div>
          </div>
        )}

        {/* Main Weather Content */}
        {weather && currentMeta && currentWind && currentVis && (
          <div
            className={`space-y-6 transition-opacity duration-200 ${
              loading ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {/* Hero Current Conditions Banner */}
            <section
              id="overview"
              className={`relative rounded-xl overflow-hidden min-h-[268px] md:min-h-[300px] flex flex-col justify-between bg-gradient-to-br ${backdrop.fallbackClass}`}
            >
              {!backdropFailed && (
                <img
                  src={backdrop.src}
                  alt={backdrop.alt}
                  referrerPolicy="no-referrer"
                  onError={() => setBackdropFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              {/* Measured contrast scrim ensuring crisp legibility across all sky brightness */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/42 to-slate-950/38"
              />

              {/* Top metadata & actions */}
              <div className="relative z-10 p-6 md:p-8 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white text-balance">
                    {weather.location.name}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-white/80">
                    <span>
                      {[weather.location.admin1, weather.location.country]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatLocalDateHeading(weather.current.time)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatLocalTime(weather.current.time)}
                      {weather.timezoneAbbreviation ? ` ${weather.timezoneAbbreviation}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePin(weather.location)}
                    aria-pressed={isCurrentPinned}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-xs font-medium text-white border border-white/20 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isCurrentPinned ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Pinned
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                        Pin City
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadWeather(activeLocation, { silent: true })}
                    disabled={refreshing}
                    aria-label="Refresh weather data"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-xs font-medium text-white border border-white/20 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Refresh
                  </button>
                </div>
              </div>

              {/* Bottom primary temperature anchor */}
              <div className="relative z-10 p-6 md:p-8 pt-4 flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="flex items-end gap-5">
                  <div className="font-mono text-6xl sm:text-7xl font-semibold tracking-tight leading-none text-white tabular-nums">
                    {formatTemp(weather.current.temperature, unit)}
                  </div>
                  <div className="pb-1 space-y-1">
                    <div className="flex items-center gap-2 text-lg font-medium text-white">
                      <WeatherIcon
                        code={weather.current.weatherCode}
                        isDay={weather.current.isDay}
                        className="w-5 h-5 text-white/95"
                      />
                      <span>{currentMeta.label}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs sm:text-sm text-white/80 tabular-nums">
                      <span>
                        Feels like {formatTemp(weather.current.apparentTemperature, unit)}
                      </span>
                      {today && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>High {formatTemp(today.temperatureMax, unit)}</span>
                          <span aria-hidden="true">·</span>
                          <span>Low {formatTemp(today.temperatureMin, unit)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="font-mono text-xs text-white/70 tabular-nums flex flex-wrap items-center gap-x-2.5">
                  <span>{formatCoords(weather.location.latitude, weather.location.longitude)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Elev {weather.elevation} m</span>
                  <span aria-hidden="true">·</span>
                  <span>UV {weather.current.uvIndex.toFixed(1)} ({getUvRating(weather.current.uvIndex)})</span>
                </div>
              </div>
            </section>

            {/* Full-width 4-column Key Metric Strip */}
            <section
              aria-label="Current conditions breakdown"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 lg:divide-x divide-slate-100 dark:divide-slate-800"
            >
              <div className="p-5 flex flex-col justify-between gap-2 border-r lg:border-r-0 border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <span>Humidity</span>
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(weather.current.relativeHumidity)}
                  <span className="text-xs font-normal text-slate-400 dark:text-slate-500 ml-1">%</span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Dew point {Math.round(convertTemp(weather.current.dewPoint, unit))}°{unit}
                </div>
              </div>

              <div className="p-5 flex flex-col justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Wind className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>Wind</span>
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {currentWind.value}
                  <span className="text-xs font-normal text-slate-400 dark:text-slate-500 ml-1">
                    {currentWind.unitLabel}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {getCompassLabel(weather.current.windDirection)} · Gusts{' '}
                  {formatWind(weather.current.windGusts, unit).value} {currentWind.unitLabel}
                </div>
              </div>

              <div className="p-5 flex flex-col justify-between gap-2 border-r lg:border-r-0 border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Gauge className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span>Pressure</span>
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(weather.current.pressureMsl)}
                  <span className="text-xs font-normal text-slate-400 dark:text-slate-500 ml-1">hPa</span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {weather.current.pressureMsl >= 1020
                    ? 'High pressure system'
                    : weather.current.pressureMsl <= 1005
                      ? 'Low pressure system'
                      : 'Near standard sea level'}
                </div>
              </div>

              <div className="p-5 flex flex-col justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Visibility</span>
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {currentVis.value}
                  <span className="text-xs font-normal text-slate-400 dark:text-slate-500 ml-1">
                    {currentVis.unitLabel}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Cloud cover {Math.round(weather.current.cloudCover)}%
                </div>
              </div>
            </section>

            {/* Interactive 24-Hour Forecast Chart */}
            <HourlyChart hourly={weather.hourly} unit={unit} />

            {/* Balanced 2-Column Secondary Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7">
                <DailyForecastList daily={weather.daily} unit={unit} />
              </div>

              <div className="lg:col-span-5 space-y-4">
                <SolarCompassPanel current={weather.current} today={today} unit={unit} />
                <AirQualityCard
                  airQuality={weather.airQuality}
                  dewPointC={weather.current.dewPoint}
                  cloudCover={weather.current.cloudCover}
                  unitLabel={unit}
                  convertTemp={(c) => convertTemp(c, unit)}
                />
              </div>
            </div>
          </div>
        )}

        <PublisherCard />
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 mt-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium text-slate-700 dark:text-slate-300">Meridian Weather</span>
            <span aria-hidden="true">·</span>
            <span>Live forecast &amp; air quality data from Open-Meteo</span>
          </div>
          {weather && (
            <div className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
              Updated{' '}
              {new Date(weather.fetchedAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </div>
          )}
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
