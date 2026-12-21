import { Sunrise, Sunset } from 'lucide-react';
import {
  formatLocalTime,
  formatWind,
  getCompassLabel,
} from '../services/weatherApi';
import { CurrentWeather, DailyPoint, TempUnit } from '../types/weather';

interface SolarCompassPanelProps {
  current: CurrentWeather;
  today?: DailyPoint;
  unit: TempUnit;
}

function toMinutes(isoLocal: string): number {
  const timePart = isoLocal.slice(11, 16);
  const [h, m] = timePart.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function SolarCompassPanel({ current, today, unit }: SolarCompassPanelProps) {
  const sunriseMins = today?.sunrise ? toMinutes(today.sunrise) : 390;
  const sunsetMins = today?.sunset ? toMinutes(today.sunset) : 1080;
  const nowMins = toMinutes(current.time);
  const dayLengthMins = Math.max(60, sunsetMins - sunriseMins);
  const progress = Math.max(0, Math.min(1, (nowMins - sunriseMins) / dayLengthMins));
  const isSunUp = nowMins >= sunriseMins && nowMins <= sunsetMins;

  const durHours = Math.floor(dayLengthMins / 60);
  const durRemainMins = Math.round(dayLengthMins % 60);

  // Semicircle sun arc geometry
  const cx = 110;
  const cy = 96;
  const r = 74;
  const angle = Math.PI - progress * Math.PI;
  const sunX = cx + Math.cos(angle) * r;
  const sunY = cy - Math.sin(angle) * r;

  const wind = formatWind(current.windSpeed, unit);
  const gusts = formatWind(current.windGusts, unit);
  const compassDir = getCompassLabel(current.windDirection);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {/* Solar Path */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Daylight Cycle
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {durHours}h {durRemainMins}m
          </span>
        </div>

        <svg
          viewBox="0 0 220 116"
          className="w-full max-w-[230px] mx-auto my-2 overflow-visible"
          role="img"
          aria-label="Solar path from sunrise to sunset"
        >
          {/* Horizon baseline */}
          <line
            x1="18"
            x2="202"
            y1={cy}
            y2={cy}
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth="1.2"
          />
          {/* Remaining dashed arc */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-700"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          {/* Elapsed solar arc */}
          {isSunUp && progress > 0 && (
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${sunX.toFixed(2)} ${sunY.toFixed(2)}`}
              fill="none"
              stroke="#d97706"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}
          {/* Active sun marker */}
          {isSunUp && (
            <>
              <circle cx={sunX} cy={sunY} r="10" fill="#f59e0b" opacity="0.2" />
              <circle
                cx={sunX}
                cy={sunY}
                r="5"
                fill="#f59e0b"
                className="stroke-white dark:stroke-slate-900"
                strokeWidth="2"
              />
            </>
          )}
          {!isSunUp && (
            <text
              x={cx}
              y={cy - 30}
              textAnchor="middle"
              className="fill-slate-400 dark:fill-slate-500"
              fontSize="11"
            >
              Below horizon
            </text>
          )}
        </svg>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <Sunrise className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            <span className="font-mono tabular-nums">
              {today?.sunrise ? formatLocalTime(today.sunrise) : '--:--'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="font-mono tabular-nums">
              {today?.sunset ? formatLocalTime(today.sunset) : '--:--'}
            </span>
            <Sunset className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Wind Compass */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Wind Vector
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {compassDir} · {Math.round(current.windDirection)}°
          </span>
        </div>

        <div className="flex items-center justify-center my-2">
          <svg
            viewBox="0 0 120 120"
            className="w-[116px] h-[116px]"
            role="img"
            aria-label={`Wind blowing from ${compassDir} at ${wind.value} ${wind.unitLabel}`}
          >
            <circle
              cx="60"
              cy="60"
              r="46"
              fill="none"
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth="1.5"
            />
            <circle
              cx="60"
              cy="60"
              r="38"
              fill="none"
              className="stroke-slate-100 dark:stroke-slate-800/70"
              strokeWidth="1"
              strokeDasharray="2 5"
            />
            {/* Cardinal markers */}
            <text x="60" y="10" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono" fontSize="9">
              N
            </text>
            <text x="60" y="116" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono" fontSize="9">
              S
            </text>
            <text x="113" y="63" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono" fontSize="9">
              E
            </text>
            <text x="7" y="63" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono" fontSize="9">
              W
            </text>

            {/* Direction needle rotated by wind bearing */}
            <g transform={`rotate(${current.windDirection} 60 60)`}>
              <line
                x1="60"
                y1="20"
                x2="60"
                y2="100"
                className="stroke-teal-600/40 dark:stroke-teal-400/40"
                strokeWidth="1.5"
              />
              <polygon points="60,15 55,27 65,27" className="fill-teal-600 dark:fill-teal-400" />
              <circle cx="60" cy="99" r="3" className="fill-slate-400 dark:fill-slate-500" />
            </g>

            {/* Center readout */}
            <circle cx="60" cy="60" r="22" className="fill-white dark:fill-slate-900" />
            <text
              x="60"
              y="59"
              textAnchor="middle"
              className="fill-slate-900 dark:fill-slate-100 font-mono font-semibold"
              fontSize="15"
            >
              {wind.value}
            </text>
            <text
              x="60"
              y="71"
              textAnchor="middle"
              className="fill-slate-400 dark:fill-slate-500 font-mono"
              fontSize="8.5"
            >
              {wind.unitLabel}
            </text>
          </svg>
        </div>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <span className="text-slate-500 dark:text-slate-400">Gusts</span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
            {gusts.value} {gusts.unitLabel}
          </span>
        </div>
      </section>
    </div>
  );
}
