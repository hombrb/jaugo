import { dropOutlierPrices, type DataSource, type Snapshot, type Station } from '@jaugo/core';
import { normalizeStation, type RawStation } from './normalize';
import { fetchOpendatasoft } from './opendatasoft';
import { fetchRoulezEco } from './roulez-eco';

export interface IngestOptions {
  fetch?: typeof fetch;
  now?: Date;
  /** Délai max par source. */
  timeoutMs?: number;
  log?: (msg: string) => void;
}

export interface IngestReport {
  source: DataSource;
  stations: number;
  droppedInvalid: number;
  droppedOutliers: number;
  errors: string[];
}

export function buildSnapshot(raw: readonly RawStation[], source: DataSource, now = new Date()) {
  const normalized: Station[] = [];
  let droppedInvalid = 0;
  const seen = new Set<string>();
  for (const r of raw) {
    const s = normalizeStation(r);
    if (!s || seen.has(s.id)) {
      droppedInvalid++;
      continue;
    }
    seen.add(s.id);
    normalized.push(s);
  }
  const { stations, dropped } = dropOutlierPrices(normalized);
  let latest = 0;
  for (const s of stations) {
    for (const p of Object.values(s.prices)) {
      const t = Date.parse(p.updatedAt);
      // Ignore d'éventuelles dates dans le futur (horloge station déréglée).
      if (t > latest && t <= now.getTime() + 3_600_000) latest = t;
    }
  }
  const snapshot: Snapshot = {
    version: 1,
    generatedAt: now.toISOString(),
    source,
    sourceUpdatedAt: new Date(latest || now.getTime()).toISOString(),
    stations,
  };
  return { snapshot, droppedInvalid, droppedOutliers: dropped };
}

/** Ingestion : API Opendatasoft, puis flux XML roulez-eco en secours. */
export async function ingest(opts: IngestOptions = {}): Promise<{ snapshot: Snapshot; report: IngestReport }> {
  const fetchImpl = opts.fetch ?? fetch;
  const log = opts.log ?? (() => {});
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const errors: string[] = [];
  const sources: [DataSource, (f: typeof fetch, s?: AbortSignal) => Promise<RawStation[]>][] = [
    ['opendatasoft', fetchOpendatasoft],
    ['roulez-eco', fetchRoulezEco],
  ];
  for (const [source, fetcher] of sources) {
    try {
      const raw = await fetcher(fetchImpl, AbortSignal.timeout(timeoutMs));
      const { snapshot, droppedInvalid, droppedOutliers } = buildSnapshot(raw, source, opts.now);
      log(`${source}: ${snapshot.stations.length} stations (${droppedInvalid} invalides, ${droppedOutliers} prix aberrants)`);
      return {
        snapshot,
        report: { source, stations: snapshot.stations.length, droppedInvalid, droppedOutliers, errors },
      };
    } catch (e) {
      const msg = `${source}: ${e instanceof Error ? e.message : String(e)}`;
      errors.push(msg);
      log(`échec ${msg}`);
    }
  }
  throw new Error(`Ingestion impossible — ${errors.join(' | ')}`);
}
