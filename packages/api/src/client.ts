import { roundCoord } from '@jaugo/core';
import type { ErrorResponse, PlacesResponse, SearchQuery, SearchResponse, StationHistoryResponse, StationResponse } from './contract';

export class JaugoApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'JaugoApiError';
  }
}

export interface JaugoClientOptions {
  baseUrl: string;
  fetch?: typeof fetch;
}

export interface JaugoClient {
  search(query: SearchQuery, init?: { signal?: AbortSignal }): Promise<SearchResponse>;
  station(id: string, init?: { signal?: AbortSignal }): Promise<StationResponse>;
  stationHistory(id: string, init?: { signal?: AbortSignal }): Promise<StationHistoryResponse>;
  places(query: string, init?: { signal?: AbortSignal }): Promise<PlacesResponse>;
}

/**
 * Sérialise la requête. La position est arrondie (~100 m) avant d'être envoyée :
 * le serveur ne reçoit jamais la position exacte (RGPD).
 */
export function searchParams(q: SearchQuery): URLSearchParams {
  const p = new URLSearchParams({
    lat: roundCoord(q.lat).toString(),
    lon: roundCoord(q.lon).toString(),
    fuel: q.fuel,
    radius: String(q.radiusKm),
  });
  if (q.mode) p.set('mode', q.mode);
  if (typeof q.heading === 'number') p.set('heading', String(Math.round(q.heading)));
  if (typeof q.speedKmh === 'number') p.set('speed', String(Math.round(q.speedKmh)));
  return p;
}

export function createJaugoClient(options: JaugoClientOptions): JaugoClient {
  const base = options.baseUrl.replace(/\/+$/, '');
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await doFetch(`${base}${path}`, { signal, headers: { accept: 'application/json' } });
    if (!res.ok) {
      let body: ErrorResponse | null = null;
      try {
        body = (await res.json()) as ErrorResponse;
      } catch {
        /* corps non JSON */
      }
      throw new JaugoApiError(res.status, body?.error.code ?? 'internal', body?.error.message ?? `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  return {
    search: (query, init) => get<SearchResponse>(`/v1/search?${searchParams(query)}`, init?.signal),
    station: (id, init) => get<StationResponse>(`/v1/stations/${encodeURIComponent(id)}`, init?.signal),
    places: (query, init) => get<PlacesResponse>(`/v1/places?${new URLSearchParams({ q: query.trim() })}`, init?.signal),
    stationHistory: (id, init) => get<StationHistoryResponse>(`/v1/stations/${encodeURIComponent(id)}/history`, init?.signal),
  };
}
