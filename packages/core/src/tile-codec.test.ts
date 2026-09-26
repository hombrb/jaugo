import { describe, expect, it } from 'vitest';
import { decodeStation, encodeStation } from './tile-codec';
import { stationAt } from './test-utils';

describe('tile codec', () => {
  it('round-trips a station (dates to the minute)', () => {
    const s = stationAt(0, 3, 1.789, {
      brand: 'Total',
      highway: true,
      automate24: false,
      services: ['Wifi'],
      hours: [
        { day: 1, closed: false, slots: [{ open: '07:00', close: '12:00' }, { open: '14:00', close: '19:00' }] },
        { day: 7, closed: true, slots: [] },
      ],
      shortages: { e85: { type: 'definitive', since: '2024-01-02T03:04:05.000Z' } },
    });
    const back = decodeStation(JSON.parse(JSON.stringify(encodeStation(s))), ['Wifi']);
    expect(back).toMatchObject({ id: s.id, brand: 'Total', highway: true, automate24: false, services: ['Wifi'], hours: s.hours });
    expect(back.lat).toBeCloseTo(s.lat, 5);
    expect(back.prices.gazole!.price).toBe(1.789);
    expect(Date.parse(back.prices.gazole!.updatedAt)).toBe(Math.floor(Date.parse(s.prices.gazole!.updatedAt) / 60_000) * 60_000);
    expect(back.shortages.e85).toEqual({ type: 'definitive', since: '2024-01-02T03:04Z' });
  });

  it('keeps unknown hours as null', () => {
    expect(decodeStation(encodeStation(stationAt(0, 1, 1.8))).hours).toBeNull();
  });
});
