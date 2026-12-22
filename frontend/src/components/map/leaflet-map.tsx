'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  description?: string;
  tone?: 'primary' | 'info';
}

interface Props {
  markers: MapMarker[];
  center?: { lat: number; lng: number };
  height?: number;
  className?: string;
  /** When provided, clicking the map reports the coordinates (address picker). */
  onPick?: (lat: number, lng: number) => void;
  selected?: { lat: number; lng: number } | null;
}

/**
 * Leaflet on OpenStreetMap tiles.
 *
 * Leaflet touches `window` at import time, so it is imported inside the effect
 * and the map is created once. Markers use a divIcon, which avoids the classic
 * broken default-icon URLs under bundlers.
 */
export function LeafletMap({ markers, center, height = 340, className, onPick, selected }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const layerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const pickRef = useRef(onPick);
  const { t } = useI18n();
  const labels = useRef({ you: t('map.yourAddress') });
  labels.current.you = t('map.yourAddress');

  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const L = (await import('leaflet')).default;
      if (disposed || !containerRef.current || mapRef.current) return;

      const start = center ?? markers[0] ?? { lat: 30.0444, lng: 31.2357 };
      const map = L.map(containerRef.current, { zoomControl: true, scrollWheelZoom: false }).setView([start.lat, start.lng], 12);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      const layer = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerRef.current = layer;

      map.on('click', (event: import('leaflet').LeafletMouseEvent) => {
        pickRef.current?.(Number(event.latlng.lat.toFixed(6)), Number(event.latlng.lng.toFixed(6)));
      });

      cleanup = () => {
        map.off();
        map.remove();
        mapRef.current = null;
        layerRef.current = null;
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
    // The map is created once; markers are synced in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      const map = mapRef.current;
      const layer = layerRef.current;
      if (cancelled || !map || !layer) return;

      layer.clearLayers();
      const bounds: [number, number][] = [];

      for (const marker of markers) {
        const color = marker.tone === 'info' ? '#2a6bb5' : '#0b5344';
        const icon = L.divIcon({
          className: '',
          html: `<span style="display:grid;place-items:center;width:26px;height:26px;border-radius:999px;background:${color};color:#fff;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25);font-size:12px">+</span>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        const description = marker.description ? `<br><span style="color:#5c6b66">${marker.description}</span>` : '';
        L.marker([marker.lat, marker.lng], { icon, title: marker.label }).bindPopup(`<strong>${marker.label}</strong>${description}`).addTo(layer);
        bounds.push([marker.lat, marker.lng]);
      }

      if (selected) {
        const icon = L.divIcon({
          className: '',
          html: `<span style="display:grid;place-items:center;width:30px;height:30px;border-radius:999px;background:#0b5344;color:#fff;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);font-size:14px">⌂</span>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });
        L.marker([selected.lat, selected.lng], { icon, title: labels.current.you })
          .bindPopup(`<strong>${labels.current.you}</strong>`)
          .addTo(layer);
        bounds.push([selected.lat, selected.lng]);
      }

      if (bounds.length === 1) map.setView(bounds[0] as [number, number], 14);
      else if (bounds.length > 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    })();
    return () => {
      cancelled = true;
    };
  }, [markers, selected]);

  return (
    <div
      ref={containerRef}
      className={cn('w-full overflow-hidden rounded-lg border border-border', className)}
      style={{ height }}
      role="application"
      aria-label={t('map.pharmacies')}
    />
  );
}
