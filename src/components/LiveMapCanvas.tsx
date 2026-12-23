import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapLayerStyle, TrackedDevice } from '../types/tracking';

export interface MapFocusPoint {
  lat: number;
  lng: number;
  label: string;
  seq: number;
}

interface LiveMapCanvasProps {
  devices: TrackedDevice[];
  selectedDeviceId: string | null;
  followSelected: boolean;
  layerStyle: MapLayerStyle;
  onSelectDevice?: (deviceId: string) => void;
  heightClass?: string;
  fitTrigger?: number;
  focusPoint?: MapFocusPoint | null;
}

const TILE_LAYERS: Record<
  MapLayerStyle,
  Array<{ url: string; attribution: string; maxZoom: number; opacity?: number }>
> = {
  street: [
    {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    },
  ],
  dark: [
    {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 20,
    },
  ],
  satellite: [
    {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri',
      maxZoom: 19,
    },
    {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Streets &copy; Esri',
      maxZoom: 19,
      opacity: 0.9,
    },
    {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Labels &copy; Esri',
      maxZoom: 19,
      opacity: 0.95,
    },
  ],
};

function createDeviceMarkerElement(device: TrackedDevice, isSelected: boolean): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.transform = 'translate(-50%, -50%)';
  wrap.style.pointerEvents = 'auto';
  wrap.style.cursor = 'pointer';

  const label = document.createElement('div');
  label.textContent = device.label;
  label.style.fontFamily = 'var(--font-sans)';
  label.style.fontSize = '11px';
  label.style.fontWeight = '600';
  label.style.lineHeight = '1';
  label.style.padding = '4px 7px';
  label.style.borderRadius = '6px';
  label.style.marginBottom = '4px';
  label.style.whiteSpace = 'nowrap';
  label.style.color = '#ffffff';
  label.style.backgroundColor = device.online ? '#0f172a' : '#64748b';
  label.style.boxShadow = '0 2px 8px rgba(15, 23, 42, 0.28)';
  label.style.border = isSelected ? `1.5px solid ${device.color}` : '1px solid rgba(255,255,255,0.22)';

  const dot = document.createElement('div');
  dot.style.width = isSelected ? '22px' : '18px';
  dot.style.height = isSelected ? '22px' : '18px';
  dot.style.borderRadius = '9999px';
  dot.style.backgroundColor = device.online ? device.color : '#94a3b8';
  dot.style.border = '3px solid #ffffff';
  dot.style.boxShadow = isSelected
    ? `0 0 0 5px ${device.color}3d, 0 2px 8px rgba(15, 23, 42, 0.35)`
    : '0 2px 6px rgba(15, 23, 42, 0.3)';
  dot.style.display = 'flex';
  dot.style.alignItems = 'center';
  dot.style.justifyContent = 'center';

  if (typeof device.heading === 'number' && Number.isFinite(device.heading) && device.online) {
    const arrow = document.createElement('div');
    arrow.style.width = '0';
    arrow.style.height = '0';
    arrow.style.borderLeft = '4px solid transparent';
    arrow.style.borderRight = '4px solid transparent';
    arrow.style.borderBottom = '7px solid #ffffff';
    arrow.style.transform = `rotate(${Math.round(device.heading)}deg)`;
    dot.appendChild(arrow);
  }

  wrap.appendChild(label);
  wrap.appendChild(dot);
  return wrap;
}

