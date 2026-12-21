import { useState } from 'react';
import { ChevronDown, Droplets, Sunrise, Sunset, Wind } from 'lucide-react';
import {
  formatDayName,
  formatLocalTime,
  formatPrecip,
  formatTemp,
  formatWind,
  getCompassLabel,
  getUvRating,
  getWeatherMeta,
} from '../services/weatherApi';
import { DailyPoint, TempUnit } from '../types/weather';
import { WeatherIcon } from './WeatherIcon';

interface DailyForecastListProps {
  daily: DailyPoint[];
  unit: TempUnit;
}

export function DailyForecastList({ daily, unit }: DailyForecastListProps) {
  const [expandedDate, setExpandedDate] = useState<string | null>(daily[0]?.date ?? null);

  if (daily.length === 0) return null;

  const weekMin = Math.min(...daily.map((d) => d.temperatureMin));
  const weekMax = Math.max(...daily.map((d) => d.temperatureMax));
  const totalSpan = Math.max(1, weekMax - weekMin);

  return (
    <section
      id="daily"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 flex flex-col"
    >
      <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          7-Day Outlook
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Week range {formatTemp(weekMin, unit)} to {formatTemp(weekMax, unit)}
        </span>
      </div>

      <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {daily.map((day, idx) => {
          const { day: label, shortDate } = formatDayName(day.date, idx);
          const meta = getWeatherMeta(day.weatherCode);
          const leftPct = ((day.temperatureMin - weekMin) / totalSpan) * 100;
          const widthPct = Math.max(
            6,
            ((day.temperatureMax - day.temperatureMin) / totalSpan) * 100
          );
          const isOpen = expandedDate === day.date;
          const maxWind = formatWind(day.windSpeedMax, unit);
          const gusts = formatWind(day.windGustsMax, unit);

          return (
            <li key={day.date}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setExpandedDate(isOpen ? null : day.date)}
                className="w-full py-3.5 px-2 -mx-2 rounded-lg grid grid-cols-[minmax(88px,1.15fr)_auto_minmax(100px,1.6fr)_auto] items-center gap-3 md:gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                {/* Day & condition */}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-tight">
                    {label}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {shortDate} · {meta.shortLabel}
                  </div>
                </div>

                {/* Icon & precip chance */}
                <div className="flex items-center gap-2 shrink-0 w-16">
                  <WeatherIcon
                    code={day.weatherCode}
                    isDay
                    className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0"
                  />
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      day.precipitationProbabilityMax >= 25
                        ? 'text-sky-600 dark:text-sky-400 font-medium'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {day.precipitationProbabilityMax}%
                  </span>
                </div>

                {/* Shared-scale min/max temperature bar */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 w-7 text-right shrink-0">
                    {formatTemp(day.temperatureMin, unit)}
                  </span>
                  <div className="relative h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 rounded-full"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        background:
                          'linear-gradient(90deg, #38bdf8 0%, #0284c7 45%, #f59e0b 100%)',
                      }}
                    />
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 w-7 shrink-0">
                    {formatTemp(day.temperatureMax, unit)}
                  </span>
                </div>

                <ChevronDown
                  className={`w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isOpen && (
                <div className="pb-4 pt-1 px-2 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 text-xs border-t border-dashed border-slate-100 dark:border-slate-800/70">
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                      Precipitation
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200 font-medium">
                      {formatPrecip(day.precipitationSum, unit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                      <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                      Wind / Gusts
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200 font-medium">
                      {maxWind.value} / {gusts.value} {maxWind.unitLabel}{' '}
                      {getCompassLabel(day.windDirectionDominant)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500">Peak UV Index</div>
                    <div className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200 font-medium">
                      {day.uvIndexMax.toFixed(1)} · {getUvRating(day.uvIndexMax)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Sunrise className="w-3.5 h-3.5" aria-hidden="true" />
                        Sun
                      </span>
                      <Sunset className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200 font-medium">
                      {formatLocalTime(day.sunrise)} – {formatLocalTime(day.sunset)}
                    </div>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
