import { createJaugoClient } from '@jaugo/api';

/**
 * URL de l'API. Sans variable, en production : même origine que le site (déploiement
 * « tout-en-un » où le Worker sert aussi /v1/*) ; en développement : serveur local.
 */
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:8787');
export const api = createJaugoClient({ baseUrl: API_URL });
