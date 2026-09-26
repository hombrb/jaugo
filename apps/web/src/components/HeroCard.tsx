'use client';
import { formatAge, formatDistance, formatPrice, NAV_APP_LABELS, type NavApp, type RankedStation } from '@jaugo/core';
import { motion } from 'motion/react';
import { LEVEL_CLASSES, LEVEL_HEX, LEVEL_LABEL } from '@/lib/colors';
import { cx } from '@/lib/cx';
import { GainText } from './GainText';
import { Gauge } from './Gauge';
import { stationLabels } from './StationName';

interface Props {
  station: RankedStation;
  /** Position du prix dans la zone : 1 = le moins cher. */
  gaugeValue: number;
  navApp: NavApp | null;
  onGo: () => void;
  onChangeNav: () => void;
  onOpen: () => void;
}

/** Carte héro : la réponse avant les options. Prix en très gros, distance et gain au second niveau. */
export function HeroCard({ station, gaugeValue, navApp, onGo, onChangeNav, onOpen }: Props) {
  const level = LEVEL_CLASSES[station.priceLevel];
  const { title, subtitle } = stationLabels(station);
  return (
    <motion.section
      key={station.id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      aria-label="Station recommandée"
      className="rounded-3xl bg-surface p-4 ring-1 ring-line"
    >
      <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`Voir la fiche : ${title}, ${subtitle}`}>
        <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider">
          <span className="text-good">Recommandée</span>
          {station.highway && <span className="rounded bg-accent/15 px-1.5 py-0.5 text-accent">Autoroute</span>}
          {station.offHighway && <span className="rounded bg-mid/15 px-1.5 py-0.5 text-mid">Hors autoroute</span>}
          {station.openNow === false && <span className="rounded bg-bad/15 px-1.5 py-0.5 text-bad">Fermée</span>}
        </div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="truncate text-[17px] font-semibold text-ink">{title}</span>
          <span className="min-w-0 max-w-[45%] shrink truncate text-sm text-ink-3">{subtitle}</span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className={cx('num text-[58px] font-bold leading-[1]', level.text)}>
              {formatPrice(station.price)}
              <span className="ml-1 text-xl font-semibold text-ink-3">€/L</span>
            </div>
            <div className={cx('mt-0.5 text-[13px] font-medium', level.text)}>{LEVEL_LABEL[station.priceLevel]}</div>
          </div>
          <div className="flex shrink-0 flex-col items-center text-ink">
            <Gauge value={gaugeValue} color={LEVEL_HEX[station.priceLevel]} size={68} />
            <span className="num -mt-1 text-xl font-bold">{formatDistance(station.distanceKm)}</span>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 text-[15px]">
          <GainText gain={station.gain} className="text-lg font-bold" />
          <span className={cx(station.stale ? 'text-stale' : 'text-ink-3')}>
            {station.gain !== null && 'sur 50 L, détour compris · '}
            {formatAge(station.priceAgeHours)}
          </span>
        </div>
      </button>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onGo}
          className="flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-2xl bg-accent text-xl font-bold text-white shadow-md active:scale-[0.99]"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 L21 3 L13 21 L11 13 Z" fill="currentColor" /></svg>
          Y aller
          {navApp && <span className="text-sm font-medium opacity-80">· {NAV_APP_LABELS[navApp]}</span>}
        </button>
        <button
          type="button"
          onClick={onChangeNav}
          className="grid min-h-[60px] min-w-[60px] place-items-center rounded-2xl bg-surface-2 text-ink-2 ring-1 ring-line"
          aria-label="Choisir l’app de navigation"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="2" fill="currentColor" /><circle cx="10" cy="10" r="2" fill="currentColor" /><circle cx="16" cy="10" r="2" fill="currentColor" /></svg>
        </button>
      </div>
    </motion.section>
  );
}
