'use client';
import { cardinalFr, FUEL_LABELS, type FuelId, type HeadingSource } from '@jaugo/core';

interface Props {
  heading: number | null;
  headingSource: HeadingSource;
  modeAhead: boolean;
  fuel: FuelId;
  radiusKm: number;
  onClick: () => void;
}

/** Pastille de contexte : « Direction Nord · Gazole · 10 km ». */
export function ContextPill({ heading, headingSource, modeAhead, fuel, radiusKm, onClick }: Props) {
  const where = modeAhead && heading !== null ? `Direction ${cardinalFr(heading)}` : 'Autour de moi';
  return (
    <button
      type="button"
      onClick={onClick}
      className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-full bg-surface/95 px-4 text-[15px] font-semibold text-ink shadow-lg ring-1 ring-line backdrop-blur active:scale-[0.98]"
      aria-label={`${where}, ${FUEL_LABELS[fuel]}, ${radiusKm} kilomètres. Modifier les réglages`}
    >
      <span
        className="grid size-6 place-items-center rounded-full bg-accent text-white"
        style={{ transform: `rotate(${modeAhead && heading !== null ? heading : 0}deg)` }}
        aria-hidden="true"
      >
        {modeAhead && heading !== null ? (
          <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 0 L11 11 L6 8 L1 11 Z" fill="currentColor" /></svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        )}
      </span>
      <span>{where}</span>
      <span className="text-ink-3">·</span>
      <span>{FUEL_LABELS[fuel]}</span>
      <span className="text-ink-3">·</span>
      <span className="num">{radiusKm} km</span>
      {headingSource === 'last' && modeAhead && <span className="sr-only">(dernier cap connu)</span>}
      <svg className="ml-1 text-ink-3" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3 L5 7 L9 3" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
    </button>
  );
}
