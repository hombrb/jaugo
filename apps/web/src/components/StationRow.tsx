'use client';
import { formatDistance, formatPrice, formatAge, type RankedStation } from '@jaugo/core';
import { LEVEL_CLASSES } from '@/lib/colors';
import { cx } from '@/lib/cx';
import { GainText } from './GainText';
import { stationLabels } from './StationName';

/** Rangée compacte (alternatives et liste). */
export function StationRow({ station, onClick, selected }: { station: RankedStation; onClick: () => void; selected?: boolean }) {
  const level = LEVEL_CLASSES[station.priceLevel];
  const { title, subtitle } = stationLabels(station);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-3 py-1.5 text-left active:bg-surface-2',
        selected && 'bg-surface-2',
        station.excluded && 'opacity-60',
      )}
    >
      <span className={cx('h-10 w-1.5 shrink-0 rounded-full', level.bg)} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">{title}</span>
        <span className="block truncate text-[13px] text-ink-3">
          {station.shortage
            ? 'Rupture sur ce carburant'
            : station.excluded
              ? `Prix trop ancien (${formatAge(station.priceAgeHours)})`
              : station.stale
                ? `Prix ${formatAge(station.priceAgeHours)}`
                : subtitle}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className={cx('num block text-2xl font-bold leading-tight', level.text)}>{formatPrice(station.price)}</span>
        <span className="num block text-[13px] text-ink-2">
          {formatDistance(station.distanceKm)}
          {!station.excluded && (
            <>
              {' · '}
              <GainText gain={station.gain} className="text-[13px]" short />
            </>
          )}
        </span>
      </span>
    </button>
  );
}
