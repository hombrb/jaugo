import { describe, expect, it } from 'vitest';
import { buildPlaces, decodePlace, encodePlace, normalizePlaceName, placeDetail, PlaceSearch } from './places';
import { stationAt } from './test-utils';

const at = (city: string, postcode: string, department = postcode.slice(0, 2)) => stationAt(0, 1, 1.8, { city, postcode, department });

describe('places', () => {
  it('normalizes names', () => {
    expect(normalizePlaceName('St-Étienne')).toBe('saint etienne');
    expect(normalizePlaceName("L'Haÿ-les-Roses")).toBe('l hay les roses');
  });

  it('groups a commune across spellings, arrondissements and cedex', () => {
    const places = buildPlaces([
      at('Saint-Étienne', '42000'),
      at('Saint-Étienne', '42100'),
      at('St Etienne', '42000'),
      at('Paris 15e', '75015'),
      at('Paris', '75001'),
      at('Paris Cedex 13', '75013'),
      at('Saint-Étienne', '26000'), // homonyme dans un autre département
    ]);
    expect(places.map((p) => [p.name, placeDetail(p), p.stations])).toEqual([
      ['Paris', '75', 3],
      ['Saint-Étienne', '26000', 1],
      ['Saint-Étienne', '42', 3],
    ]);
    expect(places[2]!.postcodes).toEqual(['42000', '42100']);
    expect(decodePlace(encodePlace(places[0]!))).toEqual(places[0]);
  });

  it('searches by name or postcode, bigger towns first', () => {
    const search = new PlaceSearch(
      buildPlaces([at('Lyon', '69001'), at('Lyon', '69003'), at('Lyons-la-Forêt', '27480'), at('Saint-Lyé', '10180'), at('Villeurbanne', '69100')]),
    );
    expect(search.search('lyon').map((p) => p.name)).toEqual(['Lyon', 'Lyons-la-Forêt']);
    expect(search.search('ly').map((p) => p.name)).toEqual(['Lyon', 'Lyons-la-Forêt', 'Saint-Lyé']);
    expect(search.search('691').map((p) => p.name)).toEqual(['Villeurbanne']);
    expect(search.search('69003').map((p) => p.name)).toEqual(['Lyon']);
    expect(search.search('l')).toEqual([]);
  });
});
