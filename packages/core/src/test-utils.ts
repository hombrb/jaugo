import { destination, type LatLon } from './geo';
import type { FuelId, Station } from './types';

export const ORIGIN: LatLon = { lat: 48.8566, lon: 2.3522 };
export const NOW = new Date('2026-09-26T10:00:00Z');

export function hoursAgo(h: number, now = NOW): string {
  return new Date(now.getTime() - h * 3_600_000).toISOString();
}

let seq = 0;
export function stationAt(
  bearing: number,
  km: number,
  price: number | null,
  opts: Partial<Station> & { fuel?: FuelId; ageHours?: number } = {},
): Station {
  const p = destination(ORIGIN, bearing, km);
  const fuel = opts.fuel ?? 'gazole';
  const { fuel: _f, ageHours, ...rest } = opts;
  return {
    id: String(++seq),
    lat: p.lat,
    lon: p.lon,
    address: 'Rue test',
    city: 'Paris',
    postcode: '75001',
    department: '75',
    highway: false,
    automate24: true,
    hours: null,
    services: [],
    prices: price === null ? {} : { [fuel]: { price, updatedAt: hoursAgo(ageHours ?? 1) } },
    shortages: {},
    ...rest,
  };
}
