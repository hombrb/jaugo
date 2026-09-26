/** Contrat HTTP de l'API Jaugo, partagé par le serveur, le web et le futur client Expo. */
import type { DataSource, FuelId, SearchMode, SearchResult, Station } from '@jaugo/core';

export const API_VERSION = 'v1';

export interface DataMeta {
  source: DataSource;
  /** Mention obligatoire (Licence ouverte). */
  attribution: string;
  /** Mise à jour de prix la plus récente dans le flux. */
  sourceUpdatedAt: string;
  /** Date d'ingestion par Jaugo. */
  generatedAt: string;
}

export interface SearchQuery {
  lat: number;
  lon: number;
  fuel: FuelId;
  radiusKm: number;
  heading?: number | null;
  mode?: SearchMode;
  speedKmh?: number;
}

export interface SearchResponse {
  meta: DataMeta;
  query: SearchQuery;
  result: SearchResult;
}

export interface StationResponse {
  meta: DataMeta;
  station: Station;
}

export interface ErrorResponse {
  error: { code: 'bad_request' | 'not_found' | 'unavailable' | 'internal'; message: string };
}
