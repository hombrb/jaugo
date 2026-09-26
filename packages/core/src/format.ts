/** Formatage FR, sans Intl dépendant du navigateur pour rester stable entre web et Expo. */

export function formatPrice(price: number | null | undefined, decimals = 3): string {
  if (price === null || price === undefined) return '—';
  return price.toFixed(decimals).replace('.', ',');
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(km)} km`;
}

/** « −3,20 € » / « +1,10 € » ; null → « — ». */
export function formatGain(gain: number | null | undefined): string {
  if (gain === null || gain === undefined) return '—';
  const abs = Math.abs(gain).toFixed(2).replace('.', ',');
  if (Math.abs(gain) < 0.005) return '0,00 €';
  return `${gain > 0 ? '+' : '−'}${abs} €`;
}

/** « à l’instant », « il y a 12 min », « il y a 2 h », « il y a 3 j ». */
export function formatAge(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return 'date inconnue';
  const minutes = Math.round(hours * 60);
  if (minutes < 2) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  if (hours < 48) return `il y a ${Math.round(hours)} h`;
  return `il y a ${Math.round(hours / 24)} j`;
}

export function ageHoursSince(iso: string, now: Date = new Date()): number {
  return Math.max(0, (now.getTime() - Date.parse(iso)) / 3_600_000);
}

export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s\-'’])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
export function dayName(day: number): string {
  return DAY_NAMES[day - 1] ?? '';
}

/** Écart au prix de référence en centimes : « −4 c », « +2 c », « = » sous 0,5 c. */
export function formatCentsDelta(price: number | null, reference: number | null): string | null {
  if (price === null || reference === null) return null;
  const c = Math.round((price - reference) * 100);
  if (c === 0) return '=';
  return `${c > 0 ? '+' : '−'}${Math.abs(c)} c`;
}
