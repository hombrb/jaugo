import { bearingDeg, circularMeanDeg, distanceKm } from './geo';

export interface PositionFix {
  lat: number;
  lon: number;
  /** Précision horizontale en mètres, si connue. */
  accuracy?: number | null;
  /** Cap GPS en degrés (coords.heading), null si indisponible. */
  heading?: number | null;
  /** Vitesse en m/s (coords.speed), null si indisponible. */
  speed?: number | null;
  /** Horodatage en ms. */
  timestamp: number;
}

export type HeadingSource = 'gps' | 'last' | 'none';

export interface HeadingState {
  heading: number | null;
  source: HeadingSource;
  /** Vitesse lissée en km/h (0 si inconnue). */
  speedKmh: number;
  /** Âge du cap retenu en ms (0 si source = gps). */
  ageMs: number;
}

export const MOVING_SPEED_KMH = 15;
export const DRIVING_LOCK_SPEED_KMH = 10;
export const LAST_HEADING_TTL_MS = 5 * 60 * 1000;
const WINDOW = 5;
/** Intervalle minimal entre deux positions pour en déduire une vitesse. */
const MIN_SPEED_SAMPLE_MS = 1000;
/** Vitesse plafond (km/h), sous la limite acceptée par l'API. */
export const MAX_SPEED_KMH = 250;

/**
 * Détecte le cap de déplacement (brief § « Détection du cap ») :
 * 1. au-dessus de 15 km/h, cap GPS lissé sur les 5 dernières positions ;
 * 2. à l'arrêt, dernier cap fiable s'il date de moins de 5 minutes ;
 * 3. sinon aucun cap (recherche en cercle).
 *
 * Pure et sans état global : l'appelant (hook web ou Expo) lui passe les positions.
 */
export class HeadingTracker {
  private fixes: PositionFix[] = [];
  private reliable: { heading: number; at: number } | null = null;

  push(fix: PositionFix): HeadingState {
    const prev = this.fixes[this.fixes.length - 1];
    this.fixes.push(fix);
    if (this.fixes.length > WINDOW) this.fixes.shift();

    const speedKmh = this.estimateSpeedKmh(fix, prev);
    if (speedKmh > MOVING_SPEED_KMH) {
      const headings = this.recentHeadings();
      const smoothed = circularMeanDeg(headings);
      if (smoothed !== null) this.reliable = { heading: smoothed, at: fix.timestamp };
    }
    return this.state(fix.timestamp, speedKmh);
  }

  /** État courant sans nouvelle position (ex. rafraîchissement à l'arrêt). */
  current(now: number): HeadingState {
    const last = this.fixes[this.fixes.length - 1];
    const prev = this.fixes[this.fixes.length - 2];
    return this.state(now, last ? this.estimateSpeedKmh(last, prev) : 0);
  }

  reset(): void {
    this.fixes = [];
    this.reliable = null;
  }

  private state(now: number, speedKmh: number): HeadingState {
    if (!this.reliable) return { heading: null, source: 'none', speedKmh, ageMs: 0 };
    const ageMs = now - this.reliable.at;
    if (speedKmh > MOVING_SPEED_KMH && ageMs < 1000 * 30) {
      return { heading: this.reliable.heading, source: 'gps', speedKmh, ageMs: 0 };
    }
    if (ageMs <= LAST_HEADING_TTL_MS) {
      return { heading: this.reliable.heading, source: 'last', speedKmh, ageMs };
    }
    return { heading: null, source: 'none', speedKmh, ageMs: 0 };
  }

  private estimateSpeedKmh(fix: PositionFix, prev: PositionFix | undefined): number {
    if (typeof fix.speed === 'number' && Number.isFinite(fix.speed) && fix.speed >= 0) return Math.min(fix.speed * 3.6, MAX_SPEED_KMH);
    if (!prev) return 0;
    // Deux positions trop rapprochées dans le temps, ou un écart inférieur à leur imprécision,
    // ne mesurent que le bruit GPS (rafale de positions juste après l'autorisation, par exemple).
    const dtMs = fix.timestamp - prev.timestamp;
    if (dtMs < MIN_SPEED_SAMPLE_MS) return 0;
    const km = distanceKm(prev, fix);
    const noiseKm = ((fix.accuracy ?? 0) + (prev.accuracy ?? 0)) / 1000;
    if (km <= noiseKm) return 0;
    return Math.min(km / (dtMs / 3_600_000), MAX_SPEED_KMH);
  }

  private recentHeadings(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.fixes.length; i++) {
      const f = this.fixes[i]!;
      if (typeof f.heading === 'number' && Number.isFinite(f.heading)) {
        out.push(f.heading);
      } else if (i > 0) {
        const p = this.fixes[i - 1]!;
        // Cap déduit du déplacement si > 10 m (évite le bruit GPS).
        if (distanceKm(p, f) > 0.01) out.push(bearingDeg(p, f));
      }
    }
    return out;
  }
}
