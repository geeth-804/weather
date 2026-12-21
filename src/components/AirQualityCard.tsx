import { getAqiRating } from '../services/weatherApi';
import { AirQualityData } from '../types/weather';

interface AirQualityCardProps {
  airQuality: AirQualityData;
  dewPointC: number;
  cloudCover: number;
  unitLabel: 'C' | 'F';
  convertTemp: (c: number) => number;
}

export function AirQualityCard({
  airQuality,
  dewPointC,
  cloudCover,
  unitLabel,
  convertTemp,
}: AirQualityCardProps) {
  const rating = getAqiRating(airQuality.usAqi);
  const pct =
    airQuality.usAqi !== null ? Math.min(100, Math.max(2, (airQuality.usAqi / 200) * 100)) : 0;

  return (
    <section
      id="atmosphere"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Air Quality &amp; Atmosphere
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
            {rating.description}
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono text-2xl font-semibold tabular-nums leading-none text-slate-900 dark:text-slate-100">
            {airQuality.usAqi !== null ? Math.round(airQuality.usAqi) : '—'}
          </div>
          <div className={`mt-1 text-xs font-medium ${rating.textClass}`}>
            {rating.label} · US AQI
          </div>
        </div>
      </div>

      {/* Calibrated AQI spectrum bar */}
      <div className="mt-4">
        <div
          className="relative h-2 w-full rounded-full overflow-hidden"
          style={{
            background:
              'linear-gradient(90deg, #10b981 0%, #f59e0b 38%, #f97316 68%, #ef4444 100%)',
          }}
        >
          {airQuality.usAqi !== null && (
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white dark:bg-slate-950 border-2 border-slate-900 dark:border-white shadow-xs"
              style={{ left: `${pct}%` }}
            />
          )}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
          <span>0 Good</span>
          <span>50</span>
          <span>100 Moderate</span>
          <span>150</span>
          <span>200+</span>
        </div>
      </div>

      {/* Clean unboxed atmospheric reading grid */}
      <dl className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-x-4 gap-y-4">
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">PM2.5</dt>
          <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
            {airQuality.pm25 !== null ? airQuality.pm25.toFixed(1) : '—'}{' '}
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">µg/m³</span>
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">PM10</dt>
          <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
            {airQuality.pm10 !== null ? airQuality.pm10.toFixed(1) : '—'}{' '}
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">µg/m³</span>
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Ozone (O₃)</dt>
          <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
            {airQuality.ozone !== null ? Math.round(airQuality.ozone) : '—'}{' '}
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">µg/m³</span>
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">NO₂</dt>
          <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
            {airQuality.nitrogenDioxide !== null ? airQuality.nitrogenDioxide.toFixed(1) : '—'}{' '}
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">µg/m³</span>
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Dew Point</dt>
          <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
            {Math.round(convertTemp(dewPointC))}°{unitLabel}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Cloud Cover</dt>
          <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
            {Math.round(cloudCover)}%
          </dd>
        </div>
      </dl>
    </section>
  );
}
