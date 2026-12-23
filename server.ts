import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const ROOM_ID_RE = /^[A-Z0-9]{4,12}$/;
const MAX_DEVICES_PER_ROOM = 12;
const MAX_TRAIL_POINTS = 500;
const MAX_PAYLOAD_BYTES = 16 * 1024;
const STALE_DEVICE_MS = 2 * 60 * 60 * 1000;

interface TrailPoint {
  lat: number;
  lng: number;
  timestamp: number;
  speed: number | null;
}

interface TrackedDevice {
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

interface ClientMeta {
  ws: WebSocket;
  roomId: string;
  role: 'viewer' | 'sender';
  deviceId: string | null;
}

interface RoomState {
  roomId: string;
  devices: Map<string, TrackedDevice>;
  clients: Set<ClientMeta>;
  lastActivity: number;
}

const DEVICE_PALETTE = [
  '#0284c7',
  '#0d9488',
  '#d97706',
  '#7c3aed',
  '#e11d48',
  '#2563eb',
  '#059669',
  '#ea580c',
];

const rooms = new Map<string, RoomState>();

function sanitizeRoomId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  return ROOM_ID_RE.test(cleaned) ? cleaned : null;
}

function sanitizeLabel(raw: unknown): string {
  if (typeof raw !== 'string') return 'Mobile Device';
  const cleaned = raw.trim().replace(/[^\w\s.'-]/g, '').slice(0, 32);
  return cleaned || 'Mobile Device';
}

function sanitizeDeviceId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned.length >= 4 ? cleaned : null;
}

function clampFinite(val: unknown, min: number, max: number): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.max(min, Math.min(max, val));
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      roomId,
      devices: new Map(),
      clients: new Set(),
      lastActivity: Date.now(),
    };
    rooms.set(roomId, room);
  }
  room.lastActivity = Date.now();
  return room;
}

function serializeDevices(room: RoomState): TrackedDevice[] {
  return Array.from(room.devices.values()).sort((a, b) => b.lastUpdated - a.lastUpdated);
}

function countRoles(room: RoomState) {
  let viewerCount = 0;
  let activeCount = 0;
  for (const client of room.clients) {
    if (client.role === 'viewer') viewerCount++;
  }
  for (const device of room.devices.values()) {
    if (device.online) activeCount++;
  }
  return { viewerCount, activeCount };
}

