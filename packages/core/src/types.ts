/**
 * Modèle de données partagé par l'ingestion, l'API, le web et (plus tard) l'app Expo.
 * Aucune dépendance à React, au DOM ou à une API navigateur.
 */

export const FUELS = ['gazole', 'e10', 'sp98', 'sp95', 'e85', 'gplc'] as const;
export type FuelId = (typeof FUELS)[number];

/** Carburants proposés dans le sélecteur (brief : Gazole, SP95-E10, SP98, E85, GPLc). */
export const SELECTABLE_FUELS: readonly FuelId[] = ['gazole', 'e10', 'sp98', 'e85', 'gplc'];

export const FUEL_LABELS: Record<FuelId, string> = {
  gazole: 'Gazole',
  e10: 'SP95-E10',
  sp98: 'SP98',
  sp95: 'SP95',
  e85: 'E85',
  gplc: 'GPLc',
};

export function isFuelId(value: unknown): value is FuelId {
  return typeof value === 'string' && (FUELS as readonly string[]).includes(value);
}

export const RADII_KM = [5, 10, 20, 50] as const;
export type RadiusKm = (typeof RADII_KM)[number];
export const DEFAULT_RADIUS_KM: RadiusKm = 10;

export interface FuelPrice {
  /** Prix en € par litre. */
  price: number;
  /** Date de mise à jour, ISO 8601 UTC. */
  updatedAt: string;
}

export interface Shortage {
  type: 'temporaire' | 'definitive';
  /** Début de la rupture, ISO 8601 UTC. */
  since: string;
}

export interface OpeningSlot {
  /** "HH:MM" heure locale. */
  open: string;
  close: string;
}

export interface DayHours {
  /** 1 = lundi … 7 = dimanche. */
  day: number;
  closed: boolean;
  slots: OpeningSlot[];
}

export interface Station {
  id: string;
  lat: number;
  lon: number;
  address: string;
  city: string;
  postcode: string;
  department: string;
  /** Station d'autoroute (pop = "A" dans le flux officiel). */
  highway: boolean;
  brand?: string;
  automate24: boolean;
  hours: DayHours[] | null;
  services: string[];
  prices: Partial<Record<FuelId, FuelPrice>>;
  shortages: Partial<Record<FuelId, Shortage>>;
}

export type DataSource = 'opendatasoft' | 'roulez-eco';

export interface Snapshot {
  version: 1;
  /** Date de génération du snapshot (ingestion). */
  generatedAt: string;
  source: DataSource;
  /** Mise à jour de prix la plus récente trouvée dans le flux. */
  sourceUpdatedAt: string;
  stations: Station[];
}

export const SOURCE_ATTRIBUTION = 'ministère de l’Économie – prix-carburants.gouv.fr';
