export type MapLayerStyle = 'street' | 'satellite' | 'dark';
export type SpeedUnit = 'kmh' | 'mph';
export type ThemeMode = 'light' | 'dark';

export interface TrailPoint {
  lat: number;
  lng: number;
  timestamp: number;
  speed: number | null;
}

export interface TrackedDevice {
  deviceId: string;
  label: string;
  color: string;
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null; // m/s
  heading: number | null; // degrees 0-360
  altitude: number | null; // meters
  online: boolean;
  lastUpdated: number;
  distanceMeters: number;
  trail: TrailPoint[];
}

export type TrackingConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';
