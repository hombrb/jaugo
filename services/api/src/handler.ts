import { historyWindow, isFuelId, parisDay, roundCoord, searchStations, type SearchMode } from '@jaugo/core';
import { HISTORY_MAX_DAYS, type ErrorResponse, type PlacesResponse, type SearchQuery, type SearchResponse, type StationHistoryResponse, type StationResponse } from '@jaugo/api';
import type { StationRepository } from './repository';

export interface HandlerOptions {
  repository: StationRepository;
  allowedOrigins?: string;
  clock?: () => Date;
}

type Handler = (request: Request) => Promise<Response>;

/**
 * Handler HTTP indépendant de la plateforme (Worker, Node, Edge Function).
 * Ne journalise ni ne stocke jamais la position reçue.
 */
export function createApiHandler(options: HandlerOptions): Handler {
  const repo = options.repository;

  return async (request) => {
    const cors = corsHeaders(request, options.allowedOrigins ?? '*');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return error(405, 'bad_request', 'Méthode non autorisée', cors);

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if (path === '/v1/health') {
        const m = await repo.meta();
        const { stationCount = 0, ...meta } = m ?? {};
        return json(
          m ? { ok: true, stations: stationCount, ...meta } : { ok: false, stations: 0 },
          m ? 200 : 503,
          { ...cors, 'cache-control': 'no-store' },
        );
      }

      if (path === '/v1/search') {
        const parsed = parseSearchQuery(url.searchParams);
        if ('error' in parsed) return error(400, 'bad_request', parsed.error, cors);
        const q = parsed.query;
        const [m, pool] = await Promise.all([repo.meta(), repo.near(q, q.radiusKm)]);
        if (!m || !pool) return error(503, 'unavailable', 'Données indisponibles, réessayez dans un instant', cors);
        const { stationCount: _count, ...meta } = m;
        const result = searchStations(pool, {
          lat: q.lat,
          lon: q.lon,
          fuel: q.fuel,
          radiusKm: q.radiusKm,
          heading: q.heading ?? null,
          mode: q.mode,
          speedKmh: q.speedKmh,
        });
        const body: SearchResponse = { meta, query: q, result };
        return json(body, 200, { ...cors, 'cache-control': 'public, max-age=60' });
      }

      if (path === '/v1/places') {
        const q = (url.searchParams.get('q') ?? '').trim();
        if (q.length < 2 || q.length > 64) return error(400, 'bad_request', 'Recherche de 2 à 64 caractères', cors);
        const index = await repo.places();
        if (!index) return error(503, 'unavailable', 'Données indisponibles, réessayez dans un instant', cors);
        const body: PlacesResponse = { places: index.search(q) };
        return json(body, 200, { ...cors, 'cache-control': 'public, max-age=86400' });
      }

      const m = /^\/v1\/stations\/([\w-]{1,32})$/.exec(path);
      if (m) {
        const meta = await repo.meta();
        if (!meta) return error(503, 'unavailable', 'Données indisponibles', cors);
        const station = await repo.byId(m[1]!);
        if (!station) return error(404, 'not_found', 'Station inconnue', cors);
        const { stationCount: _count, ...dataMeta } = meta;
        const body: StationResponse = { meta: dataMeta, station };
        return json(body, 200, { ...cors, 'cache-control': 'public, max-age=300' });
      }

      const h = /^\/v1\/stations\/([\w-]{1,32})\/history$/.exec(path);
      if (h) {
        const today = parisDay(options.clock?.() ?? new Date());
        const from = today.day - HISTORY_MAX_DAYS;
        const years = [...new Set([parisDay(new Date(from * 86_400_000)).year, today.year])];
        const history = await repo.history(h[1]!, years);
        if (!history) return error(404, 'not_found', 'Station inconnue', cors);
        const body: StationHistoryResponse = { from, to: today.day, series: historyWindow(history, from) };
        return json(body, 200, { ...cors, 'cache-control': 'public, max-age=3600' });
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
