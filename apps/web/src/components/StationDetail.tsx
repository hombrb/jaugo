'use client';
import {
  ageHoursSince,
  dayName,
  EXCLUDED_AFTER_HOURS,
  formatAge,
  formatDistance,
  formatPrice,
  FUEL_LABELS,
  FUELS,
  isOpenAt,
  parisDayMinutes,
  type FuelId,
  type RankedStation,
  type Station,
} from '@jaugo/core';
import type { StationHistoryResponse } from '@jaugo/api';
import { cx } from '@/lib/cx';
import { GainText } from './GainText';
import { Freshness, PriceDelta } from './Indicators';
import { PriceHistory } from './PriceHistory';

interface Props {
  ranked: RankedStation | null;
  station: Station | null;
  referencePrice: number | null;
  fuel: FuelId;
  history: { data: StationHistoryResponse | null; loading: boolean };
  loading: boolean;
  error: string | null;
  now: number;
  onGo: () => void;
  onBack: () => void;
}

/** Fiche station : tous les prix, horaires, services, automate 24/24, ruptures. */
export function StationDetail({ ranked, station, referencePrice, fuel, history, loading, error, now, onGo, onBack }: Props) {
  const title = station?.brand ?? station?.address ?? ranked?.address ?? 'Station';
  const date = new Date(now);
  const today = parisDayMinutes(date).day;
  const open = station ? isOpenAt(station, date) : null;

  return (
    <div className="pb-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onBack}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink active:bg-surface-2"
          aria-label="Retour"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="min-w-0 pt-0.5">
          <h2 className="truncate text-[19px] font-semibold leading-tight">{title}</h2>
          <p className="truncate text-[14px] text-ink-3">
            {station ? `${station.postcode} ${station.city}` : ranked?.city}
            {ranked && <> · {formatDistance(ranked.distanceKm)}</>}
          </p>
        </div>
      </div>

      {ranked && (
        <div className="mt-4 flex items-end justify-between">
          <div>
            <div className="num text-[34px] font-semibold leading-none tracking-tight">
              {formatPrice(ranked.price)}
              <span className="ml-1 text-[16px] font-medium text-ink-3">€/L</span>
            </div>
            <div className="mt-1 flex items-center gap-3 text-[13px]">
              <PriceDelta price={ranked.price} reference={referencePrice} level={ranked.priceLevel} />
              <Freshness ageHours={ranked.priceAgeHours} className="text-ink-3" />
            </div>
          </div>
          <div className="text-right text-[13px] text-ink-3">
            <GainText gain={ranked.gain} className="block text-[15px] font-medium" />
            sur un plein
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onGo}
        className="mt-4 flex min-h-[56px] w-full items-center justify-center rounded-full bg-accent text-[17px] font-semibold text-accent-ink active:opacity-90"
      >
        Y aller
      </button>

      {loading && <p className="mt-6 text-center text-[14px] text-ink-3">Chargement…</p>}
      {error && <p className="mt-6 text-center text-[14px] text-bad">Fiche indisponible ({error})</p>}

      {station && (
        <>
          <Section title="Tous les prix">
            {FUELS.map((f) => {
              const p = station.prices[f];
              const shortage = station.shortages[f];
              if (!p && !shortage) return null;
              const age = p ? ageHoursSince(p.updatedAt, date) : null;
              return (
                <div key={f} className="flex min-h-[52px] items-center justify-between border-b border-line last:border-0">
                  <div>
                    <div className="text-[15px]">{FUEL_LABELS[f]}</div>
                    <div className="text-[13px] text-ink-3">
                      {shortage ? (
                        `Rupture ${shortage.type === 'definitive' ? 'définitive' : 'temporaire'}`
                      ) : (
                        <Freshness ageHours={age} />
                      )}
                      {age !== null && age > EXCLUDED_AFTER_HOURS && ' · hors classement'}
                    </div>
                  </div>
                  <div className={cx('num text-[17px] font-semibold', shortage && 'text-ink-3')}>{p && !shortage ? formatPrice(p.price) : '—'}</div>
                </div>
              );
            })}
          </Section>

          <Section title={`Évolution du prix · ${FUEL_LABELS[fuel]}`}>
            <PriceHistory history={history.data} fuel={fuel} loading={history.loading} />
          </Section>

          <Section title="Horaires">
            <p className="mb-1 flex items-center gap-2 text-[15px]">
              <span
                className={cx('size-2 rounded-full', open === true ? 'bg-good' : open === false ? 'bg-bad' : 'bg-stale')}
                aria-hidden="true"
              />
              {open === true ? 'Ouverte' : open === false ? 'Fermée' : 'Horaires non communiqués'}
              {station.automate24 && <span className="text-ink-3">· Automate 24/24</span>}
            </p>
            {station.hours &&
              station.hours.map((d) => (
                <div key={d.day} className={cx('flex justify-between py-1 text-[14px]', d.day === today ? 'font-medium text-ink' : 'text-ink-2')}>
                  <span>{dayName(d.day)}</span>
                  <span className="num">
                    {d.closed
                      ? 'Fermé'
                      : d.slots.length === 0
                        ? '—'
                        : d.slots.map((s) => (s.open === s.close ? '24 h/24' : `${s.open} – ${s.close}`)).join(', ')}
                  </span>
                </div>
              ))}
          </Section>

          {station.services.length > 0 && (
            <Section title="Services">
              <p className="text-[14px] leading-relaxed text-ink-2">{station.services.join(' · ')}</p>
            </Section>
          )}

          <p className="mt-6 text-[12px] text-ink-3">
            {station.highway ? 'Station d’autoroute · ' : ''}Identifiant officiel {station.id}
          </p>
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-1 text-[13px] font-medium text-ink-3">{title}</h3>
      {children}
    </section>
  );
}
