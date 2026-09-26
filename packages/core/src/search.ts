import { angleDiffDeg, bearingDeg, distanceKm, type LatLon } from './geo';
import { EXCLUDED_AFTER_HOURS, isOpenAt, median, parisDayMinutes, priceAgeHours, STALE_AFTER_HOURS } from './quality';
import { GridIndex } from './spatial';
import type { FuelId, Station } from './types';

export type SearchMode = 'ahead' | 'around';
export type PriceLevel = 'low' | 'mid' | 'high' | 'stale' | 'unknown';
export type SortKey = 'score' | 'price' | 'distance';

export const DEFAULT_VOLUME_L = 50;
export const DEFAULT_CONSUMPTION_L100 = 6.5;
export const DEFAULT_HALF_ANGLE = 45;
export const WIDE_HALF_ANGLE = 90;
export const ALWAYS_INCLUDE_KM = 1;
export const MIN_RESULTS_BEFORE_WIDENING = 3;
export const DETOUR_FACTOR = 1.3;
/** Écart au prix de référence (€/L) à partir duquel un prix est « moins cher » ou « plus cher ». */
export const PRICE_LEVEL_THRESHOLD = 0.02;
/** Vitesse à partir de laquelle on suppose un trajet autoroutier. */
export const HIGHWAY_SPEED_KMH = 90;
/** Écart latéral max d'une station hors autoroute pour être proposée (proxy de « < 3 km d'une sortie »). */
export const HIGHWAY_EXIT_MAX_KM = 3;
/** Pénalité fixe (km) pour sortir puis reprendre l'autoroute. */
export const HIGHWAY_EXIT_PENALTY_KM = 2;
export const MAX_RESULTS = 300;

export interface SearchParams extends LatLon {
  fuel: FuelId;
  radiusKm: number;
  /** Cap en degrés, ou null si inconnu. */
  heading?: number | null;
  /** 'ahead' = cône orienté (si un cap est connu), 'around' = cercle complet. */
  mode?: SearchMode;
  speedKmh?: number;
  volumeL?: number;
  consumptionL100?: number;
  now?: Date;
}

export interface RankedStation {
  id: string;
  lat: number;
  lon: number;
  address: string;
  city: string;
  brand?: string;
  highway: boolean;
  automate24: boolean;
  openNow: boolean | null;
  distanceKm: number;
  bearing: number;
  /** Angle par rapport au cap (null en recherche circulaire). */
  relativeAngle: number | null;
  detourKm: number;
  price: number | null;
  priceUpdatedAt: string | null;
  priceAgeHours: number | null;
  /** Prix de plus de 72 h : affiché grisé. */
  stale: boolean;
  /** Prix de plus de 7 jours, absent, ou rupture : exclu du score et de la recommandation. */
  excluded: boolean;
  shortage: boolean;
  /** Économie nette en € sur un plein, détour compris (null si exclue). */
  gain: number | null;
  priceLevel: PriceLevel;
  /** Station hors autoroute signalée pendant un trajet autoroutier. */
  offHighway: boolean;
}

export interface SearchResult {
  mode: SearchMode;
  heading: number | null;
  /** Demi-angle du cône effectivement utilisé (180 = cercle). */
  halfAngle: number;
  radiusKm: number;
  fuel: FuelId;
  onHighway: boolean;
  /** Prix médian des stations retenues (P_réf). */
  referencePrice: number | null;
  recommended: RankedStation | null;
  /** Triées par score décroissant. */
  stations: RankedStation[];
  totalInArea: number;
}

/** Économie nette (brief) : gain = V × (P_réf − P) − d_détour × C/100 × P. */
export function netGain(
  referencePrice: number,
  price: number,
  detourKm: number,
  volumeL = DEFAULT_VOLUME_L,
  consumptionL100 = DEFAULT_CONSUMPTION_L100,
): number {
  return volumeL * (referencePrice - price) - detourKm * (consumptionL100 / 100) * price;
}

/**
 * Détour aller-retour hors trajet (vol d'oiseau × 1,3 au MVP).
 * - sans cap : aller-retour complet jusqu'à la station ;
 * - avec cap, station devant : seul l'écart latéral au trajet compte ;
 * - avec cap, station derrière (incluse car < 1 km) : aller-retour complet.
 */
export function estimateDetourKm(distance: number, relativeAngle: number | null): number {
  if (relativeAngle === null || Math.abs(relativeAngle) >= 90) return 2 * distance * DETOUR_FACTOR;
  const lateral = distance * Math.abs(Math.sin((relativeAngle * Math.PI) / 180));
  return 2 * lateral * DETOUR_FACTOR;
}

export function priceLevelOf(price: number | null, reference: number | null, stale: boolean): PriceLevel {
  if (price === null) return 'unknown';
  if (stale) return 'stale';
  if (reference === null) return 'mid';
  const d = price - reference;
  if (d <= -PRICE_LEVEL_THRESHOLD) return 'low';
  if (d >= PRICE_LEVEL_THRESHOLD) return 'high';
  return 'mid';
}

interface Candidate {
  station: Station;
  distance: number;
  bearing: number;
  relativeAngle: number | null;
  price: number | null;
  updatedAt: string | null;
  ageHours: number | null;
  shortage: boolean;
  excluded: boolean;
}

export class StationSearch {
  private readonly index: GridIndex<Station>;
  private readonly byId: Map<string, Station>;

  constructor(stations: readonly Station[]) {
    this.index = new GridIndex(stations);
    this.byId = new Map(stations.map((s) => [s.id, s]));
  }

  get(id: string): Station | undefined {
    return this.byId.get(id);
  }

