/**
 * Serveur de développement Node : même handler que le Worker, snapshot en fichier.
 * `pnpm dev:api` → http://localhost:8787
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import type { Snapshot } from '@jaugo/core';
import { ingest } from '@jaugo/ingest';
import { createApiHandler } from './handler';

const PORT = Number(process.env.PORT ?? 8787);
const FILE = resolve(process.env.SNAPSHOT_FILE ?? new URL('../../../.data/snapshot.json', import.meta.url).pathname);
const REFRESH_MS = 15 * 60 * 1000;

let snapshot: Snapshot | null = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Snapshot) : null;

async function refresh() {
  try {
    const res = await ingest({ log: (m) => console.log(`[ingest] ${m}`) });
    snapshot = res.snapshot;
    mkdirSync(dirname(FILE), { recursive: true });
    writeFileSync(FILE, JSON.stringify(snapshot));
  } catch (e) {
    console.error('[ingest]', e instanceof Error ? e.message : e);
  }
}

const stale = !snapshot || Date.now() - Date.parse(snapshot.generatedAt) > REFRESH_MS;
if (stale && process.env.OFFLINE !== '1') await refresh();
if (process.env.OFFLINE !== '1') setInterval(refresh, REFRESH_MS).unref();

const handler = createApiHandler({ loadSnapshot: async () => snapshot });

createServer(async (req, res) => {
  const request = new Request(`http://localhost:${PORT}${req.url ?? '/'}`, {
    method: req.method,
    headers: Object.entries(req.headers).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as [string, string]] : [])),
  });
  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => {
  console.log(`API Jaugo sur http://localhost:${PORT} (${snapshot?.stations.length ?? 0} stations)`);
});
