import { describe, expect, it } from 'vitest';
import { createJaugoClient, JaugoApiError, searchParams } from './client';

describe('searchParams', () => {
  it('rounds the position before sending it', () => {
    const p = searchParams({ lat: 48.856613, lon: 2.352222, fuel: 'gazole', radiusKm: 10, heading: 12.7, mode: 'ahead' });
    expect(p.get('lat')).toBe('48.857');
    expect(p.get('lon')).toBe('2.352');
    expect(p.get('heading')).toBe('13');
    expect(p.get('radius')).toBe('10');
  });

  it('omits unknown heading', () => {
    expect(searchParams({ lat: 1, lon: 2, fuel: 'e10', radiusKm: 5, heading: null }).has('heading')).toBe(false);
  });
});

describe('createJaugoClient', () => {
  it('calls the API and surfaces errors', async () => {
    const calls: string[] = [];
    const client = createJaugoClient({
      baseUrl: 'https://api.example/',
      fetch: (async (url: string) => {
        calls.push(url);
        return Response.json({ error: { code: 'not_found', message: 'Station inconnue' } }, { status: 404 });
      }) as unknown as typeof fetch,
    });
    await expect(client.station('42')).rejects.toBeInstanceOf(JaugoApiError);
    expect(calls[0]).toBe('https://api.example/v1/stations/42');
  });
});
