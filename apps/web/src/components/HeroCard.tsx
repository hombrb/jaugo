'use client';
import { formatDistance, formatPrice, NAV_APP_LABELS, type NavApp, type RankedStation } from '@jaugo/core';
import { motion } from 'motion/react';
import { GainText } from './GainText';
import { Freshness, PriceDelta } from './Indicators';
import { stationLabels } from './StationName';

interface Props {
  station: RankedStation;
  referencePrice: number | null;
  navApp: NavApp | null;
  onGo: () => void;
  onChangeNav: () => void;
  onOpen: () => void;
}

/** Le meilleur choix, en tête de liste : la réponse avant les options. */
export function HeroCard({ station, referencePrice, navApp, onGo, onChangeNav, onOpen }: Props) {
  const { title, subtitle } = stationLabels(station);
  const tags = [
    station.highway && 'Autoroute',
    station.offHighway && 'Hors autoroute',
    station.openNow === false && 'Fermée',
    station.automate24 && '24/24',
  ].filter(Boolean);
  return (
    <motion.section
      key={station.id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      aria-label="Meilleur choix"
      className="rounded-3xl border border-line bg-surface px-4 pb-4 pt-3.5"
    >
      <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`Voir la fiche : ${title}`}>
        <div className="flex items-center gap-2 text-[13px] font-medium">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink"><span className="size-1.5 rounded-full bg-ink" aria-hidden="true" />Meilleur choix</span>
          {tags.map((t) => (
            <span key={String(t)} className="text-ink-3">
              · {t}
            </span>
          ))}
        </div>
        <div className="mt-1 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[17px] font-semibold leading-snug">{title}</div>
            <div className="truncate text-[14px] text-ink-2">
              {subtitle} · <span className="num">{formatDistance(station.distanceKm)}</span>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="num text-[28px] font-semibold leading-none tracking-tight">
              {formatPrice(station.price)}
              <span className="ml-0.5 text-[15px] font-medium text-ink-3">€</span>
            </div>
            <PriceDelta price={station.price} reference={referencePrice} level={station.priceLevel} className="text-[13px]" />
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
          <span className="truncate">
            <GainText gain={station.gain} className="font-medium" /> <span className="text-ink-3">sur un plein</span>
          </span>
          <Freshness ageHours={station.priceAgeHours} className="shrink-0 text-ink-3" />
        </div>
      </button>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onGo}
          className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-full bg-accent text-[17px] font-semibold text-accent-ink active:opacity-90"
        >
          Y aller
          {navApp && <span className="text-[14px] font-normal opacity-80">avec {NAV_APP_LABELS[navApp]}</span>}
        </button>
        <button
          type="button"
          onClick={onChangeNav}
          className="grid min-h-[56px] min-w-[56px] place-items-center rounded-full border border-line text-ink-2 active:bg-surface-2"
          aria-label="Choisir l’app de navigation"
        >
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="4" cy="10" r="1.7" fill="currentColor" />
            <circle cx="10" cy="10" r="1.7" fill="currentColor" />
            <circle cx="16" cy="10" r="1.7" fill="currentColor" />
          </svg>
        </button>
      </div>
    </motion.section>
  );
}
