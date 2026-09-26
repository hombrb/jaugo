import type { RawDay, RawStation } from './normalize';

export const OPENDATASOFT_EXPORT_URL =
  'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/exports/json' +
  '?select=id,latitude,longitude,cp,pop,adresse,ville,horaires,services_service,prix,rupture,code_departement,horaires_automate_24_24';

export interface OpendatasoftRecord {
  id: number | string;
  latitude: string | number | null;
  longitude: string | number | null;
  cp: string | null;
  pop: string | null;
  adresse: string | null;
  ville: string | null;
  horaires: string | null;
  services_service: string[] | null;
  prix: string | null;
  rupture: string | null;
  code_departement: string | null;
  horaires_automate_24_24: string | null;
}

type Attr = Record<string, unknown>;

function parseJson<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function asArray<T>(v: T | T[] | null | undefined): T[] {
  if (v === null || v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function fromOpendatasoft(r: OpendatasoftRecord): RawStation {
  const horaires = parseJson<Attr>(r.horaires);
  const jours: RawDay[] | null = horaires
    ? asArray(horaires.jour as Attr | Attr[]).map((j) => ({
        id: str(j['@id']),
        ferme: str(j['@ferme']),
        horaires: asArray(j.horaire as Attr | Attr[]).map((h) => ({
          ouverture: str(h['@ouverture']),
          fermeture: str(h['@fermeture']),
        })),
      }))
    : null;
  return {
    id: String(r.id),
    latitude: r.latitude ?? '',
    longitude: r.longitude ?? '',
    cp: r.cp ?? '',
    pop: r.pop ?? 'R',
    adresse: r.adresse ?? '',
    ville: r.ville ?? '',
    department: r.code_departement ?? undefined,
    automate24: r.horaires_automate_24_24 === 'Oui' || str(horaires?.['@automate-24-24']) === '1',
    jours,
    services: r.services_service ?? [],
    prix: asArray(parseJson<Attr | Attr[]>(r.prix)).map((p) => ({
      nom: str(p['@nom']),
      maj: str(p['@maj']),
      valeur: str(p['@valeur']),
    })),
    ruptures: asArray(parseJson<Attr | Attr[]>(r.rupture)).map((p) => ({
      nom: str(p['@nom']),
      debut: str(p['@debut']),
      fin: str(p['@fin']),
      type: str(p['@type']),
    })),
  };
}

export async function fetchOpendatasoft(fetchImpl: typeof fetch, signal?: AbortSignal): Promise<RawStation[]> {
  const res = await fetchImpl(OPENDATASOFT_EXPORT_URL, { signal, headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Opendatasoft HTTP ${res.status}`);
  const records = (await res.json()) as OpendatasoftRecord[];
  if (!Array.isArray(records) || records.length < 1000) {
    throw new Error(`Opendatasoft: réponse inattendue (${Array.isArray(records) ? records.length : typeof records})`);
  }
  return records.map(fromOpendatasoft);
}
