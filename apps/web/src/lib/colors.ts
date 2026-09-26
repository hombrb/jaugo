import type { PriceLevel } from '@jaugo/core';

/** Couleurs signifiantes : vert moins cher, orange dans la moyenne, rouge plus cher, gris ancien. */
export const LEVEL_CLASSES: Record<PriceLevel, { text: string; bg: string; ring: string }> = {
  low: { text: 'text-good', bg: 'bg-good', ring: 'ring-good' },
  mid: { text: 'text-mid', bg: 'bg-mid', ring: 'ring-mid' },
  high: { text: 'text-bad', bg: 'bg-bad', ring: 'ring-bad' },
  stale: { text: 'text-stale', bg: 'bg-stale', ring: 'ring-stale' },
  unknown: { text: 'text-stale', bg: 'bg-stale', ring: 'ring-stale' },
};

export const LEVEL_HEX: Record<PriceLevel, string> = {
  low: '#16a34a',
  mid: '#f59e0b',
  high: '#ef4444',
  stale: '#9ca3af',
  unknown: '#9ca3af',
};

export const LEVEL_LABEL: Record<PriceLevel, string> = {
  low: 'Moins cher que la moyenne',
  mid: 'Dans la moyenne',
  high: 'Plus cher que la moyenne',
  stale: 'Prix ancien',
  unknown: 'Prix indisponible',
};
