const EARTH_RADIUS_KM = 6371;

/** Anything with a numeric string form, including Prisma's Decimal. */
export type Numeric = number | string | { toString(): string };

export interface Coordinates {
  latitude: Numeric;
  longitude: Numeric;
}

const toRadians = (value: number): number => (value * Math.PI) / 180;

/**
 * Great-circle distance in kilometres. Used for transportation cost, delivery
 * radius checks and as the distance input to the optimization service; the
 * PostGIS geography columns give the database the same answer.
 */
export function haversineKm(a: Coordinates, b: Coordinates): number {
  const lat1 = toRadians(Number(a.latitude));
  const lat2 = toRadians(Number(b.latitude));
  const deltaLat = lat2 - lat1;
  const deltaLng = toRadians(Number(b.longitude) - Number(a.longitude));
  const h =
    Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return round3(2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h))));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
