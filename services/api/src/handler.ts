import { SOURCE_ATTRIBUTION, StationSearch, isFuelId, type SearchMode, type Snapshot } from '@jaugo/core';
import type { DataMeta, ErrorResponse, SearchQuery, SearchResponse, StationResponse } from '@jaugo/api';
import { roundCoord } from '@jaugo/core';

export interface HandlerOptions {
  /** Renvoie le snapshot courant (mis en cache par l'appelant). */
  loadSnapshot: () => Promise<Snapshot | null>;
  allowedOrigins?: string;
}

type Handler = (request: Request) => Promise<Response>;

/**
 * Handler HTTP indépendant de la plateforme (Worker, Node, Edge Function).
 * Ne journalise ni ne stocke jamais la position reçue.
 */
export function createApiHandler(options: HandlerOptions): Handler {
  let indexed: { key: string; search: StationSearch } | null = null;

  async function getSearch(): Promise<{ snapshot: Snapshot; search: StationSearch } | null> {
    const snapshot = await options.loadSnapshot();
    if (!snapshot) return null;
    if (indexed?.key !== snapshot.generatedAt) {
      indexed = { key: snapshot.generatedAt, search: new StationSearch(snapshot.stations) };
    }
    return { snapshot, search: indexed.search };
  }

  return async (request) => {
    const cors = corsHeaders(request, options.allowedOrigins ?? '*');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return error(405, 'bad_request', 'Méthode non autorisée', cors);

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if (path === '/v1/health') {
        const snapshot = await options.loadSnapshot();
        return json(
          snapshot
            ? { ok: true, stations: snapshot.stations.length, ...meta(snapshot) }
            : { ok: false, stations: 0 },
          snapshot ? 200 : 503,
          { ...cors, 'cache-control': 'no-store' },
        );
      }

      if (path === '/v1/search') {
        const parsed = parseSearchQuery(url.searchParams);
        if ('error' in parsed) return error(400, 'bad_request', parsed.error, cors);
        const ctx = await getSearch();
        if (!ctx) return error(503, 'unavailable', 'Données indisponibles, réessayez dans un instant', cors);
        const q = parsed.query;
        const result = ctx.search.search({
          lat: q.lat,
          lon: q.lon,
          fuel: q.fuel,
          radiusKm: q.radiusKm,
          heading: q.heading ?? null,
          mode: q.mode,
          speedKmh: q.speedKmh,
        });
        const body: SearchResponse = { meta: meta(ctx.snapshot), query: q, result };
        return json(body, 200, { ...cors, 'cache-control': 'public, max-age=60' });
      }

      const m = /^\/v1\/stations\/([\w-]{1,32})$/.exec(path);
      if (m) {
        const ctx = await getSearch();
        if (!ctx) return error(503, 'unavailable', 'Données indisponibles', cors);
        const station = ctx.search.get(m[1]!);
        if (!station) return error(404, 'not_found', 'Station inconnue', cors);
        const body: StationResponse = { meta: meta(ctx.snapshot), station };
        return json(body, 200, { ...cors, 'cache-control': 'public, max-age=300' });
      }

      return error(404, 'not_found', 'Route inconnue', cors);
    } catch (e) {
      console.error('api error', e instanceof Error ? e.message : e);
      return error(500, 'internal', 'Erreur interne', cors);
    }
  };
}

export function parseSearchQuery(p: URLSearchParams): { query: SearchQuery } | { error: string } {
  const num = (k: string) => {
    const v = p.get(k);
    if (v === null || v.trim() === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : Number.NaN;
  };
  const lat = num('lat');
  const lon = num('lon');
  if (lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon)) {
    return { error: 'lat et lon sont requis' };
  }
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return { error: 'Coordonnées invalides' };
  const fuel = p.get('fuel') ?? 'gazole';
  if (!isFuelId(fuel)) return { error: 'Carburant inconnu' };
  const radius = num('radius') ?? 10;
  if (Number.isNaN(radius) || radius <= 0 || radius > 50) return { error: 'Rayon invalide (1 à 50 km)' };
  const mode = (p.get('mode') ?? 'ahead') as SearchMode;
  if (mode !== 'ahead' && mode !== 'around') return { error: 'Mode invalide' };
  const heading = num('heading');
  if (heading !== undefined && (Number.isNaN(heading) || heading < 0 || heading > 360)) {
    return { error: 'Cap invalide' };
  }
  const speed = num('speed');
  if (speed !== undefined && (Number.isNaN(speed) || speed < 0 || speed > 400)) return { error: 'Vitesse invalide' };
  return {
    query: {
      // Arrondi côté serveur aussi, au cas où un client enverrait une position précise.
      lat: roundCoord(lat),
      lon: roundCoord(lon),
      fuel,
      radiusKm: radius,
      mode,
      ...(heading !== undefined ? { heading } : {}),
      ...(speed !== undefined ? { speedKmh: speed } : {}),
    },
  };
}

function meta(s: Snapshot): DataMeta {
  return {
    source: s.source,
    attribution: SOURCE_ATTRIBUTION,
    sourceUpdatedAt: s.sourceUpdatedAt,
    generatedAt: s.generatedAt,
  };
}

function corsHeaders(request: Request, allowed: string): Record<string, string> {
  const origin = request.headers.get('origin');
  const list = allowed.split(',').map((o) => o.trim());
  const allow = list.includes('*') ? '*' : origin && list.includes(origin) ? origin : '';
  const h: Record<string, string> = {
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'accept, content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (allow) h['access-control-allow-origin'] = allow;
  return h;
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

function error(status: number, code: ErrorResponse['error']['code'], message: string, headers: Record<string, string>) {
  return json({ error: { code, message } } satisfies ErrorResponse, status, { ...headers, 'cache-control': 'no-store' });
}
