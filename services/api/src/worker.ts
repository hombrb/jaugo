import { ingest } from '@jaugo/ingest';
import type { Snapshot } from '@jaugo/core';
import { createApiHandler } from './handler';
import { cachedLoader, type SnapshotStore } from './snapshot-cache';

export interface Env {
  SNAPSHOTS: KVNamespace;
  ALLOWED_ORIGINS?: string;
}

const SNAPSHOT_KEY = 'snapshot:v1';
const VERSION_KEY = 'snapshot:v1:version';

function kvStore(kv: KVNamespace): SnapshotStore {
  return {
    version: () => kv.get(VERSION_KEY),
    read: () => kv.get<Snapshot>(SNAPSHOT_KEY, 'json'),
    async write(snapshot) {
      await kv.put(SNAPSHOT_KEY, JSON.stringify(snapshot));
      await kv.put(VERSION_KEY, snapshot.generatedAt);
    },
  };
}

// État par isolate : réutilisé entre requêtes tant que l'isolate vit.
let handler: ((r: Request) => Promise<Response>) | null = null;
let bootstrap: Promise<unknown> | null = null;

async function runIngest(env: Env): Promise<string> {
  const { snapshot, report } = await ingest({ log: (m) => console.log(m) });
  await kvStore(env.SNAPSHOTS).write(snapshot);
  return `${report.source}: ${report.stations} stations`;
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    handler ??= createApiHandler({
      loadSnapshot: cachedLoader(kvStore(env.SNAPSHOTS)),
      allowedOrigins: env.ALLOWED_ORIGINS,
    });
    const response = await handler(request);
    // Premier démarrage : aucun snapshot encore écrit par le cron.
    if (response.status === 503 && new URL(request.url).pathname !== '/v1/health') {
      bootstrap ??= runIngest(env)
        .catch((e) => console.error('ingest', String(e)))
        .finally(() => (bootstrap = null));
      ctx.waitUntil(bootstrap);
    }
    return response;
  },

  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(runIngest(env).then((m) => console.log(m)));
  },
} satisfies ExportedHandler<Env>;
