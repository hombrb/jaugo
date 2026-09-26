/** Génère un snapshot local : `pnpm --filter @jaugo/ingest snapshot [chemin]`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ingest } from './ingest';

const out = resolve(process.argv[2] ?? '../../.data/snapshot.json');
const { snapshot, report } = await ingest({ log: (m) => console.log(m) });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(snapshot));
console.log(`Snapshot ${report.source} écrit dans ${out} (${snapshot.stations.length} stations)`);
