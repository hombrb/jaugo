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
  STALE_AFTER_HOURS,
  type RankedStation,
  type Station,
} from '@jaugo/core';
import { cx } from '@/lib/cx';
import { LEVEL_CLASSES } from '@/lib/colors';
import { GainText } from './GainText';

interface Props {
  ranked: RankedStation | null;
  station: Station | null;
  loading: boolean;
  error: string | null;
  now: number;
  onGo: () => void;
  onBack: () => void;
}

/** Fiche station : tous les prix, horaires, services, automate 24/24, ruptures. */
export function StationDetail({ ranked, station, loading, error, now, onGo, onBack }: Props) {
  const title = station?.brand ?? station?.address ?? ranked?.address ?? 'Station';
  const today = parisDayMinutes(new Date(now)).day;
  const open = station ? isOpenAt(station, new Date(now)) : null;

  return (
    <div className="pb-4">
      <div className="flex items-center gap-2 px-1">
        <button type="button" onClick={onBack} className="grid min-h-[48px] min-w-[48px] place-items-center rounded-full bg-surface text-ink ring-1 ring-line" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3 L5 9 L11 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold">{title}</h2>
          <p className="truncate text-sm text-ink-3">
            {station ? `${station.postcode} ${station.city}` : ranked?.city}
          </p>
        </div>
      </div>

      {ranked && (
        <div className="mt-3 grid grid-cols-3 gap-2 rounded-3xl bg-surface p-3 ring-1 ring-line">
          <Stat label="Prix" value={formatPrice(ranked.price)} className={LEVEL_CLASSES[ranked.priceLevel].text} />
          <Stat label="Distance" value={formatDistance(ranked.distanceKm)} />
          <div className="text-center">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-3">Gain</div>
            <GainText gain={ranked.gain} short className="text-xl font-bold" />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onGo}
        className="mt-3 flex min-h-[64px] w-full items-center justify-center gap-2 rounded-2xl bg-accent text-xl font-bold text-white shadow-md active:scale-[0.99]"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 L21 3 L13 21 L11 13 Z" fill="currentColor" /></svg>
        Y aller
      </button>

      {loading && <p className="mt-6 text-center text-ink-3">Chargement de la fiche…</p>}
      {error && <p className="mt-6 text-center text-bad">Fiche indisponible ({error})</p>}

      {station && (
        <>
          <Section title="Prix">
            <ul className="divide-y divide-line">
              {FUELS.map((f) => {
                const p = station.prices[f];
                const shortage = station.shortages[f];
                if (!p && !shortage) return null;
                const age = p ? ageHoursSince(p.updatedAt, new Date(now)) : null;
                const stale = age !== null && age > STALE_AFTER_HOURS;
                return (
                  <li key={f} className="flex min-h-[56px] items-center justify-between py-2">
                    <div>
                      <div className="font-semibold">{FUEL_LABELS[f]}</div>
                      <div className={cx('text-sm', stale ? 'text-stale' : 'text-ink-3')}>
                        {shortage
                          ? `Rupture ${shortage.type === 'definitive' ? 'définitive' : 'temporaire'} depuis ${formatAge(ageHoursSince(shortage.since, new Date(now)))}`
                          : `${formatAge(age)}${age !== null && age > EXCLUDED_AFTER_HOURS ? ' · exclu du classement' : ''}`}
                      </div>
                    </div>
                    <div className={cx('num text-2xl font-bold', shortage ? 'text-stale line-through' : stale ? 'text-stale' : 'text-ink')}>
                      {p ? formatPrice(p.price) : '—'}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Horaires">
            <p className={cx('mb-2 font-semibold', open === true ? 'text-good' : open === false ? 'text-bad' : 'text-ink-3')}>
              {open === true ? 'Ouverte maintenant' : open === false ? 'Fermée maintenant' : 'Horaires non communiqués'}
              {station.automate24 && <span className="ml-2 rounded bg-good/15 px-1.5 py-0.5 text-xs text-good">Automate 24/24</span>}
            </p>
            {station.hours && (
              <ul className="text-[15px]">
                {station.hours.map((d) => (
                  <li key={d.day} className={cx('flex justify-between py-1', d.day === today && 'font-semibold')}>
                    <span>{dayName(d.day)}</span>
                    <span className="num text-ink-2">
                      {d.closed
                        ? 'Fermé'
                        : d.slots.length === 0
                          ? '—'
                          : d.slots.map((s) => (s.open === s.close ? '24 h/24' : `${s.open}–${s.close}`)).join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {station.services.length > 0 && (
            <Section title="Services">
              <ul className="flex flex-wrap gap-2">
                {station.services.map((s) => (
                  <li key={s} className="rounded-full bg-surface-2 px-3 py-1 text-sm text-ink-2 ring-1 ring-line">
                    {s}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <p className="mt-4 px-1 text-xs text-ink-3">
            {station.highway ? 'Station d’autoroute · ' : ''}Identifiant officiel {station.id}
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="text-center">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-3">{label}</div>
      <div className={cx('num text-xl font-bold', className)}>{value}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4 rounded-3xl bg-surface p-4 ring-1 ring-line">
      <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-3">{title}</h3>
      {children}
    </section>
  );
}
