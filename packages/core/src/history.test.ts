import { describe, expect, it } from 'vitest';
import { appendDailyPrices, formatDay, historyChart, historyPriceAt, historyWindow, parisDay, type HistoryFile } from './history';
import { NOW, stationAt } from './test-utils';

describe('parisDay', () => {
  it('uses the Paris calendar day', () => {
    // 23:30 UTC le 26 septembre = 01:30 à Paris le 27
    const d = parisDay(new Date('2026-09-26T23:30:00Z'));
    expect(d.day).toBe(Date.UTC(2026, 8, 27) / 86_400_000);
    expect(d.hour).toBe(1);
    expect(d.year).toBe(2026);
  });
});

describe('appendDailyPrices', () => {
  it('only stores price changes, once per day', () => {
    const file: HistoryFile = {};
    const s = stationAt(0, 1, 1.8, { ageHours: 2 });
    expect(appendDailyPrices(file, 100, [s], NOW)).toBe(true);
    expect(appendDailyPrices(file, 101, [s], NOW)).toBe(false);
    s.prices.gazole!.price = 1.789;
    expect(appendDailyPrices(file, 100, [s], NOW)).toBe(false); // jour déjà relevé
    expect(appendDailyPrices(file, 102, [s], NOW)).toBe(true);
    expect(file[s.id]).toEqual({ gazole: [[100, 1800], [102, 1789]] });
  });

  it('marks prices that disappear, go stale or run out', () => {
    const file: HistoryFile = {};
    const s = stationAt(0, 1, 1.8, { ageHours: 2 });
    appendDailyPrices(file, 100, [s], NOW);
    s.shortages.gazole = { type: 'temporaire', since: NOW.toISOString() };
    appendDailyPrices(file, 101, [s], NOW);
    expect(file[s.id]!.gazole).toEqual([[100, 1800], [101, 0]]);
    const old = stationAt(0, 1, 1.8, { ageHours: 24 * 8 });
    appendDailyPrices(file, 100, [old], NOW);
    expect(file[old.id]).toBeUndefined();
  });
});

describe('historyWindow', () => {
  it('merges years and starts at the window edge', () => {
    const w = historyWindow(
      [{ gazole: [[10, 1800], [20, 1850]] }, { gazole: [[30, 1850], [40, 1900]], e85: [[30, 0]] }],
      25,
    );
    expect(w).toEqual({ gazole: [[25, 1850], [40, 1900]] });
  });
});

describe('historyChart', () => {
  it('draws a step line with gaps', () => {
    const c = historyChart([[0, 1800], [5, 1900], [8, 0]], 0, 10, { width: 100, height: 22, padding: 1 });
    expect(c).toMatchObject({ min: 1.8, max: 1.9, last: null, change: null });
    expect(c!.path).toBe('M0 21H50V1H80');
  });

  it('ignores points before the window', () => {
    const c = historyChart([[-20, 1500], [-5, 1800], [5, 1900]], 0, 10, { width: 100, height: 22, padding: 1 });
    expect(c).toMatchObject({ min: 1.8, max: 1.9, change: 0.1 });
    expect(c!.path).toBe('M0 21H50V1H100');
  });

  it('returns null without prices', () => {
    expect(historyChart([], 0, 10, { width: 100, height: 20 })).toBeNull();
  });
});

describe('historyPriceAt', () => {
  it('reads the step value of a day', () => {
    const pts: [number, number][] = [[10, 1800], [20, 0], [30, 1850]];
    expect(historyPriceAt(pts, 5)).toBeNull();
    expect(historyPriceAt(pts, 15)).toBe(1.8);
    expect(historyPriceAt(pts, 25)).toBeNull();
    expect(historyPriceAt(pts, 30)).toBe(1.85);
    expect(formatDay(Date.UTC(2026, 8, 26) / 86_400_000)).toMatch(/^26 sept/);
  });
});