function createSearchPinElement(labelText: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.transform = 'translate(-50%, -100%)';

  const badge = document.createElement('div');
  badge.textContent = labelText;
  badge.style.fontFamily = 'var(--font-sans)';
  badge.style.fontSize = '11px';
  badge.style.fontWeight = '600';
  badge.style.lineHeight = '1.2';
  badge.style.padding = '4px 8px';
  badge.style.borderRadius = '6px';
  badge.style.marginBottom = '4px';
  badge.style.whiteSpace = 'nowrap';
  badge.style.maxWidth = '200px';
  badge.style.overflow = 'hidden';
  badge.style.textOverflow = 'ellipsis';
  badge.style.color = '#ffffff';
  badge.style.backgroundColor = '#d97706';
  badge.style.boxShadow = '0 2px 8px rgba(15, 23, 42, 0.28)';

  const stem = document.createElement('div');
  stem.style.width = '14px';
  stem.style.height = '14px';
  stem.style.borderRadius = '9999px';
  stem.style.backgroundColor = '#f59e0b';
  stem.style.border = '3px solid #ffffff';
  stem.style.boxShadow = '0 2px 6px rgba(15, 23, 42, 0.35)';

  wrap.appendChild(badge);
  wrap.appendChild(stem);
  return wrap;
}

