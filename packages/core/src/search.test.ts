import { describe, expect, it } from 'vitest';
import { buildMapModel } from './map-model';
import { estimateDetourKm, netGain, searchStations, sortStations, StationSearch } from './search';
import { NOW, ORIGIN, stationAt } from './test-utils';

const base = { ...ORIGIN, fuel: 'gazole' as const, radiusKm: 10, now: NOW };

describe('netGain', () => {
  it('matches the brief formula', () => {
    // 50 × (1.80 − 1.70) − 4 × 6.5/100 × 1.70 = 5 − 0.442
    expect(netGain(1.8, 1.7, 4)).toBeCloseTo(4.558, 3);
  });
});

describe('estimateDetourKm', () => {
  it('uses full round trip without heading', () => {
    expect(estimateDetourKm(5, null)).toBeCloseTo(13);
  });
  it('uses lateral offset for stations ahead', () => {
    expect(estimateDetourKm(5, 0)).toBeCloseTo(0);
    expect(estimateDetourKm(5, 30)).toBeCloseTo(2 * 2.5 * 1.3);
  });
  it('uses full round trip for stations behind', () => {
    expect(estimateDetourKm(0.5, 170)).toBeCloseTo(1.3);
  });
});

describe('searchStations', () => {
  const ahead1 = stationAt(0, 5, 1.8);
  const ahead2 = stationAt(20, 6, 1.75);
  const ahead3 = stationAt(-30, 4, 1.85);
  const behindCheap = stationAt(180, 3, 1.5);
  const behindClose = stationAt(180, 0.5, 1.9);
  const far = stationAt(0, 15, 1.4);
  const all = [ahead1, ahead2, ahead3, behindCheap, behindClose, far];

  it('filters by radius in around mode', () => {
    const r = searchStations(all, { ...base, mode: 'around' });
    expect(r.halfAngle).toBe(180);
    expect(r.stations.map((s) => s.id)).not.toContain(far.id);
    expect(r.stations).toHaveLength(5);
  });

  it('keeps only the ±45° cone ahead, plus stations under 1 km', () => {
    const r = searchStations(all, { ...base, heading: 0 });
    const ids = r.stations.map((s) => s.id);
    expect(r.halfAngle).toBe(45);
    expect(ids).toEqual(expect.arrayContaining([ahead1.id, ahead2.id, ahead3.id, behindClose.id]));
    expect(ids).not.toContain(behindCheap.id);
  });

  it('widens to ±90° when fewer than 3 stations', () => {
    const side = stationAt(80, 5, 1.8);
    const r = searchStations([ahead1, side], { ...base, heading: 0 });
    expect(r.halfAngle).toBe(90);
    expect(r.stations.map((s) => s.id)).toContain(side.id);
  });

  it('falls back to a circle when mode ahead has no heading', () => {
    const r = searchStations(all, { ...base, heading: null });
    expect(r.halfAngle).toBe(180);
    expect(r.heading).toBeNull();
  });

  it('recommends the best net saving and uses the cone median as reference', () => {
    const r = searchStations(all, { ...base, heading: 0 });
    // Prix du cône : 1.8, 1.75, 1.85, 1.9 → médiane 1.825
    expect(r.referencePrice).toBeCloseTo(1.825);
    expect(r.recommended?.id).toBe(ahead2.id);
    expect(r.recommended!.priceLevel).toBe('low');
  });

  it('excludes stale (>7 days), missing and shortage prices from the recommendation', () => {
    const veryOld = stationAt(0, 2, 1.2, { ageHours: 24 * 8 });
    const shortage = stationAt(5, 2, 1.3, { shortages: { gazole: { type: 'temporaire', since: NOW.toISOString() } } });
    const old = stationAt(-5, 3, 1.6, { ageHours: 80 });
    const r = searchStations([veryOld, shortage, old, ahead1, ahead2], { ...base, heading: 0 });
    const byId = new Map(r.stations.map((s) => [s.id, s]));
    expect(byId.get(veryOld.id)).toMatchObject({ excluded: true, gain: null });
    expect(byId.get(shortage.id)).toMatchObject({ excluded: true, shortage: true });
    expect(byId.get(old.id)).toMatchObject({ excluded: false, stale: true, priceLevel: 'stale' });
    expect(r.recommended?.id).toBe(old.id);
    // Les exclues sont en fin de liste
    expect(r.stations.slice(-2).every((s) => s.excluded)).toBe(true);
  });

  it('ignores stations that do not sell the fuel', () => {
    const noFuel = stationAt(0, 2, 1.5, { fuel: 'e85' });
    const r = searchStations([noFuel, ahead1], { ...base, mode: 'around' });
    expect(r.stations.map((s) => s.id)).toEqual([ahead1.id]);
  });

  it('skips closed stations for the recommendation', () => {
    const closed = stationAt(0, 2, 1.5, {
      automate24: false,
      hours: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, closed: true, slots: [] })),
    });
    const r = searchStations([closed, ahead1, ahead2], { ...base, heading: 0 });
    expect(r.stations[0]!.id).toBe(closed.id);
    expect(r.recommended?.id).not.toBe(closed.id);
  });

  it('prefers highway areas on the route when driving fast', () => {
    const aire = stationAt(0, 8, 1.95, { highway: true });
    const nearExit = stationAt(10, 8, 1.8); // latéral ≈ 1,4 km
    const farOff = stationAt(40, 8, 1.6); // latéral ≈ 5 km
    const r = searchStations([aire, nearExit, farOff], { ...base, heading: 0, speedKmh: 120 });
    expect(r.onHighway).toBe(true);
    const byId = new Map(r.stations.map((s) => [s.id, s]));
    expect(byId.get(aire.id)).toMatchObject({ detourKm: 0, offHighway: false });
    expect(byId.get(nearExit.id)).toMatchObject({ offHighway: true });
    expect(byId.has(farOff.id)).toBe(false);
  });
});

describe('sortStations', () => {
  it('sorts by price and distance', () => {
    const r = searchStations([stationAt(0, 5, 1.8), stationAt(0, 2, 1.9), stationAt(0, 8, 1.7)], {
      ...base,
      mode: 'around',
    });
    expect(sortStations(r.stations, 'price').map((s) => s.price)).toEqual([1.7, 1.8, 1.9]);
    expect(sortStations(r.stations, 'distance').map((s) => s.price)).toEqual([1.9, 1.8, 1.7]);
  });
});

describe('StationSearch', () => {
  it('uses the spatial index and finds by id', () => {
    const s = [stationAt(0, 3, 1.8), stationAt(90, 30, 1.7)];
    const search = new StationSearch(s);
    expect(search.search({ ...base, mode: 'around' }).stations).toHaveLength(1);
    expect(search.get(s[1]!.id)?.id).toBe(s[1]!.id);
  });
});

describe('buildMapModel', () => {
  it('colours pins and marks the recommendation', () => {
    const r = searchStations([stationAt(0, 5, 1.8), stationAt(10, 6, 1.7), stationAt(-10, 4, 1.9)], {
      ...base,
      heading: 0,
    });
    const m = buildMapModel(ORIGIN, r);
    expect(m.pins.filter((p) => p.recommended)).toHaveLength(1);
    expect(m.pins.map((p) => p.rank).sort()).toEqual([0, 0.5, 1]);
    expect(m.area[0]).toEqual([ORIGIN.lon, ORIGIN.lat]);
  });
});
