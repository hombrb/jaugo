/** Contrat HTTP de l'API Jaugo, partagé par le serveur, le web et le futur client Expo. */
import type { DataSource, EpochDay, FuelId, Place, SearchMode, SearchResult, Station, StationHistory } from '@jaugo/core';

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

/** Jours d'historique renvoyés au maximum. */
export const HISTORY_MAX_DAYS = 365;

export interface StationHistoryResponse {
  /** Premier et dernier jour de la fenêtre (jours depuis 1970, calendrier de Paris). */
  from: EpochDay;
  to: EpochDay;
  /** Courbes en escalier par carburant (voir core/history.ts), vides tant qu'aucun relevé n'existe. */
  series: StationHistory;
}

export interface PlacesResponse {
  /** Villes ayant au moins une station, les plus pertinentes d'abord. */
  places: Place[];
}

export interface ErrorResponse {
  error: { code: 'bad_request' | 'not_found' | 'unavailable' | 'internal'; message: string };
}