function broadcast(room: RoomState, payload: unknown) {
  const data = JSON.stringify(payload);
  for (const client of room.clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function applyLocationUpdate(
  room: RoomState,
  deviceId: string,
  label: string,
  body: Record<string, unknown>
): TrackedDevice | null {
  const lat = clampFinite(body.lat, -90, 90);
  const lng = clampFinite(body.lng, -180, 180);
  if (lat === null || lng === null) return null;

  const accuracy = clampFinite(body.accuracy, 0, 100000);
  const speed = clampFinite(body.speed, 0, 350);
  const heading = clampFinite(body.heading, 0, 360);
  const altitude = clampFinite(body.altitude, -1000, 100000);
  const timestamp = Date.now();

  let device = room.devices.get(deviceId);
  if (!device) {
    if (room.devices.size >= MAX_DEVICES_PER_ROOM) {
      // Evict oldest offline device if room is full
      const oldestOffline = Array.from(room.devices.values())
        .filter((d) => !d.online)
        .sort((a, b) => a.lastUpdated - b.lastUpdated)[0];
      if (!oldestOffline) return null;
      room.devices.delete(oldestOffline.deviceId);
      broadcast(room, { type: 'device:removed', deviceId: oldestOffline.deviceId });
    }
    const color = DEVICE_PALETTE[room.devices.size % DEVICE_PALETTE.length];
    device = {
      deviceId,
      label,
      color,
      lat,
      lng,
      accuracy,
      speed,
      heading,
      altitude,
      online: true,
      lastUpdated: timestamp,
      distanceMeters: 0,
      trail: [{ lat, lng, timestamp, speed }],
    };
    room.devices.set(deviceId, device);
  } else {
    const moved = haversineMeters(device.lat, device.lng, lat, lng);
    // Filter tiny GPS jitter (< 2m) when calculating cumulative distance
    if (moved >= 2 && (accuracy === null || accuracy < 150)) {
      device.distanceMeters += moved;
    }
    device.label = label || device.label;
    device.lat = lat;
    device.lng = lng;
    device.accuracy = accuracy;
    device.speed = speed;
    device.heading = heading;
    device.altitude = altitude;
    device.online = true;
    device.lastUpdated = timestamp;

    const lastPoint = device.trail[device.trail.length - 1];
    if (!lastPoint || moved >= 3 || timestamp - lastPoint.timestamp >= 8000) {
      device.trail.push({ lat, lng, timestamp, speed });
      if (device.trail.length > MAX_TRAIL_POINTS) {
        device.trail.shift();
      }
    }
  }

  room.lastActivity = timestamp;
  broadcast(room, { type: 'device:updated', device });
  broadcast(room, { type: 'presence:updated', ...countRoles(room) });
  return device;
}

// Periodic cleanup of stale offline devices and empty rooms
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    for (const [deviceId, device] of room.devices.entries()) {
      if (!device.online && now - device.lastUpdated > STALE_DEVICE_MS) {
        room.devices.delete(deviceId);
        broadcast(room, { type: 'device:removed', deviceId });
      }
    }
    if (room.clients.size === 0 && room.devices.size === 0) {
      rooms.delete(roomId);
    }
  }
}, 5 * 60 * 1000).unref();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  // In-memory cache to stay polite to OpenStreetMap Nominatim
  const geocodeCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const GEOCODE_TTL_MS = 10 * 60 * 1000;
  const NOMINATIM_UA = 'PinpointLiveTracker/1.0 (https://github.com/pinpoint-tracker)';

  app.get('/api/reverse-geocode', async (req, res) => {
    const lat = clampFinite(Number(req.query.lat), -90, 90);
    const lng = clampFinite(Number(req.query.lng), -180, 180);
    if (lat === null || lng === null) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const cacheKey = `rev:${lat.toFixed(4)}:${lng.toFixed(4)}`;
    const cached = geocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('lat', lat.toFixed(6));
      url.searchParams.set('lon', lng.toFixed(6));
      url.searchParams.set('zoom', '18');
      url.searchParams.set('addressdetails', '1');

      const upstream = await fetch(url.toString(), {
        headers: {
          'User-Agent': NOMINATIM_UA,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      });

      if (!upstream.ok) {
        throw new Error(`Nominatim status ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        display_name?: string;
        address?: Record<string, string | undefined>;
      };
      const addr = data.address ?? {};
      const street = [addr.house_number, addr.road || addr.pedestrian || addr.footway || addr.neighbourhood]
        .filter(Boolean)
        .join(' ');
      const area = addr.suburb || addr.neighbourhood || addr.quarter || addr.village || '';
      const city = addr.city || addr.town || addr.municipality || addr.county || '';
      const state = addr.state || '';
      const country = addr.country || '';
      const postcode = addr.postcode || '';

      const compactParts = [street, area && area !== street ? area : '', city, postcode]
        .filter(Boolean);
      const formatted =
        compactParts.length > 0
          ? compactParts.join(', ')
          : data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      const payload = {
        street: street || area || city || 'Unnamed road',
        area,
        city,
        state,
        country,
        postcode,
        formatted,
        displayName: data.display_name || formatted,
      };
      geocodeCache.set(cacheKey, { expiresAt: Date.now() + GEOCODE_TTL_MS, payload });
      res.json(payload);
    } catch {
      // Fallback to BigDataCloud client endpoint
      try {
        const bdcUrl = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
        bdcUrl.searchParams.set('latitude', String(lat));
        bdcUrl.searchParams.set('longitude', String(lng));
        bdcUrl.searchParams.set('localityLanguage', 'en');
        const bdcRes = await fetch(bdcUrl.toString(), { signal: AbortSignal.timeout(5000) });
        if (bdcRes.ok) {
          const data = (await bdcRes.json()) as Record<string, string | undefined>;
          const city = data.city || data.locality || data.principalSubdivision || '';
          const state = data.principalSubdivision || '';
          const country = data.countryName || '';
          const formatted = [data.locality, city !== data.locality ? city : '', state, country]
            .filter(Boolean)
            .join(', ');
          const payload = {
            street: data.locality || city || 'Unknown street',
            area: data.locality || '',
            city,
            state,
            country,
            postcode: data.postcode || '',
            formatted: formatted || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
            displayName: formatted || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          };
          res.json(payload);
          return;
        }
      } catch {
        // fall through
      }
      res.json({
        street: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        area: '',
        city: '',
        state: '',
        country: '',
        postcode: '',
        formatted: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        displayName: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      });
    }
  });

  app.get('/api/search-streets', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }

    const cacheKey = `search:${q.toLowerCase()}`;
    const cached = geocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('q', q);
      url.searchParams.set('limit', '6');
      url.searchParams.set('addressdetails', '1');

      const upstream = await fetch(url.toString(), {
        headers: {
          'User-Agent': NOMINATIM_UA,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      });

      if (!upstream.ok) {
        res.status(502).json({ error: 'Street search service unavailable.' });
        return;
      }

      const raw = (await upstream.json()) as Array<{
        place_id: number;
        lat: string;
        lon: string;
        name?: string;
        display_name: string;
        type?: string;
        address?: Record<string, string | undefined>;
      }>;

      const results = (Array.isArray(raw) ? raw : []).map((item) => {
        const addr = item.address ?? {};
        const primary =
          item.name ||
          [addr.house_number, addr.road].filter(Boolean).join(' ') ||
          item.display_name.split(',')[0] ||
          q;
        return {
          id: String(item.place_id),
          name: primary,
          displayName: item.display_name,
          lat: Number(item.lat),
          lng: Number(item.lon),
          type: item.type || 'place',
        };
      });

      const payload = { results };
      geocodeCache.set(cacheKey, { expiresAt: Date.now() + GEOCODE_TTL_MS, payload });
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Unable to search streets right now.' });
    }
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = sanitizeRoomId(req.params.roomId);
    if (!roomId) {
      res.status(400).json({ error: 'Invalid room code. Use 4-12 letters or numbers.' });
      return;
    }
    const room = rooms.get(roomId);
    if (!room) {
      res.json({ roomId, devices: [], viewerCount: 0, activeCount: 0 });
      return;
    }
    res.json({
      roomId,
      devices: serializeDevices(room),
      ...countRoles(room),
    });
  });

  app.post('/api/rooms/:roomId/location', (req, res) => {
    const roomId = sanitizeRoomId(req.params.roomId);
    if (!roomId) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const deviceId = sanitizeDeviceId(body.deviceId);
    if (!deviceId) {
      res.status(400).json({ error: 'Invalid device ID.' });
      return;
    }
    const label = sanitizeLabel(body.label);
    const room = getOrCreateRoom(roomId);
    const device = applyLocationUpdate(room, deviceId, label, body);
    if (!device) {
      res.status(400).json({ error: 'Invalid coordinates or room device limit reached.' });
      return;
    }
    res.json({ ok: true, device });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws/track',
    maxPayload: MAX_PAYLOAD_BYTES,
  });

  wss.on('connection', (ws) => {
    let clientMeta: ClientMeta | null = null;

    ws.on('message', (rawBuffer) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuffer.toString()) as Record<string, unknown>;
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'Malformed message payload.' }));
        return;
      }

      const type = msg.type;
      if (type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        return;
      }

      if (type === 'room:join') {
        const roomId = sanitizeRoomId(msg.roomId);
        if (!roomId) {
          ws.send(
            JSON.stringify({
              type: 'error',
              message: 'Room code must be 4 to 12 letters or numbers.',
            })
          );
          return;
        }

        // Leave previous room cleanly if rejoining
        if (clientMeta) {
          const prevRoom = rooms.get(clientMeta.roomId);
          if (prevRoom) {
            prevRoom.clients.delete(clientMeta);
            if (clientMeta.role === 'sender' && clientMeta.deviceId) {
              const prevDev = prevRoom.devices.get(clientMeta.deviceId);
              if (prevDev) {
                prevDev.online = false;
                broadcast(prevRoom, { type: 'device:updated', device: prevDev });
              }
            }
            broadcast(prevRoom, { type: 'presence:updated', ...countRoles(prevRoom) });
          }
        }

        const role = msg.role === 'sender' ? 'sender' : 'viewer';
        const deviceId = role === 'sender' ? sanitizeDeviceId(msg.deviceId) : null;
        const room = getOrCreateRoom(roomId);

        clientMeta = { ws, roomId, role, deviceId };
        room.clients.add(clientMeta);

        ws.send(
          JSON.stringify({
            type: 'room:init',
            roomId,
            devices: serializeDevices(room),
            ...countRoles(room),
          })
        );
        broadcast(room, { type: 'presence:updated', ...countRoles(room) });
        return;
      }

      if (type === 'location:update' && clientMeta && clientMeta.role === 'sender') {
        const room = rooms.get(clientMeta.roomId);
        if (!room || !clientMeta.deviceId) return;
        const label = sanitizeLabel(msg.label);
        const device = applyLocationUpdate(room, clientMeta.deviceId, label, msg);
        if (!device) {
          ws.send(
            JSON.stringify({
              type: 'error',
              message: 'Could not update location (invalid coordinates or room full).',
            })
          );
        }
        return;
      }

      if (type === 'sender:stop' && clientMeta && clientMeta.role === 'sender') {
        const room = rooms.get(clientMeta.roomId);
        if (!room || !clientMeta.deviceId) return;
        const device = room.devices.get(clientMeta.deviceId);
        if (device) {
          device.online = false;
          device.lastUpdated = Date.now();
          broadcast(room, { type: 'device:updated', device });
          broadcast(room, { type: 'presence:updated', ...countRoles(room) });
        }
        return;
      }

      if (type === 'device:clear' && clientMeta) {
        const room = rooms.get(clientMeta.roomId);
        const targetId = sanitizeDeviceId(msg.deviceId);
        if (room && targetId && room.devices.has(targetId)) {
          room.devices.delete(targetId);
          broadcast(room, { type: 'device:removed', deviceId: targetId });
          broadcast(room, { type: 'presence:updated', ...countRoles(room) });
        }
      }
    });

    ws.on('close', () => {
      if (!clientMeta) return;
      const room = rooms.get(clientMeta.roomId);
      if (!room) return;
      room.clients.delete(clientMeta);

      if (clientMeta.role === 'sender' && clientMeta.deviceId) {
        const device = room.devices.get(clientMeta.deviceId);
        if (device) {
          // Only mark offline if no other socket holds the same deviceId
          const stillConnected = Array.from(room.clients).some(
            (c) => c.role === 'sender' && c.deviceId === clientMeta?.deviceId
          );
          if (!stillConnected) {
            device.online = false;
            device.lastUpdated = Date.now();
            broadcast(room, { type: 'device:updated', device });
          }
        }
      }
      broadcast(room, { type: 'presence:updated', ...countRoles(room) });
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
