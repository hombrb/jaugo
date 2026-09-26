import type { RankedStation } from '@jaugo/core';

/** Titre / sous-titre d'une station (l'enseigne n'est pas toujours connue dans le flux officiel). */
export function stationLabels(s: Pick<RankedStation, 'brand' | 'city' | 'address'>): { title: string; subtitle: string } {
  if (s.brand) return { title: s.brand, subtitle: `${s.address}, ${s.city}` };
  return { title: s.address || s.city, subtitle: s.city };
}

export function stationTitle(s: Pick<RankedStation, 'brand' | 'city' | 'address'>): string {
  return stationLabels(s).title;
}