  candidates(center: LatLon, radiusKm: number): Station[] {
    return this.index.candidates(center, radiusKm);
  }

  search(params: SearchParams): SearchResult {
    return searchStations(this.candidates(params, params.radiusKm), params);
  }
}

/** Recherche orientée par le cap (brief § « Logique de recherche »). */
export function searchStations(pool: readonly Station[], params: SearchParams): SearchResult {
  const now = params.now ?? new Date();
  const mode: SearchMode = params.mode ?? 'ahead';
  const heading = mode === 'ahead' && typeof params.heading === 'number' ? params.heading : null;
  const speedKmh = params.speedKmh ?? 0;
  const onHighway = heading !== null && speedKmh >= HIGHWAY_SPEED_KMH;

  const inRadius: Candidate[] = [];
  for (const station of pool) {
    const distance = distanceKm(params, station);
    if (distance > params.radiusKm) continue;
    const bearing = bearingDeg(params, station);
    const relativeAngle = heading === null ? null : angleDiffDeg(heading, bearing);
    const fp = station.prices[params.fuel];
    const shortage = Boolean(station.shortages[params.fuel]);
    const ageHours = fp ? priceAgeHours(fp.updatedAt, now) : null;
    inRadius.push({
      station,
      distance,
      bearing,
      relativeAngle,
      price: fp?.price ?? null,
      updatedAt: fp?.updatedAt ?? null,
      ageHours,
      shortage,
      excluded: !fp || shortage || (ageHours ?? Infinity) > EXCLUDED_AFTER_HOURS,
    });
  }

  const sells = (c: Candidate) => c.price !== null || c.shortage;
  const relevant = inRadius.filter(sells);

  let halfAngle = heading === null ? 180 : DEFAULT_HALF_ANGLE;
  let area = relevant;
  if (heading !== null) {
    const inCone = (c: Candidate, half: number) => {
      if (c.distance < ALWAYS_INCLUDE_KM) return true;
      if (Math.abs(c.relativeAngle!) > half) return false;
      if (onHighway && !c.station.highway) {
        const lateral = c.distance * Math.abs(Math.sin((c.relativeAngle! * Math.PI) / 180));
        return lateral <= HIGHWAY_EXIT_MAX_KM;
      }
      return true;
    };
    area = relevant.filter((c) => inCone(c, DEFAULT_HALF_ANGLE));
    if (area.filter((c) => !c.excluded).length < MIN_RESULTS_BEFORE_WIDENING) {
      halfAngle = WIDE_HALF_ANGLE;
      area = relevant.filter((c) => inCone(c, WIDE_HALF_ANGLE));
    }
  }

  const referencePrice = median(area.filter((c) => !c.excluded).map((c) => c.price!));
  const localTime = parisDayMinutes(now);

  const ranked = area.map((c): RankedStation => {
    const offHighway = onHighway && !c.station.highway;
    let detourKm: number;
    if (onHighway && c.station.highway && c.relativeAngle !== null && Math.abs(c.relativeAngle) < 90) {
      detourKm = 0; // aire sur le trajet
    } else {
      detourKm = estimateDetourKm(c.distance, c.relativeAngle) + (offHighway ? HIGHWAY_EXIT_PENALTY_KM : 0);
    }
    const stale = c.ageHours !== null && c.ageHours > STALE_AFTER_HOURS;
    const gain =
      c.excluded || referencePrice === null
        ? null
        : netGain(referencePrice, c.price!, detourKm, params.volumeL, params.consumptionL100);
    return {
      id: c.station.id,
      lat: c.station.lat,
      lon: c.station.lon,
      address: c.station.address,
      city: c.station.city,
      ...(c.station.brand ? { brand: c.station.brand } : {}),
      highway: c.station.highway,
      automate24: c.station.automate24,
      openNow: isOpenAt(c.station, localTime),
      distanceKm: round(c.distance, 3),
      bearing: round(c.bearing, 1),
      relativeAngle: c.relativeAngle === null ? null : round(c.relativeAngle, 1),
      detourKm: round(detourKm, 3),
      price: c.price,
      priceUpdatedAt: c.updatedAt,
      priceAgeHours: c.ageHours === null ? null : round(c.ageHours, 2),
      stale,
      excluded: c.excluded,
      shortage: c.shortage,
      gain: gain === null ? null : round(gain, 2),
      priceLevel: priceLevelOf(c.price, referencePrice, stale),
      offHighway,
    };
  });

  const sorted = sortStations(ranked, 'score');
  const recommended = sorted.find((s) => !s.excluded && s.openNow !== false) ?? null;

  return {
    mode,
    heading,
    halfAngle,
    radiusKm: params.radiusKm,
    fuel: params.fuel,
    onHighway,
    referencePrice: referencePrice === null ? null : round(referencePrice, 3),
    recommended,
    stations: sorted.slice(0, MAX_RESULTS),
    totalInArea: sorted.length,
  };
}

/** Tri de la liste. Les stations exclues passent toujours après les autres. */
export function sortStations(stations: readonly RankedStation[], key: SortKey): RankedStation[] {
  const cmp: Record<SortKey, (a: RankedStation, b: RankedStation) => number> = {
    score: (a, b) => (b.gain ?? -Infinity) - (a.gain ?? -Infinity) || a.distanceKm - b.distanceKm,
    price: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.distanceKm - b.distanceKm,
    distance: (a, b) => a.distanceKm - b.distanceKm,
  };
  return [...stations].sort((a, b) => Number(a.excluded) - Number(b.excluded) || cmp[key](a, b));
}

function round(v: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}
