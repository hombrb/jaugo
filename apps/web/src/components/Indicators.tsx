import { formatAge, formatCentsDelta, freshnessOf, type PriceLevel } from '@jaugo/core';
import { FRESHNESS_LABEL, FRESHNESS_VAR, LEVEL_TEXT } from '@/lib/colors';
import { cx } from '@/lib/cx';

/** Petit point coloré + âge du prix. */
export function Freshness({ ageHours, className, withText = true }: { ageHours: number | null; className?: string; withText?: boolean }) {
  const f = freshnessOf(ageHours);
  return (
    <span className={cx('inline-flex items-center gap-1.5', className)} title={FRESHNESS_LABEL[f]}>
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: FRESHNESS_VAR[f] }} aria-hidden="true" />
      {withText && <span>{formatAge(ageHours)}</span>}
      <span className="sr-only">{FRESHNESS_LABEL[f]}</span>
    </span>
  );
}

/** Écart au prix moyen de la zone, en centimes. */
export function PriceDelta({ price, reference, level, className }: { price: number | null; reference: number | null; level: PriceLevel; className?: string }) {
  const d = formatCentsDelta(price, reference);
  if (!d) return null;
  return (
    <span className={cx('num', LEVEL_TEXT[level], className)} title="Écart au prix moyen de la zone">
      {d === '=' ? 'moyenne' : `${d} vs moy.`}
    </span>
  );
}