export function LiveMapCanvas({
  devices,
  selectedDeviceId,
  followSelected,
  layerStyle,
  onSelectDevice,
  heightClass = 'h-[460px] md:h-[580px]',
  fitTrigger = 0,
  focusPoint = null,
}: LiveMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const searchMarkerRef = useRef<L.Marker | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const circlesRef = useRef<Map<string, L.Circle>>(new Map());
  const trailsRef = useRef<Map<string, L.Polyline>>(new Map());
  const hasAutoFittedRef = useRef(false);
  const onSelectRef = useRef(onSelectDevice);
  onSelectRef.current = onSelectDevice;

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [10.9254, 79.838],
      zoom: 13,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    tileGroupRef.current = L.layerGroup().addTo(map);
    for (const cfg of TILE_LAYERS[layerStyle]) {
      L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        opacity: cfg.opacity ?? 1,
      }).addTo(tileGroupRef.current);
    }

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileGroupRef.current = null;
      searchMarkerRef.current = null;
      markersRef.current.clear();
      circlesRef.current.clear();
      trailsRef.current.clear();
    };
  }, []);

  // Swap base & overlay tile layers when layerStyle changes
  useEffect(() => {
    const group = tileGroupRef.current;
    if (!group) return;
    group.clearLayers();
    for (const cfg of TILE_LAYERS[layerStyle]) {
      L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        opacity: cfg.opacity ?? 1,
      }).addTo(group);
    }
  }, [layerStyle]);

  // Handle Street Search jump-to-street pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!focusPoint) {
      if (searchMarkerRef.current) {
        map.removeLayer(searchMarkerRef.current);
        searchMarkerRef.current = null;
      }
      return;
    }

    const icon = L.divIcon({
      html: createSearchPinElement(focusPoint.label),
      className: 'pinpoint-live-pin',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    if (searchMarkerRef.current) {
      searchMarkerRef.current.setLatLng([focusPoint.lat, focusPoint.lng]);
      searchMarkerRef.current.setIcon(icon);
    } else {
      searchMarkerRef.current = L.marker([focusPoint.lat, focusPoint.lng], {
        icon,
        zIndexOffset: 400,
      }).addTo(map);
    }

    map.flyTo([focusPoint.lat, focusPoint.lng], 17, { duration: 0.9 });
  }, [focusPoint?.seq]);

  // Sync devices, accuracy halos, and route trails
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeIds = new Set(devices.map((d) => d.deviceId));

    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        map.removeLayer(marker);
        markersRef.current.delete(id);
      }
    }
    for (const [id, circle] of circlesRef.current.entries()) {
      if (!activeIds.has(id)) {
        map.removeLayer(circle);
        circlesRef.current.delete(id);
      }
    }
    for (const [id, line] of trailsRef.current.entries()) {
      if (!activeIds.has(id)) {
        map.removeLayer(line);
        trailsRef.current.delete(id);
      }
    }

    for (const device of devices) {
      const latLng: L.LatLngExpression = [device.lat, device.lng];
      const isSelected = device.deviceId === selectedDeviceId;

      const accuracyRadius =
        typeof device.accuracy === 'number' && device.accuracy > 5
          ? Math.min(device.accuracy, 2000)
          : 0;
      const existingCircle = circlesRef.current.get(device.deviceId);
      if (accuracyRadius > 0) {
        if (existingCircle) {
          existingCircle.setLatLng(latLng);
          existingCircle.setRadius(accuracyRadius);
          existingCircle.setStyle({
            color: device.online ? device.color : '#94a3b8',
            fillColor: device.online ? device.color : '#94a3b8',
            fillOpacity: device.online ? 0.12 : 0.06,
          });
        } else {
          const circle = L.circle(latLng, {
            radius: accuracyRadius,
            color: device.online ? device.color : '#94a3b8',
            weight: 1,
            opacity: 0.45,
            fillColor: device.online ? device.color : '#94a3b8',
            fillOpacity: device.online ? 0.12 : 0.06,
          }).addTo(map);
          circlesRef.current.set(device.deviceId, circle);
        }
      } else if (existingCircle) {
        map.removeLayer(existingCircle);
        circlesRef.current.delete(device.deviceId);
      }

      const trailCoords: L.LatLngExpression[] = device.trail.map((p) => [p.lat, p.lng]);
      const existingTrail = trailsRef.current.get(device.deviceId);
      if (trailCoords.length >= 2) {
        if (existingTrail) {
          existingTrail.setLatLngs(trailCoords);
          existingTrail.setStyle({
            color: device.color,
            weight: isSelected ? 4 : 2.5,
            opacity: device.online ? 0.85 : 0.45,
          });
        } else {
          const line = L.polyline(trailCoords, {
            color: device.color,
            weight: isSelected ? 4 : 2.5,
            opacity: device.online ? 0.85 : 0.45,
            lineJoin: 'round',
            lineCap: 'round',
          }).addTo(map);
          trailsRef.current.set(device.deviceId, line);
        }
      } else if (existingTrail) {
        map.removeLayer(existingTrail);
        trailsRef.current.delete(device.deviceId);
      }

      const iconEl = createDeviceMarkerElement(device, isSelected);
      const icon = L.divIcon({
        html: iconEl,
        className: 'pinpoint-live-pin',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const existingMarker = markersRef.current.get(device.deviceId);
      if (existingMarker) {
        existingMarker.setLatLng(latLng);
        existingMarker.setIcon(icon);
        existingMarker.setZIndexOffset(isSelected ? 500 : device.online ? 100 : 0);
      } else {
        const marker = L.marker(latLng, {
          icon,
          zIndexOffset: isSelected ? 500 : device.online ? 100 : 0,
        }).addTo(map);
        marker.on('click', () => {
          onSelectRef.current?.(device.deviceId);
        });
        markersRef.current.set(device.deviceId, marker);
      }
    }

    if (!hasAutoFittedRef.current && devices.length > 0) {
      hasAutoFittedRef.current = true;
      if (devices.length === 1) {
        map.setView([devices[0].lat, devices[0].lng], 17, { animate: true });
      } else {
        const bounds = L.latLngBounds(devices.map((d) => [d.lat, d.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [56, 56], maxZoom: 17 });
      }
      return;
    }

    if (followSelected && selectedDeviceId) {
      const target = devices.find((d) => d.deviceId === selectedDeviceId);
      if (target) {
        const currentZoom = map.getZoom();
        map.setView([target.lat, target.lng], Math.max(currentZoom, 16), {
          animate: true,
          duration: 0.45,
        });
      }
    }
  }, [devices, selectedDeviceId, followSelected]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitTrigger === 0 || devices.length === 0) return;
    if (devices.length === 1) {
      map.setView([devices[0].lat, devices[0].lng], 17, { animate: true });
    } else {
      const bounds = L.latLngBounds(devices.map((d) => [d.lat, d.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [56, 56], maxZoom: 17 });
    }
  }, [fitTrigger]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} z-0 bg-slate-100 dark:bg-slate-900`}
      aria-label="Live street tracking map"
    />
  );
}
