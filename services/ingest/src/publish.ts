import { DATA_PATHS, PLACES_PATH, type TileManifest } from '@jaugo/core';
import type { BlobStore } from './blob-store';
import type { TileSet } from './tileset';

export interface PublishReport {
  uploaded: number;
  skipped: number;
}

/**
 * Publie un jeu de tuiles : seules les tuiles dont l'empreinte a changé sont réécrites
 * (économise les écritures R2), le manifeste est écrit en dernier.
 */
export async function publishTileSet(
  set: TileSet,
  store: BlobStore,
  opts: { concurrency?: number; log?: (m: string) => void } = {},
): Promise<PublishReport> {
  const log = opts.log ?? (() => {});
  let previous: TileManifest | null = null;
  try {
    const raw = await store.get(DATA_PATHS.manifest);
    previous = raw ? (JSON.parse(raw) as TileManifest) : null;
  } catch (e) {
    log(`manifeste précédent illisible (${e instanceof Error ? e.message : e}), republication complète`);
  }

  const keys: string[] = [];
  for (const [tile, hash] of Object.entries(set.manifest.tiles)) {
    if (previous?.tiles[tile] !== hash) keys.push(DATA_PATHS.tile(tile));
  }
  for (const [tile, hash] of Object.entries(set.manifest.services)) {
    if (previous?.services?.[tile] !== hash) keys.push(DATA_PATHS.services(tile));
  }
  if (previous?.indexHash !== set.manifest.indexHash) keys.push(DATA_PATHS.index);
  if (set.manifest.placesHash && previous?.placesHash !== set.manifest.placesHash) keys.push(PLACES_PATH);

  const queue = [...keys];
  const worker = async () => {
    for (let key = queue.shift(); key; key = queue.shift()) await store.put(key, set.files.get(key)!);
  };
  await Promise.all(Array.from({ length: opts.concurrency ?? 8 }, worker));
  await store.put(DATA_PATHS.manifest, set.files.get(DATA_PATHS.manifest)!);

  const total = set.files.size - 1;
  log(`publication : ${keys.length + 1} fichiers écrits, ${total - keys.length} inchangés`);
  return { uploaded: keys.length + 1, skipped: total - keys.length };
}
