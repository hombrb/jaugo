'use client';
import { formatAge, formatDistance, formatPrice, type RankedStation } from '@jaugo/core';
import { cx } from '@/lib/cx';
import { Freshness, PriceDelta } from './Indicators';
import { stationLabels } from './StationName';

/** Rangée de liste, sobre : nom et distance à gauche, prix et indicateurs à droite. */
export function StationRow({ station, referencePrice, onClick }: { station: RankedStation; referencePrice: number | null; onClick: () => void }) {
  const { title, subtitle } = stationLabels(station);
  const note = station.shortage
    ? 'Rupture sur ce carburant'
    : station.excluded
      ? `Prix trop ancien · ${formatAge(station.priceAgeHours)}`
      : `${subtitle} · ${formatDistance(station.distanceKm)}`;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left active:opacity-70', station.excluded && 'opacity-50')}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{title}</span>
        <span className="num block truncate text-[13px] text-ink-3">{note}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="flex items-center justify-end gap-2">
          <Freshness ageHours={station.priceAgeHours} withText={false} />
          <span className={cx('num text-[17px] font-semibold', station.shortage && 'text-ink-3 line-through')}>{formatPrice(station.price)}</span>
        </span>
        {!station.excluded && <PriceDelta price={station.price} reference={referencePrice} level={station.priceLevel} className="block text-[12px]" />}
      </span>
    </button>
  );
}
