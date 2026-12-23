import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  MapPin,
  Maximize2,
  Navigation,
  Radio,
  RefreshCw,
  Smartphone,
  Square,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTrackingSocket } from '../hooks/useTrackingSocket';
import { formatCoords, reverseGeocode } from '../services/geoApi';
import { MapLayerStyle, SpeedUnit, ThemeMode, TrackedDevice } from '../types/tracking';
import { LiveMapCanvas, MapFocusPoint } from './LiveMapCanvas';
import { StreetSearchBox } from './StreetSearchBox';

interface LiveTrackerViewProps {
  unit: SpeedUnit;
  theme: ThemeMode;
  initialRoomId: string;
  initialMode: 'viewer' | 'sender';
  onModeChange: (mode: 'viewer' | 'sender') => void;
  onRoomChange: (roomId: string) => void;
}

const DEVICE_ID_KEY = 'pinpoint_device_id';
const DEVICE_LABEL_KEY = 'pinpoint_device_label';

function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 4) return existing;
    const created = `dev-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `dev-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getDefaultLabel(): string {
  try {
    const saved = window.localStorage.getItem(DEVICE_LABEL_KEY);
    if (saved) return saved;
  } catch {
    // ignore
  }
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone/.test(ua)) return 'iPhone';
  if (/android/.test(ua)) return 'Android Phone';
  if (/ipad/.test(ua)) return 'iPad';
  return 'My Device';
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function formatAgo(ts: number, now: number): string {
  const secs = Math.max(0, Math.floor((now - ts) / 1000));
  if (secs < 5) return 'Just now';
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

function formatSpeed(speedMs: number | null, unit: SpeedUnit): string {
  if (speedMs === null || !Number.isFinite(speedMs) || speedMs < 0.2) {
    return unit === 'mph' ? '0 mph' : '0 km/h';
  }
  if (unit === 'mph') return `${(speedMs * 2.23694).toFixed(1)} mph`;
  return `${(speedMs * 3.6).toFixed(1)} km/h`;
}

function formatDistance(meters: number, unit: SpeedUnit): string {
  if (unit === 'mph') {
    const miles = meters / 1609.344;
    return `${miles.toFixed(miles < 10 ? 2 : 1)} mi`;
  }
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function LiveTrackerView({
  unit,
  theme,
  initialRoomId,
  initialMode,
  onModeChange,
  onRoomChange,
}: LiveTrackerViewProps) {
  const [roomId, setRoomId] = useState(initialRoomId);
  const [roomDraft, setRoomDraft] = useState(initialRoomId);
  const [mode, setMode] = useState<'viewer' | 'sender'>(initialMode);
  const [deviceId] = useState(getOrCreateDeviceId);
  const [deviceLabel, setDeviceLabel] = useState(getDefaultLabel);
  const [layerStyle, setLayerStyle] = useState<MapLayerStyle>(
    theme === 'dark' ? 'dark' : 'street'
  );
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [followSelected, setFollowSelected] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Reverse geocoding cache for selected device + street search pin
  const [devicePlace, setDevicePlace] = useState<string | null>(null);
  const [focusPoint, setFocusPoint] = useState<MapFocusPoint | null>(null);
  const lastLookupRef = useRef<{ deviceId: string; lat: number; lng: number } | null>(null);

  // GPS broadcasting state
  const [isSharing, setIsSharing] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [sentCount, setSentCount] = useState(0);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const labelRef = useRef(deviceLabel);
  labelRef.current = deviceLabel;

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setLayerStyle((prev) => (prev === 'satellite' ? prev : theme === 'dark' ? 'dark' : 'street'));
  }, [theme]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(DEVICE_LABEL_KEY, deviceLabel);
    } catch {
      // ignore
    }
  }, [deviceLabel]);

  const {
    devices,
    viewerCount,
    activeCount,
    connectionState,
    socketError,
    sendLocation,
    stopSharing,
    clearDevice,
  } = useTrackingSocket({
    roomId,
    role: isSharing || mode === 'sender' ? 'sender' : 'viewer',
    deviceId,
    enabled: true,
  });

  useEffect(() => {
    if (devices.length === 0) {
      setSelectedDeviceId(null);
      return;
    }
    if (selectedDeviceId && devices.some((d) => d.deviceId === selectedDeviceId)) return;
    const firstOnline = devices.find((d) => d.online) ?? devices[0];
    setSelectedDeviceId(firstOnline.deviceId);
  }, [devices, selectedDeviceId]);

  const myDevice = useMemo(
    () => devices.find((d) => d.deviceId === deviceId) ?? null,
    [devices, deviceId]
  );

  const selectedDevice = useMemo(
    () => devices.find((d) => d.deviceId === selectedDeviceId) ?? null,
    [devices, selectedDeviceId]
  );

  // Reverse geocode selected device coordinates (throttled to > ~220m movement)
  useEffect(() => {
    if (!selectedDevice) {
      setDevicePlace(null);
      lastLookupRef.current = null;
      return;
    }

    const prev = lastLookupRef.current;
    if (
      prev &&
      prev.deviceId === selectedDevice.deviceId &&
      Math.abs(prev.lat - selectedDevice.lat) < 0.002 &&
      Math.abs(prev.lng - selectedDevice.lng) < 0.002
    ) {
      return;
    }

    const controller = new AbortController();
    lastLookupRef.current = {
      deviceId: selectedDevice.deviceId,
      lat: selectedDevice.lat,
      lng: selectedDevice.lng,
    };

    reverseGeocode(selectedDevice.lat, selectedDevice.lng, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setDevicePlace(res.formatted);
        }
      })
      .catch(() => {
        // Keep previous label quietly
      });

    return () => controller.abort();
  }, [selectedDevice?.deviceId, selectedDevice?.lat, selectedDevice?.lng]);

  const shareUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('track', roomId);
    url.searchParams.set('mode', 'sender');
    return url.toString();
  }, [roomId]);

  function stopBroadcasting() {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
      setWakeLockActive(false);
    }
    setIsSharing(false);
    stopSharing();
  }

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => undefined);
      }
    };
  }, []);

  async function requestWakeLock() {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        const lock = await nav.wakeLock.request('screen');
        wakeLockRef.current = lock;
        setWakeLockActive(true);
      }
    } catch {
      setWakeLockActive(false);
    }
  }

  function startBroadcasting() {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported on this browser.');
      return;
    }
    setGeoError(null);
    setSentCount(0);
    setIsSharing(true);
    setSelectedDeviceId(deviceId);
    requestWakeLock();

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, accuracy, speed, heading, altitude } = pos.coords;
        const ok = await sendLocation({
          lat: latitude,
          lng: longitude,
          accuracy: Number.isFinite(accuracy) ? accuracy : null,
          speed: typeof speed === 'number' && Number.isFinite(speed) ? speed : null,
          heading: typeof heading === 'number' && Number.isFinite(heading) ? heading : null,
          altitude: typeof altitude === 'number' && Number.isFinite(altitude) ? altitude : null,
          label: labelRef.current.trim() || 'Mobile Device',
        });
        if (ok) {
          setSentCount((c) => c + 1);
          setGeoError(null);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Enable GPS access in your browser settings.');
          stopBroadcasting();
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('GPS signal unavailable right now. Move outdoors or retry.');
        } else {
          setGeoError('Waiting for a sharper GPS fix...');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 15000,
      }
    );
  }

  function switchRoom(nextRoomRaw: string) {
    const cleaned = nextRoomRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    if (cleaned.length < 4) return;
    if (isSharing) stopBroadcasting();
    setRoomId(cleaned);
    setRoomDraft(cleaned);
    onRoomChange(cleaned);
    setSelectedDeviceId(null);
  }

  function exportGpx(device: TrackedDevice) {
    const safeName = device.label.replace(/[<>&"']/g, '');
    const pts = device.trail
      .map(
        (p) =>
          `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"><time>${new Date(p.timestamp).toISOString()}</time></trkpt>`
      )
      .join('\n');
    const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Pinpoint">\n  <trk>\n    <name>${safeName}</name>\n    <trkseg>\n${pts}\n    </trkseg>\n  </trk>\n</gpx>`;
    const blob = new Blob([gpx], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName.toLowerCase().replace(/\s+/g, '-') || 'route'}-${roomId}.gpx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyText(value: string, target: 'link' | 'code') {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'link') {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
      } else {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  const connectionLabel =
    connectionState === 'connected'
      ? 'Live'
      : connectionState === 'connecting'
        ? 'Connecting'
        : connectionState === 'reconnecting'
          ? 'Reconnecting'
          : 'Offline';

  return (
    <div className="space-y-5">
      {/* Room & Mode Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Tracking mode"
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
          >
            <button
              role="tab"
              type="button"
              aria-selected={mode === 'viewer'}
              onClick={() => {
                setMode('viewer');
                onModeChange('viewer');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                mode === 'viewer'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              Live Map
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={mode === 'sender'}
              onClick={() => {
                setMode('sender');
                onModeChange('sender');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                mode === 'sender'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              Mobile Sender
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {connectionState === 'connected' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
            <span className="font-medium text-slate-700 dark:text-slate-200">{connectionLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{activeCount} active</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Users className="w-3 h-3" aria-hidden="true" />
              {viewerCount} watching
            </span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            switchRoom(roomDraft);
          }}
          className="flex items-center gap-2"
        >
          <label className="sr-only" htmlFor="tracking-room-input">
            Tracking room code
          </label>
          <input
            id="tracking-room-input"
            type="text"
            value={roomDraft}
            onChange={(e) =>
              setRoomDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))
            }
            placeholder="Room code"
            className="w-32 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-semibold tracking-wider text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          />
          <button
            type="submit"
            className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            Join Room
          </button>
          <button
            type="button"
            onClick={() => switchRoom(generateRoomCode())}
            aria-label="Create new room code"
            title="New room code"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </form>
      </div>

      {/* Street search row for Viewer mode */}
      {mode === 'viewer' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <StreetSearchBox
            onSelect={(res) => {
              setFollowSelected(false);
              setFocusPoint({
                lat: res.lat,
                lng: res.lng,
                label: res.name,
                seq: Date.now(),
              });
            }}
            onClear={() => setFocusPoint(null)}
          />
          {focusPoint && (
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-xs">
                Viewing <strong className="text-slate-800 dark:text-slate-200">{focusPoint.label}</strong>
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                {formatCoords(focusPoint.lat, focusPoint.lng)}
              </span>
            </div>
          )}
        </div>
      )}

      {(socketError || geoError) && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200"
        >
          {geoError || socketError}
        </div>
      )}

      {mode === 'sender' ? (
        /* MOBILE GPS SENDER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  Share Live Mobile GPS
                </h1>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Keep this page open while moving. Your GPS coordinates stream live to anyone viewing room{' '}
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{roomId}</span>.
                </p>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Device name
                </span>
                <input
                  type="text"
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value.slice(0, 32))}
                  placeholder="e.g. My Phone, Delivery Van"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                />
              </label>

              {isSharing ? (
                <button
                  type="button"
                  onClick={stopBroadcasting}
                  className="w-full h-14 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                  Stop Sharing Location
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startBroadcasting}
                  className="w-full h-14 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Radio className="w-4 h-4" aria-hidden="true" />
                  Start Live Tracking
                </button>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Coordinates</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {myDevice ? formatCoords(myDevice.lat, myDevice.lng) : 'Waiting for GPS...'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Speed</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatSpeed(myDevice?.speed ?? null, unit)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">GPS Accuracy</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {myDevice?.accuracy != null ? `±${Math.round(myDevice.accuracy)} m` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Distance</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {formatDistance(myDevice?.distanceMeters ?? 0, unit)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Updates sent</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {sentCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Screen Wake Lock</dt>
                  <dd className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                    {wakeLockActive ? 'Active' : 'Standard'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Room <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{roomId}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setMode('viewer');
                  onModeChange('viewer');
                }}
                className="text-sky-600 dark:text-sky-400 font-medium hover:underline cursor-pointer"
              >
                Open viewer map
              </button>
            </div>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 relative">
            <LiveMapCanvas
              devices={devices}
              selectedDeviceId={deviceId}
              followSelected
              layerStyle={layerStyle}
              onSelectDevice={setSelectedDeviceId}
              heightClass="h-[360px] lg:h-full lg:min-h-[480px]"
            />
          </section>
        </div>
      ) : (
        /* LIVE MAP VIEWER + QR MOBILE PAIRING */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 relative">
            {/* Map Controls Overlay */}
            <div className="absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto inline-flex items-center p-1 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-sm backdrop-blur-sm">
                {(['street', 'satellite', 'dark'] as MapLayerStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setLayerStyle(style)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md capitalize transition-colors cursor-pointer ${
                      layerStyle === style
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFollowSelected((v) => !v)}
                  aria-pressed={followSelected}
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 shadow-sm backdrop-blur-sm transition-colors cursor-pointer ${
                    followSelected
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                  Follow
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFollowSelected(false);
                    setFitTrigger((n) => n + 1);
                  }}
                  aria-label="Fit all devices on map"
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shadow-sm backdrop-blur-sm hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Fit All
                </button>
              </div>
            </div>

            <LiveMapCanvas
              devices={devices}
              selectedDeviceId={selectedDeviceId}
              followSelected={followSelected}
              layerStyle={layerStyle}
              onSelectDevice={(id) => {
                setSelectedDeviceId(id);
                setFollowSelected(true);
              }}
              heightClass="h-[460px] md:h-[580px]"
              fitTrigger={fitTrigger}
              focusPoint={focusPoint}
            />

            {devices.length === 0 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-5 z-[400] flex justify-center px-4">
                <div className="pointer-events-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-4 py-3 shadow-md flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    No mobile device broadcasting to room{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">{roomId}</strong> yet.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isSharing) startBroadcasting();
                    }}
                    className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-medium whitespace-nowrap cursor-pointer"
                  >
                    Track This Device
                  </button>
                </div>
              </div>
            )}

            {/* Selected device telemetry bar (Reverse Geocode + GPX + External Maps) */}
            {selectedDevice && (
              <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-3 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {selectedDevice.label}
                  </span>
                  {devicePlace && (
                    <>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-600 dark:text-slate-300 truncate max-w-[260px]">
                        {devicePlace}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  <span>{formatSpeed(selectedDevice.speed, unit)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDistance(selectedDevice.distanceMeters, unit)}</span>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${selectedDevice.lat.toFixed(6)}&mlon=${selectedDevice.lng.toFixed(6)}#map=16/${selectedDevice.lat.toFixed(6)}/${selectedDevice.lng.toFixed(6)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-sans text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    OSM
                  </a>
                  {selectedDevice.trail.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => exportGpx(selectedDevice)}
                      className="inline-flex items-center gap-1 font-sans text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      GPX
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Right Panel: QR Pairing & Tracked Devices */}
          <div className="lg:col-span-4 space-y-5">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Connect a Mobile Phone
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Scan this QR code with your phone camera to stream live GPS into this map.
              </p>

              <div className="mt-4 flex items-center gap-4">
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 shrink-0">
                  <QRCodeSVG value={shareUrl} size={96} level="M" />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Room code</div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono text-lg font-semibold tracking-widest text-slate-900 dark:text-slate-100">
                        {roomId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(roomId, 'code')}
                        aria-label="Copy room code"
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {copiedCode ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(shareUrl, 'link')}
                    className="w-full h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        Link copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy Mobile Link
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                {isSharing ? (
                  <button
                    type="button"
                    onClick={stopBroadcasting}
                    className="w-full h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    Stop Tracking This Device
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startBroadcasting}
                    className="w-full h-9 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                    Track This Device
                  </button>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-baseline justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Tracked Devices
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {devices.length} total
                </span>
              </div>

              {devices.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Devices sharing in room <span className="font-mono">{roomId}</span> appear here with live speed, accuracy, and route distance.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[290px] overflow-y-auto thin-scroll">
                  {devices.map((device) => {
                    const isSelected = device.deviceId === selectedDeviceId;
                    return (
                      <li key={device.deviceId} className="py-3 first:pt-3 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDeviceId(device.deviceId);
                              setFollowSelected(true);
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer group"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: device.online ? device.color : '#94a3b8',
                                }}
                              />
                              <span
                                className={`text-sm font-medium truncate ${
                                  isSelected
                                    ? 'text-sky-700 dark:text-sky-400'
                                    : 'text-slate-900 dark:text-slate-100 group-hover:text-sky-600'
                                }`}
                              >
                                {device.label}
                              </span>
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 font-mono tabular-nums">
                              <span>{device.online ? 'Active' : 'Offline'}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatAgo(device.lastUpdated, nowTick)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatSpeed(device.speed, unit)}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                              {formatCoords(device.lat, device.lng)} · {formatDistance(device.distanceMeters, unit)}
                              {device.accuracy != null ? ` · ±${Math.round(device.accuracy)}m` : ''}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => clearDevice(device.deviceId)}
                            aria-label={`Remove ${device.label}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
