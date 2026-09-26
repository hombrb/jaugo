import { describe, expect, it } from 'vitest';
import { destination } from './geo';
import { tileKey, tileKeysForRadius } from './tiles';

describe('tiles', () => {
  it('computes tile keys', () => {
    expect(tileKey(48.86, 2.35)).toBe('195_9');
    expect(tileKey(43.3, -1.2)).toBe('173_-5');
  });

  it('covers every point of the search circle', () => {
    const center = { lat: 48.86, lon: 2.35 };
    const keys = new Set(tileKeysForRadius(center, 20));
    for (let b = 0; b < 360; b += 15) {
      const p = destination(center, b, 19.9);
      expect(keys.has(tileKey(p.lat, p.lon))).toBe(true);
    }
    expect(keys.size).toBeLessThan(20);
  });
});
