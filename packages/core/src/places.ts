/**
 * Recherche d'une ville, pour qui ne partage pas sa position. Les villes viennent des stations
 * elles-mêmes (aucun service de géocodage externe) : chaque commune avec au moins une station,
 * placée au centre de ses stations.
 */
import type { LatLon } from './geo';
import type { Station } from './types';

export interface Place extends LatLon {
  name: string;
  /** Codes postaux des stations, le plus fréquent d'abord. */
  postcodes: string[];
  department: string;
  /** Nombre de stations : sert à classer les homonymes (les grandes villes d'abord). */
  stations: number;
}

/** Ligne compacte du fichier des villes : [nom, codes postaux séparés par des espaces, département, lat, lon, stations]. */
export type PlaceRow = [string, string, string, number, number, number];

export const PLACES_PATH = 'v1/places.json';

/** Minuscules sans accents ni ponctuation, « st » → « saint ». */
export function normalizePlaceName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\b(st|ste)\b/g, (m) => (m === 'st' ? 'saint' : 'sainte'));
}

/** Retire « Cedex » et l'arrondissement (« Paris 15e », « Lyon 3eme ») pour regrouper une même commune. */
function communeKey(city: string): string {
  return normalizePlaceName(city)
    .replace(/\bcedex\b.*$/, '')
    .replace(/\s+\d+\s*(e|er|eme|ieme)?$/, '')
    .trim();
}

export function buildPlaces(stations: readonly Station[]): Place[] {
  const groups = new Map<
    string,
    { department: string; lat: number; lon: number; n: number; names: Map<string, number>; postcodes: Map<string, number> }
  >();
  for (const s of stations) {
    const base = communeKey(s.city);
    if (!base) continue;
    const key = `${base}|${s.department}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { department: s.department, lat: 0, lon: 0, n: 0, names: new Map(), postcodes: new Map() }));
    g.lat += s.lat;
    g.lon += s.lon;
    g.n++;
    const name = s.city.replace(/\s+cedex\b.*$/i, '').replace(/\s+\d+\s*(e|er|ème|eme|ieme|ième)?$/i, '').trim();
    g.names.set(name, (g.names.get(name) ?? 0) + 1);
    g.postcodes.set(s.postcode, (g.postcodes.get(s.postcode) ?? 0) + 1);
  }
  // Nom le plus fréquent ; à égalité, celui avec accents ou tirets (souvent la graphie officielle).
  const richness = (s: string) => s.normalize('NFD').length - s.length + (s.match(/-/g)?.length ?? 0);
  const ranked = (m: Map<string, number>, tie: (a: string, b: string) => number) =>
    [...m].sort((a, b) => b[1] - a[1] || tie(a[0], b[0])).map(([k]) => k);
  return [...groups.values()]
    .map((g) => ({
      name: ranked(g.names, (a, b) => richness(b) - richness(a) || a.localeCompare(b))[0]!,
      postcodes: ranked(g.postcodes, (a, b) => a.localeCompare(b)).filter(Boolean),
      department: g.department,
      lat: Math.round((g.lat / g.n) * 1e4) / 1e4,
      lon: Math.round((g.lon / g.n) * 1e4) / 1e4,
      stations: g.n,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.department.localeCompare(b.department));
}

export const encodePlace = (p: Place): PlaceRow => [p.name, p.postcodes.join(' '), p.department, p.lat, p.lon, p.stations];
export const decodePlace = (r: PlaceRow): Place => ({
  name: r[0],
  postcodes: r[1] ? r[1].split(' ') : [],
  department: r[2],
  lat: r[3],
  lon: r[4],
  stations: r[5],
});

/** Précision affichée à côté du nom : le code postal s'il est unique, sinon le département. */
export function placeDetail(p: Place): string {
  return p.postcodes.length === 1 ? p.postcodes[0]! : p.department;
}

/** Index de recherche : noms normalisés calculés une seule fois. */
export class PlaceSearch {
  private readonly entries: { place: Place; norm: string }[];

  constructor(places: readonly Place[]) {
    this.entries = places.map((place) => ({ place, norm: normalizePlaceName(place.name) }));
  }

  /** Par code postal (chiffres) ou par nom : exact, puis début du nom, début d'un mot, puis contenu. */
  search(query: string, limit = 8): Place[] {
    const q = query.trim();
    if (/^\d{2,5}$/.test(q)) {
      return this.entries
        .filter((e) => e.place.postcodes.some((c) => c.startsWith(q)))
        .sort((a, b) => b.place.stations - a.place.stations)
        .slice(0, limit)
        .map((e) => e.place);
    }
    const n = normalizePlaceName(q);
    if (n.length < 2) return [];
    const scored: { place: Place; score: number }[] = [];
    for (const e of this.entries) {
      const score =
        e.norm === n ? 0 : e.norm.startsWith(n) ? 1 : e.norm.includes(` ${n}`) ? 2 : e.norm.includes(n) ? 3 : -1;
      if (score >= 0) scored.push({ place: e.place, score });
    }
    return scored
      .sort((a, b) => a.score - b.score || b.place.stations - a.place.stations || a.place.name.length - b.place.name.length)
      .slice(0, limit)
      .map((s) => s.place);
  }
}
