/**
 * Encodage compact des stations dans les tuiles : lignes en tableaux, dates ISO à la minute
 * ("2026-09-18T11:43Z", sans conversion au décodage), horaires en chaînes. Parse ~4× plus vite
 * que des objets JSON, ce qui garde l'API dans les limites CPU du plan gratuit des Workers.
 * Seule perte : les secondes des dates de mise à jour.
 */
import { FUELS, type DayHours, type FuelId, type Shortage, type Station } from './types';

/** [id, lat, lon, address, city, postcode, department, flags, brand, hours, prices, shortages] */
export type TileRow = [
  string,
  number,
  number,
  string,
  string,
  string,
  string,
  number,
  string | 0,
  (string | 0)[] | 0,
  (number | string)[],
  (number | string)[],
];

const HIGHWAY = 1;
const AUTOMATE = 2;
/** ISO UTC tronqué à la minute, toujours valide pour Date.parse. */
const toMinuteIso = (iso: string) => `${new Date(iso).toISOString().slice(0, 16)}Z`;

export function encodeStation(s: Station): TileRow {
  const prices: (number | string)[] = [];
  const shortages: (number | string)[] = [];
  FUELS.forEach((f, i) => {
    const p = s.prices[f];
    if (p) prices.push(i, p.price, toMinuteIso(p.updatedAt));
    const r = s.shortages[f];
    if (r) shortages.push(i, r.type === 'definitive' ? 1 : 0, toMinuteIso(r.since));
  });
  const hours = s.hours
    ? Array.from({ length: 7 }, (_, i) => {
        const d = s.hours!.find((h) => h.day === i + 1);
        if (!d) return '';
        if (d.closed) return 0;
        return d.slots.map((x) => `${x.open}-${x.close}`).join(',');
      })
    : 0;
  return [
    s.id,
    Math.round(s.lat * 1e5) / 1e5,
    Math.round(s.lon * 1e5) / 1e5,
    s.address,
    s.city,
    s.postcode,
    s.department,
    (s.highway ? HIGHWAY : 0) | (s.automate24 ? AUTOMATE : 0),
    s.brand ?? 0,
    hours,
    prices,
    shortages,
  ];
}

export function decodeStation(r: TileRow, services: string[] = []): Station {
  const prices: Station['prices'] = {};
  const p = r[10];
  for (let i = 0; i < p.length; i += 3) {
    prices[FUELS[p[i] as number] as FuelId] = { price: p[i + 1] as number, updatedAt: p[i + 2] as string };
  }
  const shortages: Station['shortages'] = {};
  const q = r[11];
  for (let i = 0; i < q.length; i += 3) {
    const s: Shortage = { type: q[i + 1] ? 'definitive' : 'temporaire', since: q[i + 2] as string };
    shortages[FUELS[q[i] as number] as FuelId] = s;
  }
  let hours: DayHours[] | null = null;
  if (r[9]) {
    hours = [];
    r[9].forEach((h, i) => {
      if (h === '') return;
      hours!.push({
        day: i + 1,
        closed: h === 0,
        slots: h === 0 ? [] : h.split(',').map((x) => {
          const [open, close] = x.split('-');
          return { open: open!, close: close! };
        }),
      });
    });
  }
  return {
    id: r[0],
    lat: r[1],
    lon: r[2],
    address: r[3],
    city: r[4],
    postcode: r[5],
    department: r[6],
    highway: (r[7] & HIGHWAY) !== 0,
    automate24: (r[7] & AUTOMATE) !== 0,
    ...(r[8] ? { brand: r[8] } : {}),
    hours,
    services,
    prices,
    shortages,
  };
}
