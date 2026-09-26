/**
 * Ingestion + publication des tuiles et relevé quotidien de l'historique des prix.
 *   pnpm --filter @jaugo/ingest publish:tiles           → R2 (variables R2_* requises), utilisé par GitHub Actions
 *   pnpm --filter @jaugo/ingest publish:tiles --fs DIR  → système de fichiers (dev)
 */
import { resolve } from 'node:path';
import { fsStore } from './blob-store';
import { recordDailyHistory } from './history';
import { ingest } from './ingest';
import { publishTileSet } from './publish';
import { r2ConfigFromEnv, r2Store } from './r2';
import { buildTileSet } from './tileset';

const fsIndex = process.argv.indexOf('--fs');
const store = fsIndex > 0 ? fsStore(resolve(process.argv[fsIndex + 1] ?? '../../.data/r2')) : r2Store(r2ConfigFromEnv());

const { snapshot } = await ingest({ log: (m) => console.log(m) });
const set = buildTileSet(snapshot);
await publishTileSet(set, store, { log: (m) => console.log(m) });
await recordDailyHistory(snapshot, store, { log: (m) => console.log(m) });
console.log(`${snapshot.stations.length} stations, ${Object.keys(set.manifest.tiles).length} tuiles`);
