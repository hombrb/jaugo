import { destination, type Snapshot, type Station } from '@jaugo/core';
import type { SearchResponse, StationResponse } from '@jaugo/api';
import { describe, expect, it } from 'vitest';
import { createApiHandler, parseSearchQuery } from './handler';
import { cachedLoader } from './snapshot-cache';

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

const handler = createApiHandler({ loadSnapshot: async () => snapshot });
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

  it('validates input', async () => {
    expect((await get('/v1/search?lat=abc&lon=2')).status).toBe(400);
    expect((await get('/v1/search?lat=48&lon=2&fuel=kerosene')).status).toBe(400);
    expect((await get('/v1/search?lat=48&lon=2&radius=500')).status).toBe(400);
    expect(parseSearchQuery(new URLSearchParams('lat=48&lon=2&heading=400'))).toHaveProperty('error');
  });

  it('answers 503 without data and handles CORS preflight', async () => {
    const empty = createApiHandler({ loadSnapshot: async () => null, allowedOrigins: 'https://jaugo.app' });
    const res = await empty(new Request('https://api.test/v1/search?lat=48&lon=2', { headers: { origin: 'https://jaugo.app' } }));
    expect(res.status).toBe(503);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://jaugo.app');
    const pre = await empty(new Request('https://api.test/v1/search', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('cachedLoader', () => {
  it('re-reads the snapshot only when its version changes', async () => {
    let version = 'a';
    let reads = 0;
    let t = 0;
    const load = cachedLoader(
      {
        version: async () => version,
        read: async () => {
          reads++;
          return { ...snapshot, generatedAt: version };
        },
        write: async () => {},
      },
      1000,
      () => t,
    );
    await load();
    await load();
    t = 2000;
    await load();
    expect(reads).toBe(1);
    version = 'b';
    t = 4000;
    expect((await load())?.generatedAt).toBe('b');
    expect(reads).toBe(2);
  });
});
