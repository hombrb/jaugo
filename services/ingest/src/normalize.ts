import { titleCase, type DayHours, type FuelId, type FuelPrice, type Shortage, type Station } from '@jaugo/core';
import { parisLocalToIso } from './time';

/** Forme intermédiaire commune aux deux sources (API Opendatasoft et XML roulez-eco). */
export interface RawStation {
  id: string;
  latitude: string | number;
  longitude: string | number;
  cp: string;
  pop: string;
  adresse: string;
  ville: string;
  department?: string;
  automate24: boolean;
  jours: RawDay[] | null;
  services: string[];
  prix: { nom: string; maj: string; valeur: string | number }[];
  ruptures: { nom: string; debut: string; fin?: string; type?: string }[];
}

export interface RawDay {
  id: string | number;
  ferme: string;
  horaires: { ouverture: string; fermeture: string }[];
}

const FUEL_BY_NAME: Record<string, FuelId> = {
  gazole: 'gazole',
  sp95: 'sp95',
  e10: 'e10',
  sp98: 'sp98',
  e85: 'e85',
  gplc: 'gplc',
};

export function fuelFromName(name: string): FuelId | null {
  return FUEL_BY_NAME[name.trim().toLowerCase()] ?? null;
}

/** Coordonnées officielles : degrés × 100 000 (PTV_GEODESIE). */
function coord(v: string | number): number {
  const n = typeof v === 'number' ? v : Number.parseFloat(v);
  if (!Number.isFinite(n)) return Number.NaN;
  return Math.abs(n) > 1000 ? n / 100_000 : n;
}

/** Métropole + Corse, avec marge. Les points hors zone (0,0, inversions…) sont écartés. */
function inFrance(lat: number, lon: number): boolean {
  return lat > 41 && lat < 51.5 && lon > -5.8 && lon < 10;
}

function departmentFromPostcode(cp: string): string {
  if (/^20\d{3}$/.test(cp)) return Number(cp) < 20200 ? '2A' : '2B';
  return cp.slice(0, 2);
}

function hhmm(v: string): string {
  const m = /^(\d{1,2})[.:h](\d{2})/.exec(v.trim());
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : v;
}

export function normalizeStation(raw: RawStation): Station | null {
  const lat = coord(raw.latitude);
  const lon = coord(raw.longitude);
  if (!inFrance(lat, lon)) return null;

  const prices: Partial<Record<FuelId, FuelPrice>> = {};
  for (const p of raw.prix) {
    const fuel = fuelFromName(p.nom);
    const price = typeof p.valeur === 'number' ? p.valeur : Number.parseFloat(p.valeur);
    const updatedAt = parisLocalToIso(p.maj);
    // Certains flux historiques exprimaient les prix en millièmes d'euro.
    const eur = price > 100 ? price / 1000 : price;
    if (fuel && Number.isFinite(eur) && eur > 0 && updatedAt) prices[fuel] = { price: eur, updatedAt };
  }

  const shortages: Partial<Record<FuelId, Shortage>> = {};
  for (const r of raw.ruptures) {
    const fuel = fuelFromName(r.nom);
    const since = parisLocalToIso(r.debut);
    if (!fuel || !since || (r.fin && r.fin.trim())) continue;
    shortages[fuel] = { type: r.type === 'definitive' ? 'definitive' : 'temporaire', since };
    // Une rupture définitive rend le prix résiduel sans objet.
    if (r.type === 'definitive') delete prices[fuel];
  }

  let hours: DayHours[] | null = null;
  if (raw.jours && raw.jours.length > 0) {
    hours = raw.jours
      .map((j) => {
        const slots = j.horaires.map((h) => ({ open: hhmm(h.ouverture), close: hhmm(h.fermeture) }));
        // ferme="1" accompagné de créneaux est ambigu dans le flux : on se fie aux créneaux.
        return { day: Number(j.id), closed: j.ferme === '1' && slots.length === 0, slots };
      })
      .filter((d) => d.day >= 1 && d.day <= 7)
      .sort((a, b) => a.day - b.day);
    if (hours.every((d) => !d.closed && d.slots.length === 0)) hours = null;
  }

  const services = raw.services.map((s) => s.trim()).filter(Boolean);
  return {
    id: String(raw.id),
    lat,
    lon,
    address: titleCase(raw.adresse?.trim() ?? ''),
    city: titleCase(raw.ville?.trim() ?? ''),
    postcode: raw.cp ?? '',
    department: raw.department || departmentFromPostcode(raw.cp ?? ''),
    highway: raw.pop === 'A',
    automate24: raw.automate24 || services.some((s) => /automate cb 24\/24/i.test(s)),
    hours,
    services: services.filter((s) => !/automate cb 24\/24/i.test(s)),
    prices,
    shortages,
  };
}
