import { destination, type Snapshot, type Station } from '@jaugo/core';
import type { PlacesResponse, SearchResponse, StationHistoryResponse, StationResponse } from '@jaugo/api';
import { describe, expect, it } from 'vitest';
import { buildTileSet, memoryStore, recordDailyHistory } from '@jaugo/ingest';
import { createApiHandler, parseSearchQuery } from './handler';
import { snapshotRepository, tiledRepository } from './repository';

const origin = { lat: 48.8566, lon: 2.3522 };
const now = new Date();
const station = (id: string, bearing: number, km: number, price: number): Station => ({
  id,
  ...destination(origin, bearing, km),
  address: 'Rue',
  city: 'Paris',
  postcode: '75001',
  department: '75',
  highway: false,
  automate24: true,
  hours: null,
  services: [],
  prices: { gazole: { price, updatedAt: now.toISOString() } },
  shortages: {},
});

const snapshot: Snapshot = {
  version: 1,
  generatedAt: now.toISOString(),
  source: 'opendatasoft',
  sourceUpdatedAt: now.toISOString(),
  stations: [station('1', 0, 3, 1.8), station('2', 10, 5, 1.7), station('3', 180, 4, 1.6), station('4', -20, 6, 1.9)],
};

const handler = createApiHandler({ repository: snapshotRepository(async () => snapshot) });
const get = (path: string, headers: Record<string, string> = {}) =>
  handler(new Request(`https://api.test${path}`, { headers }));

describe('API handler', () => {
  it('searches ahead and returns attribution', async () => {
    const res = await get(`/v1/search?lat=${origin.lat}&lon=${origin.lon}&fuel=gazole&radius=10&heading=0`);
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const body = (await res.json()) as SearchResponse;
    expect(body.meta.attribution).toMatch(/prix-carburants\.gouv\.fr/);
    expect(body.result.recommended?.id).toBe('2');
    expect(body.result.stations.map((s) => s.id)).not.toContain('3');
    expect(body.query.lat).toBe(48.857);
  });

  it('returns a station', async () => {
    const res = await get('/v1/stations/3');
    expect(((await res.json()) as StationResponse).station.id).toBe('3');
    expect((await get('/v1/stations/999')).status).toBe(404);
  });

  it('finds a town by name', async () => {
    const body = (await (await get('/v1/places?q=pari')).json()) as PlacesResponse;
    expect(body.places).toMatchObject([{ name: 'Paris', postcodes: ['75001'], stations: 4 }]);
    expect((await get('/v1/places?q=p')).status).toBe(400);
  });

  it('validates input', async () => {
    expect((await get('/v1/search?lat=abc&lon=2')).status).toBe(400);
    expect((await get('/v1/search?lat=48&lon=2&fuel=kerosene')).status).toBe(400);
    expect((await get('/v1/search?lat=48&lon=2&radius=500')).status).toBe(400);
    expect(parseSearchQuery(new URLSearchParams('lat=48&lon=2&heading=400'))).toHaveProperty('error');
  });

  it('answers 503 without data and handles CORS preflight', async () => {
    const empty = createApiHandler({ repository: snapshotRepository(async () => null), allowedOrigins: 'https://jaugo.app' });
    const res = await empty(new Request('https://api.test/v1/search?lat=48&lon=2', { headers: { origin: 'https://jaugo.app' } }));
    expect(res.status).toBe(503);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://jaugo.app');
    const pre = await empty(new Request('https://api.test/v1/search', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('tiledRepository', () => {
  const withServices = { ...snapshot, stations: snapshot.stations.map((s) => (s.id === '3' ? { ...s, services: ['Wifi'] } : s)) };
  const files = () => Object.fromEntries(buildTileSet(withServices).files);

  it('serves the same results as the full snapshot', async () => {
    const tiled = createApiHandler({ repository: tiledRepository(memoryStore(files())) });
    const path = `/v1/search?lat=${origin.lat}&lon=${origin.lon}&fuel=gazole&radius=10&heading=0`;
    const a = (await (await tiled(new Request(`https://api.test${path}`))).json()) as SearchResponse;
    const b = (await (await get(path)).json()) as SearchResponse;
    expect(a.result.stations.map((s) => s.id)).toEqual(b.result.stations.map((s) => s.id));
    const health = await (await tiled(new Request('https://api.test/v1/health'))).json();
    expect(health).toMatchObject({ ok: true, stations: 4 });
  });

  it('serves the town index', async () => {
    const repo = tiledRepository(memoryStore(files()));
    expect((await repo.places())?.search('paris').map((p) => p.name)).toEqual(['Paris']);
  });

  it('merges services back into station details', async () => {
    const repo = tiledRepository(memoryStore(files()));
    expect((await repo.byId('3'))?.services).toEqual(['Wifi']);
    expect(await repo.byId('999')).toBeNull();
  });

  it('reads only the tiles covering the radius and caches them', async () => {
    const store = memoryStore(files());
    const reads: string[] = [];
    const repo = tiledRepository({ get: (k) => (reads.push(k), store.get(k)) });
    await repo.near(origin, 5);
    await repo.near(origin, 5);
    expect(reads.filter((k) => k.includes('/tiles/')).length).toBeLessThanOrEqual(4);
    expect(new Set(reads).size).toBe(reads.length);
  });

  it('reloads a tile when its hash changes', async () => {
    let t = 0;
    const store = memoryStore(files());
    const repo = tiledRepository(store, { manifestTtlMs: 1000, clock: () => t });
    expect((await repo.near(origin, 10))?.find((s) => s.id === '1')?.prices.gazole?.price).toBe(1.8);
    const updated = { ...snapshot, stations: snapshot.stations.map((s) => (s.id === '1' ? { ...s, prices: { gazole: { price: 1.5, updatedAt: now.toISOString() } } } : s)) };
    for (const [k, v] of buildTileSet(updated).files) store.data.set(k, v);
    t = 2000;
    expect((await repo.near(origin, 10))?.find((s) => s.id === '1')?.prices.gazole?.price).toBe(1.5);
  });

  it('serves the daily price history of a station', async () => {
    const store = memoryStore(files());
    const day1 = new Date(now.getTime() - 3 * 86_400_000);
    await recordDailyHistory(snapshot, store, { now: day1, force: true });
    const cheaper = { ...snapshot, stations: snapshot.stations.map((s) => (s.id === '1' ? { ...s, prices: { gazole: { price: 1.75, updatedAt: now.toISOString() } } } : s)) };
    await recordDailyHistory(cheaper, store, { now, force: true });
    const h = createApiHandler({ repository: tiledRepository(store), clock: () => now });
    const res = await h(new Request('https://api.test/v1/stations/1/history'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as StationHistoryResponse;
    expect(body.to - body.from).toBe(365);
    expect(body.series.gazole?.map((p) => p[1])).toEqual([1800, 1750]);
    expect(body.series.gazole?.[1]?.[0]).toBe(body.to);
    expect((await h(new Request('https://api.test/v1/stations/999/history'))).status).toBe(404);
    // Sans relevé : réponse vide, pas d'erreur.
    const fresh = createApiHandler({ repository: tiledRepository(memoryStore(files())) });
    expect(((await (await fresh(new Request('https://api.test/v1/stations/2/history'))).json()) as StationHistoryResponse).series).toEqual({});
  });

  it('returns 503 when nothing has been published', async () => {
    const h = createApiHandler({ repository: tiledRepository(memoryStore()) });
    expect((await h(new Request('https://api.test/v1/search?lat=48&lon=2'))).status).toBe(503);
  });
});
