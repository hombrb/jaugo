import { searchAreaRing } from './geo';
import type { LatLon } from './geo';
import type { PriceLevel, SearchResult } from './search';
import { freshnessOf, type Freshness } from './quality';
import { formatPrice } from './format';

export interface MapPin {
  id: string;
  lat: number;
  lon: number;
  label: string;
  level: PriceLevel;
  recommended: boolean;
  freshness: Freshness;
  /** 0 = moins cher, 1 = plus cher (pour la colorisation en dégradé). */
  rank: number | null;
}

export interface MapModel {
  center: LatLon;
  /** Anneau [lon, lat] de la zone de recherche (cône ou cercle). */
  area: [number, number][];
  pins: MapPin[];
}

/** Données prêtes à afficher par n'importe quelle implémentation de carte (MapLibre, react-native-maps…). */
export function buildMapModel(center: LatLon, result: SearchResult): MapModel {
  const prices = result.stations.filter((s) => !s.excluded && s.price !== null).map((s) => s.price!);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return {
    center,
    area: searchAreaRing(center, result.radiusKm, result.heading, result.halfAngle),
    pins: result.stations.map((s) => ({
      id: s.id,
      lat: s.lat,
      lon: s.lon,
      label: s.price === null ? '—' : formatPrice(s.price),
      level: s.excluded && s.price !== null && s.priceLevel !== 'stale' ? 'unknown' : s.priceLevel,
      recommended: result.recommended?.id === s.id,
      freshness: freshnessOf(s.priceAgeHours),
      rank: s.excluded || s.price === null || max === min ? null : Math.round(((s.price - min) / (max - min)) * 100) / 100,
    })),
  };
}
