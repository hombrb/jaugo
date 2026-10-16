import { DATA_PATHS, decodeStation, destination, type Snapshot, type Station, type TileManifest, type TileRow } from '@jaugo/core';
import { describe, expect, it } from 'vitest';
import { memoryStore } from './blob-store';
import { publishTileSet } from './publish';
import { r2Store, signV4 } from './r2';
import { buildTileSet } from './tileset';

const station = (id: string, bearing: number, km: number, price: number): Station => ({
  id,
  ...destination({ lat: 48.86, lon: 2.35 }, bearing, km),
  address: 'Rue',
  city: 'Paris',
  postcode: '75001',
  department: '75',
  highway: false,
  automate24: true,
  hours: null,
  services: id === '1' ? ['Wifi'] : [],
  prices: { gazole: { price, updatedAt: '2026-09-26T08:00:00.000Z' } },
  shortages: {},
});

const snapshot = (prices: number[], generatedAt = '2026-09-26T10:00:00.000Z'): Snapshot => ({
  version: 1,
  generatedAt,
  source: 'opendatasoft',
  sourceUpdatedAt: generatedAt,
  stations: [station('1', 0, 1, prices[0]!), station('2', 90, 40, prices[1]!), station('3', 180, 80, prices[2]!)],
});

describe('buildTileSet', () => {
  it('splits stations into tiles with services kept apart', () => {
    const set = buildTileSet(snapshot([1.8, 1.9, 2.0]));
    expect(set.manifest.stationCount).toBe(3);
    expect(Object.keys(set.manifest.tiles)).toHaveLength(3);
    const index = JSON.parse(set.files.get(DATA_PATHS.index)!) as Record<string, string>;
    const rows = JSON.parse(set.files.get(DATA_PATHS.tile(index['1']!))!) as TileRow[];
    expect(decodeStation(rows[0]!)).toMatchObject({ id: '1', services: [], prices: { gazole: { price: 1.8 } } });
    expect(set.files.has(DATA_PATHS.services(index['2']!))).toBe(false);
    expect(JSON.parse(set.files.get(DATA_PATHS.services(index['1']!))!)).toEqual({ '1': ['Wifi'] });
  });
});

describe('publishTileSet', () => {
  it('only rewrites changed tiles and writes the manifest last', async () => {
    const store = memoryStore();
    const first = await publishTileSet(buildTileSet(snapshot([1.8, 1.9, 2.0])), store);
    expect(first.uploaded).toBe(3 + 1 + 1 + 1 + 1); // 3 tuiles, 1 fichier de services, index, villes, manifeste
    expect(store.puts.at(-1)).toBe(DATA_PATHS.manifest);

    store.puts.length = 0;
    const second = await publishTileSet(buildTileSet(snapshot([1.8, 1.95, 2.0], '2026-09-26T10:30:00.000Z')), store);
    expect(second.uploaded).toBe(1 + 1); // une tuile et le manifeste
    const manifest = JSON.parse(store.data.get(DATA_PATHS.manifest)!) as TileManifest;
    expect(manifest.generatedAt).toBe('2026-09-26T10:30:00.000Z');
  });
});

describe('signV4', () => {
  it('matches the AWS S3 GET object example', () => {
    // Exemple de la documentation AWS « Signature Calculations for the Authorization Header ».
    const headers = signV4({
      method: 'GET',
      url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
      headers: { Range: 'bytes=0-9' },
      payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      region: 'us-east-1',
      service: 's3',
      date: new Date('2013-05-24T00:00:00Z'),
    });
    expect(headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
        'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
        'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
    );
  });

  it('targets the R2 S3 endpoint', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const store = r2Store({
      accountId: 'acc',
      accessKeyId: 'k',
      secretAccessKey: 's',
      bucket: 'jaugo-data',
      fetch: (async (url: URL, init: RequestInit) => {
        calls.push({ url: String(url), init });
        return new Response(null, { status: init.method === 'GET' ? 404 : 200 });
      }) as unknown as typeof fetch,
    });
    expect(await store.get('v1/manifest.json')).toBeNull();
    await store.put('v1/tiles/195_9.json', '[]');
    expect(calls[1]!.url).toBe('https://acc.r2.cloudflarestorage.com/jaugo-data/v1/tiles/195_9.json');
    expect((calls[1]!.init.headers as Record<string, string>).authorization).toMatch(/Credential=k\/\d{8}\/auto\/s3\/aws4_request/);
  });

  it('retries transient R2 failures', async () => {
    const statuses: (number | 'network')[] = [502, 'network', 200];
    let calls = 0;
    const store = r2Store({
      accountId: 'acc',
      accessKeyId: 'k',
      secretAccessKey: 's',
      bucket: 'jaugo-data',
      retryDelayMs: 0,
      fetch: (async () => {
        const s = statuses[calls++]!;
        if (s === 'network') throw new TypeError('fetch failed');
        return new Response('bad gateway', { status: s });
      }) as unknown as typeof fetch,
    });
    await store.put('v1/tiles/173_10.json', '[]');
    expect(calls).toBe(3);
  });

  it('gives up after the last retry and does not retry client errors', async () => {
    let calls = 0;
    const make = (status: number) =>
      r2Store({
        accountId: 'acc',
        accessKeyId: 'k',
        secretAccessKey: 's',
        bucket: 'jaugo-data',
        retries: 2,
        retryDelayMs: 0,
        fetch: (async () => {
          calls++;
          return new Response('nope', { status });
        }) as unknown as typeof fetch,
      });
    await expect(make(502).put('a.json', '[]')).rejects.toThrow('HTTP 502');
    expect(calls).toBe(3);
    calls = 0;
    await expect(make(403).put('a.json', '[]')).rejects.toThrow('HTTP 403');
    expect(calls).toBe(1);
  });
});
