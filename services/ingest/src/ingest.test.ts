import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildSnapshot, ingest } from './ingest';
import { fromOpendatasoft, type OpendatasoftRecord } from './opendatasoft';
import { decodeLatin1, parseRoulezEcoXml } from './roulez-eco';
import { parisLocalToIso } from './time';

const odsFixture = JSON.parse(
  readFileSync(new URL('./fixtures/opendatasoft.json', import.meta.url), 'utf8'),
) as OpendatasoftRecord[];
const xmlBytes = new Uint8Array(readFileSync(new URL('./fixtures/roulez-eco.xml', import.meta.url)));
const now = new Date('2026-09-26T10:00:00Z');

describe('parisLocalToIso', () => {
  it('handles summer and winter time', () => {
    expect(parisLocalToIso('2026-09-18 09:07:28')).toBe('2026-09-18T07:07:28.000Z');
    expect(parisLocalToIso('2026-01-10 09:00:00')).toBe('2026-01-10T08:00:00.000Z');
    expect(parisLocalToIso('')).toBeNull();
    expect(parisLocalToIso('n/a')).toBeNull();
  });
});

describe('Opendatasoft source', () => {
  const { snapshot } = buildSnapshot(odsFixture.map(fromOpendatasoft), 'opendatasoft', now);
  const sens = snapshot.stations.find((s) => s.id === '89100001')!;

  it('normalizes a station', () => {
    expect(sens).toMatchObject({
      lat: 48.183,
      lon: 3.309,
      city: 'Sens',
      department: '89',
      highway: false,
      automate24: false,
    });
    expect(sens.prices.gazole).toEqual({ price: 2.469, updatedAt: '2026-09-18T07:07:28.000Z' });
    expect(sens.prices.sp95).toBeUndefined();
    expect(sens.shortages.gplc?.type).toBe('definitive');
    expect(sens.services).toContain('Wifi');
  });

  it('flags highway stations and opening slots', () => {
    expect(snapshot.stations.some((s) => s.highway)).toBe(true);
    expect(snapshot.stations.some((s) => s.hours?.some((d) => d.slots.length > 0))).toBe(true);
  });

  it('records temporary shortages', () => {
    expect(snapshot.stations.some((s) => Object.values(s.shortages).some((x) => x.type === 'temporaire'))).toBe(true);
  });

  it('sets sourceUpdatedAt to the latest price', () => {
    const latest = Math.max(
      ...snapshot.stations.flatMap((s) => Object.values(s.prices).map((p) => Date.parse(p.updatedAt))),
    );
    expect(snapshot.sourceUpdatedAt).toBe(new Date(latest).toISOString());
  });
});

describe('roulez-eco XML source', () => {
  it('parses the XML fallback with the same result shape', () => {
    const raw = parseRoulezEcoXml(decodeLatin1(xmlBytes));
    const { snapshot } = buildSnapshot(raw, 'roulez-eco', now);
    const sens = snapshot.stations.find((s) => s.id === '89100001')!;
    expect(sens.city).toBe('Sens');
    expect(sens.prices.gazole?.price).toBe(2.469);
    expect(sens.services).toContain('Location de véhicule');
    const auto = snapshot.stations.find((s) => s.id === '38230003')!;
    expect(auto.automate24).toBe(true);
    expect(auto.hours?.[0]).toEqual({ day: 1, closed: false, slots: [{ open: '01:00', close: '01:00' }] });
  });
});

describe('ingest', () => {
  const many = <T>(items: T[], n: number, mutate: (item: T, i: number) => T) =>
    Array.from({ length: n }, (_, i) => mutate(items[i % items.length]!, i));

  it('falls back to roulez-eco when Opendatasoft fails', async () => {
    const xml = decodeLatin1(xmlBytes);
    const body = xml.replace(/<pdv_liste>([\s\S]*)<\/pdv_liste>/, (_, inner: string) => {
      return `<pdv_liste>${Array.from({ length: 1000 }, (_, i) => inner.replace(/id="(\d+)"/g, `id="$1${i}"`)).join('')}</pdv_liste>`;
    });
    const zip = zipSync({ 'PrixCarburants_instantane.xml': strToU8(body, true) });
    const fakeFetch = (async (url: string) => {
      if (url.includes('opendatasoft') || url.includes('data.economie')) return new Response('down', { status: 503 });
      return new Response(zip);
    }) as unknown as typeof fetch;
    const { snapshot, report } = await ingest({ fetch: fakeFetch, now });
    expect(report.source).toBe('roulez-eco');
    expect(report.errors[0]).toMatch(/503/);
    expect(snapshot.stations.length).toBeGreaterThan(1000);
  });

  it('uses Opendatasoft when available', async () => {
    const records = many(odsFixture, 1200, (r, i) => ({ ...r, id: `${r.id}${i}` }));
    const fakeFetch = (async () => Response.json(records)) as unknown as typeof fetch;
    const { report } = await ingest({ fetch: fakeFetch, now });
    expect(report).toMatchObject({ source: 'opendatasoft', stations: 1200 });
  });

  it('throws when every source fails', async () => {
    const fakeFetch = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    await expect(ingest({ fetch: fakeFetch, now })).rejects.toThrow(/Ingestion impossible/);
  });
});
