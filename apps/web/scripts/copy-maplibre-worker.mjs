// MapLibre 6 charge son worker comme module ES via une URL : on le sert depuis /public
// (Turbopack ne réécrit pas cette URL). Lancé automatiquement avant dev et build.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve('maplibre-gl/package.json')) + '/dist';
const out = new URL('../public/maplibre/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) copyFileSync(join(dist, f), join(out, f));
