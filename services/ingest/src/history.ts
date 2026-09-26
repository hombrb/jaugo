import {
  appendDailyPrices,
  HISTORY_PATHS,
  HISTORY_RECORD_HOUR,
  parisDay,
  TILE_SIZE_DEG,
  tileKey,
  type HistoryFile,
  type HistoryState,
  type Snapshot,
  type Station,
} from '@jaugo/core';
import type { BlobStore } from './blob-store';

export interface HistoryReport {
  recorded: boolean;
  written: number;
}

/**
 * Relevé quotidien des prix : au premier passage après HISTORY_RECORD_HOUR (heure de Paris),
 * ajoute le prix du jour à chaque fichier tuile/année et ne réécrit que ceux qui changent.
 * L'état (dernier jour relevé) est écrit en dernier : un passage interrompu sera repris.
 */
export async function recordDailyHistory(
  snapshot: Snapshot,
  store: BlobStore,
  opts: { now?: Date; concurrency?: number; force?: boolean; log?: (m: string) => void } = {},
): Promise<HistoryReport> {
  const log = opts.log ?? (() => {});
  const now = opts.now ?? new Date();
  const { day, year, hour } = parisDay(now);
  if (!opts.force && hour < HISTORY_RECORD_HOUR) return { recorded: false, written: 0 };

  const rawState = await store.get(HISTORY_PATHS.state);
  const state = rawState ? (JSON.parse(rawState) as HistoryState) : null;
  if (state && state.lastDay >= day) return { recorded: false, written: 0 };

  const groups = new Map<string, Station[]>();
  for (const s of snapshot.stations) {
    const key = tileKey(s.lat, s.lon, TILE_SIZE_DEG);
    const g = groups.get(key);
    if (g) g.push(s);
    else groups.set(key, [s]);
  }

  let written = 0;
  const queue = [...groups];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const [tile, stations] = item;
      const path = HISTORY_PATHS.file(year, tile);
      const raw = await store.get(path);
      const file = raw ? (JSON.parse(raw) as HistoryFile) : {};
      if (appendDailyPrices(file, day, stations, now)) {
        await store.put(path, JSON.stringify(file));
        written++;
      }
    }
  };
  await Promise.all(Array.from({ length: opts.concurrency ?? 16 }, worker));
  await store.put(HISTORY_PATHS.state, JSON.stringify({ lastDay: day } satisfies HistoryState));
  log(`historique : relevé du jour, ${written}/${groups.size} fichiers écrits`);
  return { recorded: true, written };
}
