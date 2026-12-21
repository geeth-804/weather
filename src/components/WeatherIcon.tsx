import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react';
import { getWeatherMeta } from '../services/weatherApi';

interface WeatherIconProps {
  code: number;
  isDay?: boolean;
  className?: string;
}

export function WeatherIcon({ code, isDay = true, className = 'w-5 h-5' }: WeatherIconProps) {
  const { category } = getWeatherMeta(code);

  if (category === 'clear') {
    return isDay ? (
      <Sun className={className} aria-hidden="true" />
    ) : (
      <Moon className={className} aria-hidden="true" />
    );
  }
  if (category === 'partly') {
    return isDay ? (
      <CloudSun className={className} aria-hidden="true" />
    ) : (
      <CloudMoon className={className} aria-hidden="true" />
    );
  }
  if (category === 'cloudy') {
    return <Cloud className={className} aria-hidden="true" />;
  }
  if (category === 'fog') {
    return <CloudFog className={className} aria-hidden="true" />;
  }
  if (category === 'snow') {
    return <CloudSnow className={className} aria-hidden="true" />;
  }
  if (category === 'storm') {
    return <CloudLightning className={className} aria-hidden="true" />;
  }
  if (code >= 51 && code <= 55) {
    return <CloudDrizzle className={className} aria-hidden="true" />;
  }
  return <CloudRain className={className} aria-hidden="true" />;
}
