'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface Coords {
  lat: number;
  lng: number;
  accuracy?: number;
}

/** Great-circle distance in kilometres. */
export function haversineKm(a: Coords, b: Coords): number {
  const R = 6371;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type LocationStatus = 'idle' | 'asking' | 'ready' | 'denied' | 'unavailable' | 'unsupported';

export interface DeviceLocation {
  status: LocationStatus;
  coords: Coords | null;
  /** Asks the browser for the position. Call it from a user gesture, never on load. */
  request: () => void;
  reset: () => void;
}

/**
 * Device location, requested only when the patient asks for it.
 *
 * Asking on page load is what makes people deny the prompt for good, so nothing
 * here touches the geolocation API until `request()` is called from a tap. Each
 * failure keeps its own status, because "you said no", "the device could not get
 * a fix" and "this browser has no geolocation" need different words on screen.
 */
export function useDeviceLocation(): DeviceLocation {
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [coords, setCoords] = useState<Coords | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const request = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unsupported');
      return;
    }
    setStatus('asking');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mounted.current) return;
        setCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setStatus('ready');
      },
      (error) => {
        if (!mounted.current) return;
        setStatus(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setCoords(null);
  }, []);

  return { status, coords, request, reset };
}
