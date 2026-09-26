import { describe, expect, it } from 'vitest';
import { angleDiffDeg, bearingDeg, cardinalFr, circularMeanDeg, destination, distanceKm, roundCoord, searchAreaRing } from './geo';

describe('geo', () => {
  it('computes Paris–Lyon distance', () => {
    expect(distanceKm({ lat: 48.8566, lon: 2.3522 }, { lat: 45.764, lon: 4.8357 })).toBeCloseTo(391.5, 0);
  });

  it('computes bearings', () => {
    expect(bearingDeg({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(0);
    expect(bearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(90);
    expect(bearingDeg({ lat: 0, lon: 0 }, { lat: -1, lon: 0 })).toBeCloseTo(180);
  });

  it('destination is inverse of distance/bearing', () => {
    const o = { lat: 48.8, lon: 2.3 };
    const d = destination(o, 37, 12);
    expect(distanceKm(o, d)).toBeCloseTo(12, 5);
    expect(bearingDeg(o, d)).toBeCloseTo(37, 1);
  });

  it('angle diff wraps around', () => {
    expect(angleDiffDeg(350, 10)).toBe(20);
    expect(angleDiffDeg(10, 350)).toBe(-20);
    expect(angleDiffDeg(0, 180)).toBe(180);
  });

  it('circular mean handles north wrap', () => {
    expect(circularMeanDeg([350, 10])).toBeCloseTo(0);
    expect(circularMeanDeg([])).toBeNull();
    expect(circularMeanDeg([0, 180])).toBeNull();
  });

  it('rounds coordinates to ~100 m', () => {
    expect(roundCoord(48.856613)).toBe(48.857);
  });

  it('builds a closed cone ring and circle ring', () => {
    const cone = searchAreaRing({ lat: 48, lon: 2 }, 10, 0, 45);
    expect(cone[0]).toEqual(cone[cone.length - 1]);
    const circle = searchAreaRing({ lat: 48, lon: 2 }, 10, null, 180, 12);
    expect(circle).toHaveLength(13);
  });

  it('names directions in French', () => {
    expect(cardinalFr(2)).toBe('Nord');
    expect(cardinalFr(95)).toBe('Est');
    expect(cardinalFr(225)).toBe('Sud-Ouest');
  });
});
