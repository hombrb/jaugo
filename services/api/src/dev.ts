/**
 * Serveur de développement Node : même handler et même lecture par tuiles que le Worker,
 * avec un « R2 » local dans .data/r2. `pnpm dev:api` → http://localhost:8787
 */
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { DATA_PATHS, type TileManifest } from '@jaugo/core';
import { buildTileSet, fsStore, ingest, publishTileSet, recordDailyHistory } from '@jaugo/ingest';
import { createApiHandler } from './handler';
import { tiledRepository } from './repository';

const PORT = Number(process.env.PORT ?? 8787);
const ROOT = resolve(process.env.DATA_DIR ?? new URL('../../../.data/r2', import.meta.url).pathname);
const REFRESH_MS = 15 * 60 * 1000;
const store = fsStore(ROOT);

async function refresh() {
  try {
    const { snapshot } = await ingest({ log: (m) => console.log(`[ingest] ${m}`) });
    await publishTileSet(buildTileSet(snapshot), store, { log: (m) => console.log(`[ingest] ${m}`) });
    await recordDailyHistory(snapshot, store, { log: (m) => console.log(`[ingest] ${m}`) });
  } catch (e) {
    console.error('[ingest]', e instanceof Error ? e.message : e);
  }
}

const raw = await store.get(DATA_PATHS.manifest);
const manifest = raw ? (JSON.parse(raw) as TileManifest) : null;
const stale = !manifest || Date.now() - Date.parse(manifest.generatedAt) > REFRESH_MS;
if (stale && process.env.OFFLINE !== '1') await refresh();
if (process.env.OFFLINE !== '1') setInterval(refresh, REFRESH_MS).unref();

const handler = createApiHandler({ repository: tiledRepository(store, { manifestTtlMs: 5_000 }) });

createServer(async (req, res) => {
  const request = new Request(`http://localhost:${PORT}${req.url ?? '/'}`, {
    method: req.method,
    headers: Object.entries(req.headers).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as [string, string]] : [])),
  });
  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => console.log(`API Jaugo sur http://localhost:${PORT} (données : ${ROOT})`));
