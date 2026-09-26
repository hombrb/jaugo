export interface LatLon {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_KM = 6371.0088;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Distance à vol d'oiseau en km (haversine). */
export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Cap initial de a vers b, en degrés [0, 360). 0 = nord, 90 = est. */
export function bearingDeg(a: LatLon, b: LatLon): number {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δλ = toRad(b.lon - a.lon);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return normalizeDeg(toDeg(Math.atan2(y, x)));
}

export function normalizeDeg(deg: number): number {
  const d = deg % 360;
  const n = d < 0 ? d + 360 : d;
  return n >= 360 - 1e-9 ? 0 : n;
}

/** Écart angulaire signé de `from` vers `to`, dans (-180, 180]. */
export function angleDiffDeg(from: number, to: number): number {
  const d = normalizeDeg(to - from);
  return d > 180 ? d - 360 : d;
}

/** Point atteint depuis `origin` en suivant `bearing` sur `km`. */
export function destination(origin: LatLon, bearing: number, km: number): LatLon {
  const δ = km / EARTH_RADIUS_KM;
  const θ = toRad(bearing);
  const φ1 = toRad(origin.lat);
  const λ1 = toRad(origin.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 =
    λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: toDeg(φ2), lon: ((toDeg(λ2) + 540) % 360) - 180 };
}

/** Moyenne circulaire d'angles en degrés, ou null si indéfinie. */
export function circularMeanDeg(angles: readonly number[]): number | null {
  if (angles.length === 0) return null;
  let x = 0;
  let y = 0;
  for (const a of angles) {
    x += Math.cos(toRad(a));
    y += Math.sin(toRad(a));
  }
  if (Math.hypot(x, y) < 1e-9) return null;
  return normalizeDeg(toDeg(Math.atan2(y, x)));
}

/**
 * Arrondit une coordonnée (3 décimales ≈ 110 m en latitude).
 * Utilisé pour que la position envoyée à l'API ne soit jamais précise.
 */
export function roundCoord(value: number, decimals = 3): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/**
 * Polygone (anneau fermé [lon, lat]) représentant le cône de recherche,
 * ou un cercle si `halfAngle` >= 180.
 */
export function searchAreaRing(
  center: LatLon,
  radiusKm: number,
  heading: number | null,
  halfAngle: number,
  steps = 48,
): [number, number][] {
  const ring: [number, number][] = [];
  if (heading === null || halfAngle >= 180) {
    for (let i = 0; i <= steps; i++) {
      const p = destination(center, (360 * i) / steps, radiusKm);
      ring.push([p.lon, p.lat]);
    }
    return ring;
  }
  ring.push([center.lon, center.lat]);
  const arcSteps = Math.max(8, Math.round((steps * halfAngle) / 180));
  for (let i = 0; i <= arcSteps; i++) {
    const b = heading - halfAngle + (2 * halfAngle * i) / arcSteps;
    const p = destination(center, b, radiusKm);
    ring.push([p.lon, p.lat]);
  }
  ring.push([center.lon, center.lat]);
  return ring;
}

const CARDINALS = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'];

export function cardinalFr(heading: number): string {
  return CARDINALS[Math.round(normalizeDeg(heading) / 45) % 8]!;
}
