import { createApiHandler } from './handler';
import { tiledRepository, type BlobReader } from './repository';

/**
 * API en lecture seule, compatible avec le plan gratuit des Workers : l'ingestion tourne
 * dans GitHub Actions et publie des tuiles dans R2 ; chaque requête ne lit que les tuiles utiles.
 */
export interface Env {
  DATA: R2Bucket;
  ALLOWED_ORIGINS?: string;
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
    handler ??= createApiHandler({ repository: tiledRepository(r2Reader(env.DATA)), allowedOrigins: env.ALLOWED_ORIGINS });
    return handler(request);
  },
} satisfies ExportedHandler<Env>;
