import {
  DATA_PATHS,
  decodeStation,
  decodePlace,
  HISTORY_PATHS,
  PLACES_PATH,
  PlaceSearch,
  buildPlaces,
  type PlaceRow,
  type HistoryFile,
  type StationHistory,
  type TileRow,
  StationSearch,
  tileKeysForRadius,
  type LatLon,
  type Snapshot,
  type Station,
  type TileManifest,
} from '@jaugo/core';
import type { DataMeta } from '@jaugo/api';
import { SOURCE_ATTRIBUTION } from '@jaugo/core';

/** Accès aux stations, quel que soit le stockage. */
export interface StationRepository {
  meta(): Promise<(DataMeta & { stationCount: number }) | null>;
  /** Stations candidates autour d'un point (à filtrer ensuite par distance exacte). */
  near(center: LatLon, radiusKm: number): Promise<Station[] | null>;
  byId(id: string): Promise<Station | null>;
  /** Historique de la station pour chaque année demandée (dans l'ordre), null si la station est inconnue. */
  history(id: string, years: number[]): Promise<StationHistory[] | null>;
  /** Index des villes, null si aucune donnée. */
  places(): Promise<PlaceSearch | null>;
}

/** Lecture seule d'un stockage objet (R2 binding, système de fichiers, mémoire). */
export interface BlobReader {
  get(key: string): Promise<string | null>;
}

const metaOf = (m: { source: DataMeta['source']; sourceUpdatedAt: string; generatedAt: string }) => ({
  source: m.source,
  attribution: SOURCE_ATTRIBUTION,
  sourceUpdatedAt: m.sourceUpdatedAt,
  generatedAt: m.generatedAt,
});

/** Snapshot complet en mémoire (tests, outils). */
export function snapshotRepository(load: () => Promise<Snapshot | null>): StationRepository {
  let indexed: { key: string; search: StationSearch; snapshot: Snapshot; places?: PlaceSearch } | null = null;
  const get = async () => {
    const snapshot = await load();
    if (!snapshot) return null;
    if (indexed?.key !== snapshot.generatedAt) {
      indexed = { key: snapshot.generatedAt, search: new StationSearch(snapshot.stations), snapshot };
    }
    return indexed;
  };
  return {
    async meta() {
      const ctx = await get();
      return ctx ? { ...metaOf(ctx.snapshot), stationCount: ctx.snapshot.stations.length } : null;
    },
    async near(center, radiusKm) {
      const ctx = await get();
      return ctx ? ctx.search.candidates(center, radiusKm) : null;
    },
    async byId(id) {
      return (await get())?.search.get(id) ?? null;
    },
    async history(id, years) {
      return (await get())?.search.get(id) ? years.map(() => ({})) : null;
    },
    async places() {
      const ctx = await get();
      if (!ctx) return null;
      return (ctx.places ??= new PlaceSearch(buildPlaces(ctx.snapshot.stations)));
    },
  };
}

export interface TiledOptions {
  /** Intervalle de revérification du manifeste. */
  manifestTtlMs?: number;
  /** Nombre max de tuiles parsées gardées en mémoire. */
  maxTiles?: number;
  clock?: () => number;
}

/**
 * Stations découpées en tuiles (voir services/ingest/src/tileset.ts). Chaque recherche ne lit
 * et ne parse que les tuiles qui couvrent le rayon ; les tuiles parsées restent en cache
 * tant que leur empreinte ne change pas.
 */
