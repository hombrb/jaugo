import type { LatLon } from './geo';

/**
 * Index spatial en grille (cellules de `cellDeg` degrés). Suffisant pour ~10 000 stations :
 * une requête de 50 km ne parcourt que quelques dizaines de cellules.
 */
export class GridIndex<T extends LatLon> {
  private cells = new Map<string, T[]>();

  constructor(
    items: readonly T[],
    private readonly cellDeg = 0.1,
  ) {
    for (const item of items) {
      const key = this.key(item.lat, item.lon);
      const cell = this.cells.get(key);
      if (cell) cell.push(item);
      else this.cells.set(key, [item]);
    }
  }

  /** Candidats dans la boîte englobante du cercle (à filtrer ensuite par distance exacte). */
  candidates(center: LatLon, radiusKm: number): T[] {
    const dLat = radiusKm / 110.574;
    const dLon = radiusKm / (111.32 * Math.max(0.01, Math.cos((center.lat * Math.PI) / 180)));
    const y0 = Math.floor((center.lat - dLat) / this.cellDeg);
    const y1 = Math.floor((center.lat + dLat) / this.cellDeg);
    const x0 = Math.floor((center.lon - dLon) / this.cellDeg);
    const x1 = Math.floor((center.lon + dLon) / this.cellDeg);
    const out: T[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cell = this.cells.get(`${y}:${x}`);
        if (cell) for (const item of cell) out.push(item);
      }
    }
    return out;
  }

  private key(lat: number, lon: number): string {
    return `${Math.floor(lat / this.cellDeg)}:${Math.floor(lon / this.cellDeg)}`;
  }
}
