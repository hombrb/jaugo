import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'fflate';
import type { RawStation } from './normalize';

export const ROULEZ_ECO_URL = 'https://donnees.roulez-eco.fr/opendata/instantane';

type Node = Record<string, unknown>;
const asArray = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Décodage ISO-8859-1 sans dépendre de TextDecoder (support variable selon les runtimes). */
export function decodeLatin1(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return out;
}

export function parseRoulezEcoXml(xml: string): RawStation[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@',
    parseAttributeValue: false,
    parseTagValue: false,
    isArray: (name) => ['pdv', 'jour', 'horaire', 'service', 'prix', 'rupture'].includes(name),
  });
  const doc = parser.parse(xml) as { pdv_liste?: { pdv?: Node[] } };
  return asArray(doc.pdv_liste?.pdv).map((p): RawStation => {
    const horaires = p.horaires as Node | undefined;
    const services = p.services as Node | undefined;
    return {
      id: str(p['@id']),
      latitude: str(p['@latitude']),
      longitude: str(p['@longitude']),
      cp: str(p['@cp']),
      pop: str(p['@pop']),
      adresse: str(p.adresse),
      ville: str(p.ville),
      automate24: str(horaires?.['@automate-24-24']) === '1',
      jours: horaires
        ? asArray(horaires.jour as Node[]).map((j) => ({
            id: str(j['@id']),
            ferme: str(j['@ferme']),
            horaires: asArray(j.horaire as Node[]).map((h) => ({
              ouverture: str(h['@ouverture']),
              fermeture: str(h['@fermeture']),
            })),
          }))
        : null,
      services: asArray(services?.service as unknown[]).map(str),
      prix: asArray(p.prix as Node[]).map((x) => ({ nom: str(x['@nom']), maj: str(x['@maj']), valeur: str(x['@valeur']) })),
      ruptures: asArray(p.rupture as Node[]).map((x) => ({
        nom: str(x['@nom']),
        debut: str(x['@debut']),
        fin: str(x['@fin']),
        type: str(x['@type']),
      })),
    };
  });
}

export async function fetchRoulezEco(fetchImpl: typeof fetch, signal?: AbortSignal): Promise<RawStation[]> {
  const res = await fetchImpl(ROULEZ_ECO_URL, { signal });
  if (!res.ok) throw new Error(`roulez-eco HTTP ${res.status}`);
  const zip = new Uint8Array(await res.arrayBuffer());
  const files = unzipSync(zip, { filter: (f) => f.name.toLowerCase().endsWith('.xml') });
  const xmlBytes = Object.values(files)[0];
  if (!xmlBytes) throw new Error('roulez-eco: archive sans fichier XML');
  const stations = parseRoulezEcoXml(decodeLatin1(xmlBytes));
  if (stations.length < 1000) throw new Error(`roulez-eco: seulement ${stations.length} stations`);
  return stations;
}
