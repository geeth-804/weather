import { useCallback, useEffect, useRef, useState } from 'react';
import { TrackedDevice, TrackingConnectionState } from '../types/tracking';

interface UseTrackingSocketOptions {
  roomId: string;
  role: 'viewer' | 'sender';
  deviceId: string;
  enabled?: boolean;
}

export interface LocationPayload {
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  altitude: number | null;
  label: string;
}

function getWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/track`;
}

export function useTrackingSocket({
  roomId,
  role,
  deviceId,
  enabled = true,
}: UseTrackingSocketOptions) {
  const [devices, setDevices] = useState<TrackedDevice[]>([]);
  const [viewerCount, setViewerCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [connectionState, setConnectionState] = useState<TrackingConnectionState>('connecting');
  const [socketError, setSocketError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || !roomId) return;

    function clearTimers() {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current !== null) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
    }

    function connect() {
      if (!mountedRef.current) return;
      clearTimers();
      setConnectionState(attemptRef.current === 0 ? 'connecting' : 'reconnecting');

      let ws: WebSocket;
      try {
        ws = new WebSocket(getWsUrl());
      } catch {
        setConnectionState('offline');
        return;
      }
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        if (!mountedRef.current || wsRef.current !== ws) return;
        attemptRef.current = 0;
        setConnectionState('connected');
        setSocketError(null);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId,
            role,
            deviceId: role === 'sender' ? deviceId : undefined,
          })
        );
        pingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      });

      ws.addEventListener('message', (event) => {
        if (!mountedRef.current || wsRef.current !== ws) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data as string) as Record<string, unknown>;
        } catch {
          return;
        }

        if (msg.type === 'room:init') {
          const list = Array.isArray(msg.devices) ? (msg.devices as TrackedDevice[]) : [];
          setDevices(list);
          setViewerCount(typeof msg.viewerCount === 'number' ? msg.viewerCount : 0);
          setActiveCount(typeof msg.activeCount === 'number' ? msg.activeCount : 0);
        } else if (msg.type === 'device:updated' && msg.device) {
          const incoming = msg.device as TrackedDevice;
          setDevices((prev) => {
            const idx = prev.findIndex((d) => d.deviceId === incoming.deviceId);
            if (idx === -1) return [incoming, ...prev];
            const next = prev.slice();
            next[idx] = incoming;
            return next.sort((a, b) => b.lastUpdated - a.lastUpdated);
          });
        } else if (msg.type === 'device:removed' && typeof msg.deviceId === 'string') {
          setDevices((prev) => prev.filter((d) => d.deviceId !== msg.deviceId));
        } else if (msg.type === 'presence:updated') {
          setViewerCount(typeof msg.viewerCount === 'number' ? msg.viewerCount : 0);
          setActiveCount(typeof msg.activeCount === 'number' ? msg.activeCount : 0);
        } else if (msg.type === 'error' && typeof msg.message === 'string') {
          setSocketError(msg.message);
        }
      });

      ws.addEventListener('close', () => {
        clearTimers();
        if (!mountedRef.current || wsRef.current !== ws) return;
        wsRef.current = null;
        attemptRef.current += 1;
        const delay = Math.min(8000, 1000 * 2 ** Math.min(attemptRef.current - 1, 3));
        setConnectionState(navigator.onLine ? 'reconnecting' : 'offline');
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      });

      ws.addEventListener('error', () => {
        // Close event handles reconnection cleanly
      });
    }

    connect();

    return () => {
      clearTimers();
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [roomId, role, deviceId, enabled]);

  const sendLocation = useCallback(
    async (payload: LocationPayload) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'location:update',
            ...payload,
          })
        );
        return true;
      }
      // REST fallback if socket is reconnecting (e.g., mobile cell tower switch)
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/location`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId,
            ...payload,
          }),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    [roomId, deviceId]
  );

  const stopSharing = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'sender:stop' }));
    }
  }, []);

  const clearDevice = useCallback((targetDeviceId: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'device:clear', deviceId: targetDeviceId }));
    }
  }, []);

  return {
    devices,
    viewerCount,
    activeCount,
    connectionState,
    socketError,
    sendLocation,
    stopSharing,
    clearDevice,
  };
}
