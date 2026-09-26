import { describe, expect, it } from 'vitest';
import { formatAge, formatCentsDelta, formatDistance, formatGain, formatPrice, titleCase } from './format';
import { navigationUrl } from './nav';
import { dropOutlierPrices, freshnessOf, isOpenAt, median, parisDayMinutes } from './quality';
import { stationAt } from './test-utils';

describe('quality', () => {
  it('computes medians', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('drops prices outside ±30% of the department median', () => {
    const s = [stationAt(0, 1, 1.8), stationAt(0, 2, 1.85), stationAt(0, 3, 1.9), stationAt(0, 4, 0.9)];
    const { stations, dropped } = dropOutlierPrices(s);
    expect(dropped).toBe(1);
    expect(stations[3]!.prices.gazole).toBeUndefined();
    expect(stations[0]!.prices.gazole?.price).toBe(1.8);
  });

  it('grades price freshness', () => {
    expect([2, 12, 48, 100, null].map(freshnessOf)).toEqual(['fresh', 'recent', 'aging', 'stale', 'unknown']);
  });

  it('computes Paris local time', () => {
    // 2026-09-26 est un samedi ; 10:00 UTC = 12:00 à Paris (UTC+2)
    expect(parisDayMinutes(new Date('2026-09-26T10:00:00Z'))).toEqual({ day: 6, minutes: 720 });
  });

  it('checks opening hours', () => {
    const hours = [1, 2, 3, 4, 5, 6, 7].map((day) => ({
      day,
      closed: day === 7,
      slots: [{ open: '07:00', close: '20:00' }],
    }));
    const s = stationAt(0, 1, 1.8, { automate24: false, hours });
    expect(isOpenAt(s, new Date('2026-09-26T10:00:00Z'))).toBe(true);
    expect(isOpenAt(s, new Date('2026-09-26T19:30:00Z'))).toBe(false); // 21:30 Paris
    expect(isOpenAt(s, new Date('2026-09-27T10:00:00Z'))).toBe(false); // dimanche fermé
    expect(isOpenAt({ ...s, hours: null }, new Date())).toBeNull();
    expect(isOpenAt({ ...s, automate24: true }, new Date('2026-09-27T10:00:00Z'))).toBe(true);
  });
});

describe('format', () => {
  it('formats French numbers', () => {
    expect(formatPrice(1.749)).toBe('1,749');
    expect(formatDistance(0.42)).toBe('420 m');
    expect(formatDistance(3.26)).toBe('3,3 km');
    expect(formatDistance(23.6)).toBe('24 km');
    expect(formatGain(3.2)).toBe('+3,20 €');
    expect(formatGain(-1.1)).toBe('−1,10 €');
    expect(formatAge(2.2)).toBe('il y a 2 h');
    expect(formatAge(0.2)).toBe('il y a 12 min');
    expect(formatAge(80)).toBe('il y a 3 j');
    expect(formatCentsDelta(2.21, 2.25)).toBe('−4 c');
    expect(formatCentsDelta(2.272, 2.25)).toBe('+2 c');
    expect(formatCentsDelta(2.252, 2.25)).toBe('=');
    expect(formatCentsDelta(null, 2.25)).toBeNull();
    expect(titleCase("SAINT-JEAN D'ANGELY")).toBe("Saint-Jean D'Angely");
  });

  it('builds navigation deep links', () => {
    const to = { lat: 48.1, lon: 2.2 };
    expect(navigationUrl('waze', to)).toBe('https://waze.com/ul?ll=48.100000,2.200000&navigate=yes');
    expect(navigationUrl('google', to)).toContain('destination=48.100000,2.200000');
    expect(navigationUrl('apple', to)).toContain('daddr=48.100000,2.200000');
  });
});
