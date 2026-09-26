import { HISTORY_PATHS, type HistoryFile, type Snapshot } from '@jaugo/core';
import { describe, expect, it } from 'vitest';
import { memoryStore } from './blob-store';
import { recordDailyHistory } from './history';

const snapshot = (price: number): Snapshot => ({
  version: 1,
  generatedAt: '2026-09-26T10:00:00.000Z',
  source: 'opendatasoft',
  sourceUpdatedAt: '2026-09-26T10:00:00.000Z',
  stations: [
    {
      id: '1',
      lat: 48.86,
      lon: 2.35,
      address: 'Rue',
      city: 'Paris',
      postcode: '75001',
      department: '75',
      highway: false,
      automate24: true,
      hours: null,
      services: [],
      prices: { gazole: { price, updatedAt: '2026-09-26T08:00:00.000Z' } },
      shortages: {},
    },
  ],
});

describe('recordDailyHistory', () => {
  it('records once per Paris day, after noon', async () => {
    const store = memoryStore();
    const morning = new Date('2026-09-26T08:00:00Z'); // 10:00 Paris
    const noon = new Date('2026-09-26T10:30:00Z'); // 12:30 Paris
    expect(await recordDailyHistory(snapshot(1.8), store, { now: morning })).toEqual({ recorded: false, written: 0 });
    expect(await recordDailyHistory(snapshot(1.8), store, { now: noon })).toEqual({ recorded: true, written: 1 });
    expect(store.puts.at(-1)).toBe(HISTORY_PATHS.state);
    expect(await recordDailyHistory(snapshot(1.9), store, { now: new Date('2026-09-26T15:00:00Z') })).toMatchObject({ recorded: false });

    // Lendemain, prix inchangé : seul l'état est réécrit.
    store.puts.length = 0;
    expect(await recordDailyHistory(snapshot(1.8), store, { now: new Date('2026-09-27T11:00:00Z') })).toEqual({ recorded: true, written: 0 });
    expect(store.puts).toEqual([HISTORY_PATHS.state]);

    const file = JSON.parse(store.data.get(HISTORY_PATHS.file(2026, '195_9'))!) as HistoryFile;
    expect(file['1']!.gazole).toEqual([[Date.UTC(2026, 8, 26) / 86_400_000, 1800]]);
  });
});
