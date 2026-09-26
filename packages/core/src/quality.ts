import { FUELS, type FuelId, type Station } from './types';

export const STALE_AFTER_HOURS = 72;
export const EXCLUDED_AFTER_HOURS = 7 * 24;
export const OUTLIER_TOLERANCE = 0.3;

export type Freshness = 'fresh' | 'recent' | 'aging' | 'stale' | 'unknown';

/** Fraîcheur d'un prix : ≤ 6 h, ≤ 24 h, ≤ 72 h, au-delà (grisé). */
export function freshnessOf(ageHours: number | null | undefined): Freshness {
  if (ageHours === null || ageHours === undefined) return 'unknown';
  if (ageHours <= 6) return 'fresh';
  if (ageHours <= 24) return 'recent';
  if (ageHours <= STALE_AFTER_HOURS) return 'aging';
  return 'stale';
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function priceAgeHours(updatedAt: string, now: Date): number {
  return Math.max(0, (now.getTime() - Date.parse(updatedAt)) / 3_600_000);
}

/**
 * Retire les prix aberrants : en dehors de ±30 % de la médiane départementale (par carburant).
 * Renvoie de nouvelles stations et le nombre de prix écartés.
 */
export function dropOutlierPrices(stations: readonly Station[]): { stations: Station[]; dropped: number } {
  const medians = new Map<string, number>();
  const buckets = new Map<string, number[]>();
  for (const s of stations) {
    for (const fuel of FUELS) {
      const p = s.prices[fuel];
      if (!p) continue;
      const key = `${s.department}|${fuel}`;
      const b = buckets.get(key);
      if (b) b.push(p.price);
      else buckets.set(key, [p.price]);
    }
  }
  for (const [key, values] of buckets) medians.set(key, median(values)!);

  let dropped = 0;
  const out = stations.map((s) => {
    const prices: Station['prices'] = {};
    for (const fuel of Object.keys(s.prices) as FuelId[]) {
      const p = s.prices[fuel]!;
      const m = medians.get(`${s.department}|${fuel}`);
      if (m !== undefined && Math.abs(p.price - m) > m * OUTLIER_TOLERANCE) {
        dropped++;
        continue;
      }
      prices[fuel] = p;
    }
    return { ...s, prices };
  });
  return { stations: out, dropped };
}

/**
 * Ouvert maintenant ? null si horaires inconnus. `now` est interprété en heure de Paris ;
 * on peut passer l'heure locale déjà calculée pour éviter de la recalculer par station.
 */
export function isOpenAt(station: Station, now: Date | { day: number; minutes: number }): boolean | null {
  if (station.automate24) return true;
  if (!station.hours || station.hours.length === 0) return null;
  const { day, minutes } = now instanceof Date ? parisDayMinutes(now) : now;
  const today = station.hours.find((h) => h.day === day);
  if (!today) return null;
  if (today.closed) return false;
  if (today.slots.length === 0) return null;
  return today.slots.some((slot) => {
    const o = toMinutes(slot.open);
    const c = toMinutes(slot.close);
    if (o === null || c === null) return false;
    if (o === c) return true; // 00:00-00:00 ou 01.00-01.00 : ouvert 24 h
    return c > o ? minutes >= o && minutes < c : minutes >= o || minutes < c;
  });
}

function toMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2})[:.h](\d{2})$/.exec(hhmm);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Jour (1 = lundi) et minutes depuis minuit à Paris. */
let parisFormat: Intl.DateTimeFormat | null = null;

export function parisDayMinutes(now: Date): { day: number; minutes: number } {
  parisFormat ??= new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = parisFormat.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return { day: days.indexOf(get('weekday')) + 1, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}
