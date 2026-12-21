import { useMemo, useState } from 'react';
import {
  convertTemp,
  formatHourLabel,
  formatPrecip,
  formatWind,
  getCompassLabel,
  getUvRating,
  getWeatherMeta,
} from '../services/weatherApi';
import { HourlyMetric, HourlyPoint, TempUnit } from '../types/weather';
import { WeatherIcon } from './WeatherIcon';

interface HourlyChartProps {
  hourly: HourlyPoint[];
  unit: TempUnit;
}

const METRIC_OPTIONS: { id: HourlyMetric; label: string }[] = [
  { id: 'temperature', label: 'Temperature' },
  { id: 'precipitation', label: 'Precipitation' },
  { id: 'wind', label: 'Wind' },
  { id: 'uv', label: 'UV Index' },
];

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function HourlyChart({ hourly, unit }: HourlyChartProps) {
  const [metric, setMetric] = useState<HourlyMetric>('temperature');
  const [hoverIdx, setHoverIdx] = useState<number>(0);

  const width = 920;
  const height = 220;
  const padLeft = 44;
  const padRight = 22;
  const padTop = 26;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const series = useMemo(() => {
    return hourly.map((h) => {
      if (metric === 'temperature') return convertTemp(h.temperature, unit);
      if (metric === 'precipitation') return h.precipitationProbability;
      if (metric === 'wind') return unit === 'F' ? h.windSpeed * 0.621371 : h.windSpeed;
      return h.uvIndex;
    });
  }, [hourly, metric, unit]);

  const feelsSeries = useMemo(
    () => hourly.map((h) => convertTemp(h.apparentTemperature, unit)),
    [hourly, unit]
  );

  const { minVal, maxVal, tickValues } = useMemo(() => {
    if (metric === 'precipitation') {
      return { minVal: 0, maxVal: 100, tickValues: [0, 50, 100] };
    }
    if (metric === 'uv') {
      const peak = Math.max(8, ...series);
      const top = Math.ceil(peak / 2) * 2;
      return { minVal: 0, maxVal: top, tickValues: [0, top / 2, top] };
    }
    if (metric === 'wind') {
      const peak = Math.max(15, ...series);
      const top = Math.ceil(peak / 10) * 10;
      return { minVal: 0, maxVal: top, tickValues: [0, Math.round(top / 2), top] };
    }
    const combined = [...series, ...feelsSeries];
    const lo = Math.floor(Math.min(...combined) - 1.5);
    const hi = Math.ceil(Math.max(...combined) + 1.5);
    const span = Math.max(4, hi - lo);
    return { minVal: lo, maxVal: lo + span, tickValues: [lo, Math.round(lo + span / 2), lo + span] };
  }, [metric, series, feelsSeries]);

  const getX = (i: number) =>
    hourly.length <= 1 ? padLeft : padLeft + (i / (hourly.length - 1)) * innerW;

  const getY = (val: number) => {
    const ratio = (val - minVal) / Math.max(0.001, maxVal - minVal);
    return padTop + innerH - Math.max(0, Math.min(1, ratio)) * innerH;
  };

  const mainPoints = series.map((v, i) => ({ x: getX(i), y: getY(v) }));
  const feelsPoints = feelsSeries.map((v, i) => ({ x: getX(i), y: getY(v) }));
  const mainPath = buildSmoothPath(mainPoints);
  const feelsPath = buildSmoothPath(feelsPoints);
  const areaPath =
    mainPoints.length > 1
      ? `${mainPath} L ${mainPoints[mainPoints.length - 1].x.toFixed(2)} ${(padTop + innerH).toFixed(2)} L ${mainPoints[0].x.toFixed(2)} ${(padTop + innerH).toFixed(2)} Z`
      : '';

  const accentHex =
    metric === 'temperature'
      ? '#0284c7'
      : metric === 'precipitation'
        ? '#2563eb'
        : metric === 'wind'
          ? '#0d9488'
          : '#d97706';

  const safeHover = Math.min(Math.max(0, hoverIdx), Math.max(0, hourly.length - 1));
  const activeHour = hourly[safeHover];
  const activePoint = mainPoints[safeHover];

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width;
    const svgX = xRatio * width;
    const rawIdx = ((svgX - padLeft) / innerW) * (hourly.length - 1);
    const clamped = Math.max(0, Math.min(hourly.length - 1, Math.round(rawIdx)));
    setHoverIdx(clamped);
  };

  if (hourly.length === 0) return null;

  const activeWind = activeHour ? formatWind(activeHour.windSpeed, unit) : null;

  return (
    <section
      id="hourly"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Next 24 Hours
          </h2>
          {activeHour && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {formatHourLabel(activeHour.time, safeHover)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{getWeatherMeta(activeHour.weatherCode).shortLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {Math.round(convertTemp(activeHour.temperature, unit))}°{unit}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Feels {Math.round(convertTemp(activeHour.apparentTemperature, unit))}°
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {activeHour.precipitationProbability}% rain ({formatPrecip(activeHour.precipitation, unit)})
              </span>
              {activeWind && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Wind {activeWind.value} {activeWind.unitLabel} {getCompassLabel(activeHour.windDirection)}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                UV {activeHour.uvIndex.toFixed(1)} ({getUvRating(activeHour.uvIndex)})
              </span>
            </div>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Hourly metric"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 self-start sm:self-auto shrink-0"
        >
          {METRIC_OPTIONS.map((opt) => {
            const active = opt.id === metric;
            return (
              <button
                key={opt.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setMetric(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block cursor-crosshair select-none touch-pan-y"
          role="img"
          aria-label={`24-hour ${metric} forecast chart`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
        >
          <defs>
            <linearGradient id={`area-grad-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentHex} stopOpacity="0.22" />
              <stop offset="100%" stopColor={accentHex} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal hairline gridlines & axis labels */}
          {tickValues.map((tv) => {
            const y = getY(tv);
            const label =
              metric === 'temperature'
                ? `${tv}°`
                : metric === 'precipitation'
                  ? `${tv}%`
                  : metric === 'wind'
                    ? `${tv}`
                    : `${tv}`;
            return (
              <g key={tv}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 font-mono"
                  fontSize="11"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Chart geometry */}
          {metric === 'precipitation' ? (
            hourly.map((h, i) => {
              const x = getX(i);
              const barW = Math.max(8, innerW / hourly.length - 8);
              const barH = Math.max(2, (h.precipitationProbability / 100) * innerH);
              const y = padTop + innerH - barH;
              const isHover = i === safeHover;
              return (
                <rect
                  key={h.time}
                  x={x - barW / 2}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="3"
                  fill={accentHex}
                  opacity={isHover ? 0.95 : h.precipitationProbability > 0 ? 0.48 : 0.14}
                />
              );
            })
          ) : (
            <>
              <path d={areaPath} fill={`url(#area-grad-${metric})`} />
              {metric === 'temperature' && (
                <path
                  d={feelsPath}
                  fill="none"
                  className="stroke-slate-400/70 dark:stroke-slate-500/70"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
              )}
              <path
                d={mainPath}
                fill="none"
                stroke={accentHex}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Crosshair probe */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={padTop}
                y2={padTop + innerH}
                className="stroke-slate-400 dark:stroke-slate-600"
                strokeWidth="1"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="5"
                fill={accentHex}
                className="stroke-white dark:stroke-slate-900"
                strokeWidth="2"
              />
            </g>
          )}

          {/* X-axis hour ticks every 3 hours */}
          {hourly.map((h, i) => {
            if (i % 3 !== 0 && i !== hourly.length - 1) return null;
            const x = getX(i);
            return (
              <text
                key={h.time}
                x={x}
                y={height - 10}
                textAnchor={i === 0 ? 'start' : i === hourly.length - 1 ? 'end' : 'middle'}
                className={
                  i === safeHover
                    ? 'fill-slate-900 dark:fill-slate-100 font-medium font-mono'
                    : 'fill-slate-400 dark:fill-slate-500 font-mono'
                }
                fontSize="11"
              >
                {formatHourLabel(h.time, i)}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Subtle legend note for temperature dashed line */}
      {metric === 'temperature' && (
        <div className="mt-1 mb-4 flex items-center gap-4 text-[11px] text-slate-400 dark:text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-sky-600 inline-block rounded-full" />
            Air temperature
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t border-dashed border-slate-400 inline-block" />
            Feels like
          </span>
        </div>
      )}

      {/* Horizontal scrollable compact hourly breakdown */}
      <div className="mt-3 pt-4 border-t border-slate-100 dark:border-slate-800/80 overflow-x-auto thin-scroll">
        <div className="grid grid-flow-col auto-cols-[minmax(66px,1fr)] gap-1.5 min-w-max">
          {hourly.slice(0, 16).map((h, i) => {
            const isSelected = i === safeHover;
            return (
              <button
                key={h.time}
                type="button"
                onClick={() => setHoverIdx(i)}
                className={`flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-lg transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-400'
                }`}
              >
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {formatHourLabel(h.time, i)}
                </span>
                <WeatherIcon
                  code={h.weatherCode}
                  isDay={h.isDay}
                  className={`w-4 h-4 ${
                    isSelected
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(convertTemp(h.temperature, unit))}°
                </span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    h.precipitationProbability >= 25
                      ? 'text-sky-600 dark:text-sky-400 font-medium'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {h.precipitationProbability}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
