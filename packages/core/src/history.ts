/**
 * Historique des prix : un relevé par jour et par station, stocké par tuile et par année.
 * Seuls les changements sont gardés (courbe en escalier) : un point [jour, prix] marque le prix
 * valable à partir de ce jour, prix 0 = plus de prix publié (rupture, carburant retiré).
 */
import { EXCLUDED_AFTER_HOURS } from './quality';
import { FUELS, type FuelId, type Station } from './types';

/** Jours depuis le 1er janvier 1970 (UTC). */
export type EpochDay = number;
/** [jour, prix en millièmes d'euro] ; 0 = pas de prix. */
export type HistoryPoint = [EpochDay, number];
export type StationHistory = Partial<Record<FuelId, HistoryPoint[]>>;
/** Contenu d'un fichier d'historique : id de station → carburant → points. */
export type HistoryFile = Record<string, StationHistory>;

export const HISTORY_PATHS = {
  /** Dernier jour relevé, écrit après les fichiers. */
  state: 'v1/history/state.json',
  file: (year: number, tile: string) => `v1/history/${year}/${tile}.json`,
};

export interface HistoryState {
  lastDay: EpochDay;
}

/** Heure de Paris à partir de laquelle on fait le relevé du jour (les stations ont mis à jour leurs prix du matin). */
export const HISTORY_RECORD_HOUR = 12;

const DAY_MS = 86_400_000;

let parisDateFormat: Intl.DateTimeFormat | null = null;

/** Jour calendaire et heure à Paris. */
export function parisDay(now: Date): { day: EpochDay; year: number; hour: number } {
  parisDateFormat ??= new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const parts = parisDateFormat.formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const year = get('year');
  return { day: Math.floor(Date.UTC(year, get('month') - 1, get('day')) / DAY_MS), year, hour: get('hour') };
}

export function epochDayToDate(day: EpochDay): Date {
  return new Date(day * DAY_MS);
}

/**
 * Ajoute le relevé du jour. Un prix non mis à jour depuis plus d'une semaine est considéré
 * comme absent, comme dans le classement. Renvoie true si le fichier a changé.
 */
export function appendDailyPrices(file: HistoryFile, day: EpochDay, stations: readonly Station[], now: Date): boolean {
  let changed = false;
  for (const s of stations) {
    const entry = file[s.id] ?? {};
    for (const fuel of FUELS) {
      const p = s.prices[fuel];
      const fresh = p && !s.shortages[fuel] && (now.getTime() - Date.parse(p.updatedAt)) / 3_600_000 <= EXCLUDED_AFTER_HOURS;
      const value = fresh ? Math.round(p.price * 1000) : 0;
      const points = entry[fuel];
      const last = points?.at(-1);
      if (last && last[0] >= day) continue;
      if (last ? last[1] === value : value === 0) continue;
      if (points) points.push([day, value]);
      else entry[fuel] = [[day, value]];
      changed = true;
    }
    if (!file[s.id] && Object.keys(entry).length) file[s.id] = entry;
  }
  return changed;
}

/**
 * Fusionne les années (dans l'ordre) et garde la fenêtre [from, …]. Le prix en vigueur au début
 * de la fenêtre est ramené à `from` pour que la courbe démarre au bord.
 */
export function historyWindow(years: readonly StationHistory[], from: EpochDay): StationHistory {
  const out: StationHistory = {};
  for (const fuel of FUELS) {
    const all = years.flatMap((y) => y[fuel] ?? []);
    let start = 0;
    while (start + 1 < all.length && all[start + 1]![0] <= from) start++;
    const points = all.slice(start).map((p): HistoryPoint => [Math.max(p[0], from), p[1]]);
    // Deux années successives peuvent répéter le même prix (chaque fichier repart d'un premier point).
    const deduped = points.filter((p, i) => i === 0 || p[1] !== points[i - 1]![1]);
    if (deduped.some((p) => p[1] > 0)) out[fuel] = deduped;
  }
  return out;
}

export interface HistoryChart {
  /** Tracé SVG en escalier (viewBox 0 0 width height), un sous-tracé par période avec prix. */
  path: string;
  min: number;
  max: number;
  /** Prix au dernier point, null si pas de prix. */
  last: number | null;
  /** Écart entre le dernier prix et le premier de la fenêtre, en €. */
  change: number | null;
  from: EpochDay;
  to: EpochDay;
}

/**
 * Modèle de courbe indépendant du rendu (SVG web, react-native-svg).
 * Null s'il n'y a pas au moins un prix dans la fenêtre.
 */
export function historyChart(
  points: readonly HistoryPoint[] | undefined,
  from: EpochDay,
  to: EpochDay,
  size: { width: number; height: number; padding?: number },
): HistoryChart | null {
  const all = (points ?? []).filter((p) => p[0] <= to);
  let start = 0;
  while (start + 1 < all.length && all[start + 1]![0] <= from) start++;
  const inWindow = all.slice(start).map((p): HistoryPoint => [Math.max(p[0], from), p[1]]);
  const priced = inWindow.filter((p) => p[1] > 0);
  if (!priced.length || to <= from) return null;
  const values = priced.map((p) => p[1]);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 10) {
    // Moins d'un centime d'écart : on centre la ligne plutôt que de l'écraser en haut.
    const mid = (min + max) / 2;
    min = mid - 5;
    max = mid + 5;
  }
  const pad = size.padding ?? 2;
  const x = (d: EpochDay) => round(((Math.max(from, Math.min(to, d)) - from) / (to - from)) * size.width);
  const y = (v: number) => round(pad + (1 - (v - min) / (max - min)) * (size.height - 2 * pad));

  const parts: string[] = [];
  for (let i = 0; i < inWindow.length; i++) {
    const [day, value] = inWindow[i]!;
    if (value === 0) continue;
    const end = i + 1 < inWindow.length ? inWindow[i + 1]![0] : to;
    const prev = inWindow[i - 1];
    const cmd = prev && prev[1] > 0 ? 'V' : 'M';
    parts.push(cmd === 'V' ? `V${y(value)}H${x(end)}` : `M${x(day)} ${y(value)}H${x(end)}`);
  }
  const lastPoint = inWindow.at(-1)!;
  const last = lastPoint[1] > 0 ? lastPoint[1] / 1000 : null;
  return {
    path: parts.join(''),
    min: Math.min(...values) / 1000,
    max: Math.max(...values) / 1000,
    last,
    change: last === null ? null : (lastPoint[1] - priced[0]![1]) / 1000,
    from,
    to,
  };
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Prix en vigueur un jour donné (€), null si aucun. */
export function historyPriceAt(points: readonly HistoryPoint[] | undefined, day: EpochDay): number | null {
  let value = 0;
  for (const p of points ?? []) {
    if (p[0] > day) break;
    value = p[1];
  }
  return value > 0 ? value / 1000 : null;
}

let dayFormat: Intl.DateTimeFormat | null = null;

/** « 26 sept. » */
export function formatDay(day: EpochDay): string {
  dayFormat ??= new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return dayFormat.format(epochDayToDate(day));
}
