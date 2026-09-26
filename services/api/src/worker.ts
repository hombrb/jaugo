import { createApiHandler } from './handler';
import { tiledRepository, type BlobReader } from './repository';

/**
 * API en lecture seule, compatible avec le plan gratuit des Workers : l'ingestion tourne
 * dans GitHub Actions et publie des tuiles dans R2 ; chaque requête ne lit que les tuiles utiles.
 */
export interface Env {
  DATA: R2Bucket;
  ALLOWED_ORIGINS?: string;
  /** Présent en déploiement « tout-en-un » (wrangler.jsonc à la racine) : fichiers de la web app. */
  ASSETS?: Fetcher;
}

function r2Reader(bucket: R2Bucket): BlobReader {
  return {
    async get(key) {
      const obj = await bucket.get(key);
      return obj ? obj.text() : null;
    },
  };
}

// État par isolate : tuiles parsées réutilisées entre requêtes tant que l'isolate vit.
let handler: ((r: Request) => Promise<Response>) | null = null;

export default {
  async fetch(request, env): Promise<Response> {
    // Les fichiers statiques existants sont servis avant le Worker ; le reste hors API
    // (page inconnue) renvoie la page 404 de la web app.
    if (env.ASSETS && !new URL(request.url).pathname.startsWith('/v1/')) return env.ASSETS.fetch(request);
    handler ??= createApiHandler({ repository: tiledRepository(r2Reader(env.DATA)), allowedOrigins: env.ALLOWED_ORIGINS });
    return handler(request);
  },
} satisfies ExportedHandler<Env>;
