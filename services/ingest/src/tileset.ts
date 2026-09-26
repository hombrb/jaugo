import { createHash } from 'node:crypto';
import {
  buildPlaces,
  DATA_PATHS,
  encodePlace,
  encodeStation,
  PLACES_PATH,
  TILE_SIZE_DEG,
  tileKey,
  type Snapshot,
  type Station,
  type TileManifest,
} from '@jaugo/core';

export interface TileSet {
  manifest: TileManifest;
  /** Chemin → contenu JSON. */
  files: Map<string, string>;
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

/**
 * Découpe un snapshot en tuiles de lignes compactes (voir tile-codec.ts). Les services, utiles
 * seulement dans la fiche et rarement modifiés, sont rangés à part pour alléger les tuiles
 * et éviter de les réécrire.
 * Le contenu des tuiles ne dépend pas de la date d'ingestion : une tuile inchangée garde la même empreinte.
 */
export function buildTileSet(snapshot: Snapshot, size = TILE_SIZE_DEG): TileSet {
  const groups = new Map<string, Station[]>();
  const index: Record<string, string> = {};
  for (const s of [...snapshot.stations].sort((a, b) => a.id.localeCompare(b.id))) {
    const key = tileKey(s.lat, s.lon, size);
    index[s.id] = key;
    const g = groups.get(key);
    if (g) g.push(s);
    else groups.set(key, [s]);
  }

  const files = new Map<string, string>();
  const tiles: Record<string, string> = {};
  const services: Record<string, string> = {};
  for (const [key, stations] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const tile = JSON.stringify(stations.map(encodeStation));
    files.set(DATA_PATHS.tile(key), tile);
    tiles[key] = hash(tile);
    const withServices = stations.filter((s) => s.services.length);
    if (withServices.length) {
      const json = JSON.stringify(Object.fromEntries(withServices.map((s) => [s.id, s.services])));
      files.set(DATA_PATHS.services(key), json);
      services[key] = hash(json);
    }
  }
  const indexJson = JSON.stringify(index);
  files.set(DATA_PATHS.index, indexJson);
  const placesJson = JSON.stringify(buildPlaces(snapshot.stations).map(encodePlace));
  files.set(PLACES_PATH, placesJson);

  const manifest: TileManifest = {
    version: 1,
    generatedAt: snapshot.generatedAt,
    source: snapshot.source,
    sourceUpdatedAt: snapshot.sourceUpdatedAt,
    tileSize: size,
    stationCount: snapshot.stations.length,
    tiles,
    services,
    indexHash: hash(indexJson),
    placesHash: hash(placesJson),
  };
  files.set(DATA_PATHS.manifest, JSON.stringify(manifest));
  return { manifest, files };
}