export function tiledRepository(store: BlobReader, opts: TiledOptions = {}): StationRepository {
  const ttl = opts.manifestTtlMs ?? 60_000;
  const maxTiles = opts.maxTiles ?? 400;
  const clock = opts.clock ?? (() => Date.now());
  let manifest: TileManifest | null = null;
  let checkedAt = -Infinity;
  let manifestLoading: Promise<TileManifest | null> | null = null;
  /** Lignes parsées + stations décodées à la demande (seules celles proches d'une recherche). */
  const tiles = new Map<string, { hash: string; rows: TileRow[]; decoded: (Station | undefined)[] }>();
  let index: { hash: string; map: Record<string, string> } | null = null;
  let places: { hash: string; search: PlaceSearch } | null = null;

  async function getManifest(): Promise<TileManifest | null> {
    if (manifest && clock() - checkedAt < ttl) return manifest;
    manifestLoading ??= (async () => {
      try {
        const raw = await store.get(DATA_PATHS.manifest);
        checkedAt = clock();
        if (raw) manifest = JSON.parse(raw) as TileManifest;
        return manifest;
      } finally {
        manifestLoading = null;
      }
    })();
    return manifestLoading;
  }

  async function getTile(m: TileManifest, key: string) {
    const hash = m.tiles[key];
    if (!hash) return null;
    const cached = tiles.get(key);
    if (cached?.hash === hash) {
      // Rafraîchit l'ordre LRU
      tiles.delete(key);
      tiles.set(key, cached);
      return cached;
    }
    const raw = await store.get(DATA_PATHS.tile(key));
    const rows = raw ? (JSON.parse(raw) as TileRow[]) : [];
    const entry = { hash, rows, decoded: new Array<Station | undefined>(rows.length) };
    tiles.set(key, entry);
    while (tiles.size > maxTiles) tiles.delete(tiles.keys().next().value!);
    return entry;
  }

  async function tileOf(m: TileManifest, id: string): Promise<string | undefined> {
    if (index?.hash !== m.indexHash) {
      const raw = await store.get(DATA_PATHS.index);
      index = { hash: m.indexHash, map: raw ? (JSON.parse(raw) as Record<string, string>) : {} };
    }
    return index.map[id];
  }

  const decodeAt = (t: { rows: TileRow[]; decoded: (Station | undefined)[] }, i: number) =>
    (t.decoded[i] ??= decodeStation(t.rows[i]!));

  return {
    async meta() {
      const m = await getManifest();
      return m ? { ...metaOf(m), stationCount: m.stationCount } : null;
    },
    async near(center, radiusKm) {
      const m = await getManifest();
      if (!m) return null;
      const keys = tileKeysForRadius(center, radiusKm, m.tileSize).filter((k) => m.tiles[k]);
      const parts = await Promise.all(keys.map((k) => getTile(m, k)));
      // Préfiltre équirectangulaire sur les lignes brutes : on ne décode que les stations proches.
      const kx = 111.32 * Math.cos((center.lat * Math.PI) / 180);
      const max2 = (radiusKm * 1.02 + 0.1) ** 2;
      const out: Station[] = [];
      for (const t of parts) {
        if (!t) continue;
        for (let i = 0; i < t.rows.length; i++) {
          const r = t.rows[i]!;
          const dy = (r[1] - center.lat) * 110.574;
          const dx = (r[2] - center.lon) * kx;
          if (dx * dx + dy * dy <= max2) out.push(decodeAt(t, i));
        }
      }
      return out;
    },
    async byId(id) {
      const m = await getManifest();
      if (!m) return null;
      const key = await tileOf(m, id);
      if (!key) return null;
      const [tile, servicesRaw] = await Promise.all([
        getTile(m, key),
        m.services?.[key] ? store.get(DATA_PATHS.services(key)) : Promise.resolve(null),
      ]);
      const i = tile ? tile.rows.findIndex((r) => r[0] === id) : -1;
      if (!tile || i < 0) return null;
      const services = servicesRaw ? ((JSON.parse(servicesRaw) as Record<string, string[]>)[id] ?? []) : [];
      return { ...decodeAt(tile, i), services };
    },
    async places() {
      const m = await getManifest();
      if (!m?.placesHash) return null;
      if (places?.hash !== m.placesHash) {
        const raw = await store.get(PLACES_PATH);
        places = { hash: m.placesHash, search: new PlaceSearch(raw ? (JSON.parse(raw) as PlaceRow[]).map(decodePlace) : []) };
      }
      return places.search;
    },
    async history(id, years) {
      const m = await getManifest();
      if (!m) return null;
      const key = await tileOf(m, id);
      if (!key) return null;
      const files = await Promise.all(years.map((y) => store.get(HISTORY_PATHS.file(y, key))));
      return files.map((raw) => (raw ? ((JSON.parse(raw) as HistoryFile)[id] ?? {}) : {}));
    },
  };
}
