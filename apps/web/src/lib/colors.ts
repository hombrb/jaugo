import type { Freshness, PriceLevel } from '@jaugo/core';

/** Point de fraîcheur du prix : vert ≤ 6 h, jaune ≤ 24 h, orange ≤ 72 h, gris au-delà. */
export const FRESHNESS_VAR: Record<Freshness, string> = {
  fresh: 'var(--good)',
  recent: 'var(--recent)',
  aging: 'var(--warn)',
  stale: 'var(--muted)',
  unknown: 'var(--muted)',
};

export const FRESHNESS_LABEL: Record<Freshness, string> = {
  fresh: 'Prix récent',
  recent: 'Prix du jour',
  aging: 'Prix de plus de 24 h',
  stale: 'Prix ancien',
  unknown: 'Date inconnue',
};

/** Couleur de l'écart au prix moyen (texte discret). */
export const LEVEL_TEXT: Record<PriceLevel, string> = {
  low: 'text-good',
  mid: 'text-ink-3',
  high: 'text-bad',
  stale: 'text-ink-3',
  unknown: 'text-ink-3',
};
