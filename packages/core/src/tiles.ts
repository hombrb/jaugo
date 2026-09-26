/**
 * Découpage des stations en tuiles pour un stockage objet (R2) : l'API ne lit que les tuiles
 * qui couvrent le rayon demandé, ce qui tient dans les limites CPU du plan gratuit des Workers.
 */
import type { LatLon } from './geo';
import type { DataSource } from './types';

export const TILE_SIZE_DEG = 0.25;

export interface TileManifest {
  version: 1;
  generatedAt: string;
  source: DataSource;
  sourceUpdatedAt: string;
  tileSize: number;
  stationCount: number;
  /** Clé de tuile → empreinte de la tuile (lignes encodées, voir tile-codec.ts). */
  tiles: Record<string, string>;
  /** Clé de tuile → empreinte du fichier de services (absent si aucun service). */
  services: Record<string, string>;
  /** Empreinte de l'index id → tuile. */
  indexHash: string;
  /** Empreinte du fichier des villes (voir places.ts). */
  placesHash?: string;
}

export const DATA_PATHS = {
  manifest: 'v1/manifest.json',
  index: 'v1/index.json',
  tile: (key: string) => `v1/tiles/${key}.json`,
  services: (key: string) => `v1/services/${key}.json`,
};

export function tileKey(lat: number, lon: number, size = TILE_SIZE_DEG): string {
  return `${Math.floor(lat / size)}_${Math.floor(lon / size)}`;
}

/** Tuiles intersectant la boîte englobante du cercle. */
export function tileKeysForRadius(center: LatLon, radiusKm: number, size = TILE_SIZE_DEG): string[] {
  const dLat = radiusKm / 110.574;
  const dLon = radiusKm / (111.32 * Math.max(0.01, Math.cos((center.lat * Math.PI) / 180)));
  const y0 = Math.floor((center.lat - dLat) / size);
  const y1 = Math.floor((center.lat + dLat) / size);
  const x0 = Math.floor((center.lon - dLon) / size);
  const x1 = Math.floor((center.lon + dLon) / size);
  const keys: string[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keys.push(`${y}_${x}`);
  return keys;
}
