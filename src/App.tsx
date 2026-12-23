import { useEffect, useState } from 'react';
import { Moon, Navigation, Sun } from 'lucide-react';
import { LiveTrackerView } from './components/LiveTrackerView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SpeedUnit, ThemeMode } from './types/tracking';

const STORAGE_KEYS = {
  unit: 'pinpoint_unit',
  theme: 'pinpoint_theme',
  room: 'pinpoint_room',
};

function readInitialTrackerState(): { roomId: string; mode: 'viewer' | 'sender' } {
  const params = new URLSearchParams(window.location.search);
  const urlRoom = (params.get('track') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const urlMode = params.get('mode') === 'sender' ? 'sender' : 'viewer';
  if (urlRoom.length >= 4 && urlRoom.length <= 12) {
    return { roomId: urlRoom, mode: urlMode };
  }
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.room);
    if (saved && /^[A-Z0-9]{4,12}$/.test(saved)) {
      return { roomId: saved, mode: urlMode };
    }
  } catch {
    // ignore
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let created = '';
  for (let i = 0; i < 6; i++) created += chars[Math.floor(Math.random() * chars.length)];
  return { roomId: created, mode: urlMode };
}

export default function App() {
  const [init] = useState(readInitialTrackerState);
  const [mode, setMode] = useState<'viewer' | 'sender'>(init.mode);
  const [roomId, setRoomId] = useState<string>(init.roomId);
  const [unit, setUnit] = useState<SpeedUnit>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.unit) === 'mph' ? 'mph' : 'kmh';
    } catch {
      return 'kmh';
    }
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.theme) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.unit, unit);
    } catch {
      // ignore
    }
  }, [unit]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.room, roomId);
    } catch {
      // ignore
    }
  }, [roomId]);

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f8fb] dark:bg-[#090e18] text-slate-900 dark:text-slate-100">
      {/* Clean 3-zone top bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#f6f8fb]/90 dark:bg-[#090e18]/90 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Pinpoint
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <button
              type="button"
              onClick={() => setMode('viewer')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'viewer' ? 'text-slate-900 dark:text-white font-semibold' : ''
              }`}
            >
              Live Map
            </button>
            <button
              type="button"
              onClick={() => setMode('sender')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'sender' ? 'text-slate-900 dark:text-white font-semibold' : ''
              }`}
            >
              Mobile Sender
            </button>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Setup Guide
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setMode(mode === 'sender' ? 'viewer' : 'sender')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            {mode === 'sender' ? 'View Map' : 'Share Phone'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 md:py-7 space-y-6">
        {/* Toolbar row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Live Map &amp; Mobile Tracking
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real-time GPS streaming via WebSockets · OpenStreetMap, CARTO &amp; Esri Satellite tiles
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Speed units"
              className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90"
            >
              <button
                type="button"
                onClick={() => setUnit('kmh')}
                aria-pressed={unit === 'kmh'}
                className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  unit === 'kmh'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                km/h
              </button>
              <button
                type="button"
                onClick={() => setUnit('mph')}
                aria-pressed={unit === 'mph'}
                className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  unit === 'mph'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                mph
              </button>
            </div>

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

        <LiveTrackerView
          unit={unit}
          theme={theme}
          initialRoomId={roomId}
          initialMode={mode}
          onModeChange={setMode}
          onRoomChange={setRoomId}
        />

        {/* Quiet setup guide section */}
        <section
          id="how-it-works"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            How to track a mobile device live
          </h2>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <div>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                1. Pair your phone
              </div>
              <p className="mt-1">
                Scan the QR code in the panel above or send the mobile link to your phone so both devices share the same room code.
              </p>
            </div>
            <div>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                2. Start GPS streaming
              </div>
              <p className="mt-1">
                Tap <strong>Start Live Tracking</strong> on your phone and allow location access. Keep the browser tab open for continuous high-accuracy updates.
              </p>
            </div>
            <div>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                3. Follow &amp; export routes
              </div>
              <p className="mt-1">
                Watch movement, speed, accuracy radius, and area names update live on the map. Export any recorded trail as a GPX file.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 mt-6">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium text-slate-700 dark:text-slate-300">Pinpoint</span>
            <span aria-hidden="true">·</span>
            <span>Real-time WebSocket GPS tracking</span>
            <span aria-hidden="true">·</span>
            <span>Map APIs: OpenStreetMap, CARTO, Esri &amp; BigDataCloud</span>
          </div>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
