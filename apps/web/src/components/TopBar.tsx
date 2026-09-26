'use client';
import { FUEL_LABELS, type FuelId, type SearchMode } from '@jaugo/core';

export type FilterKey = 'fuel' | 'radius' | 'mode';

interface Props {
  title: string;
  subtitle: string;
  heading: number | null;
  /** Une ville est choisie à la place de la position. */
  manual: boolean;
  fuel: FuelId;
  radiusKm: number;
  mode: SearchMode;
  onFilter: (f: FilterKey) => void;
  onSearch: () => void;
}

function Chip({ label, onClick, active }: { label: string; onClick: () => void; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-[15px] font-medium text-ink active:bg-surface-2"
    >
      {active && <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />}
      {label}
      <svg width="12" height="12" viewBox="0 0 12 12" className="text-ink-2" aria-hidden="true">
        <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** En-tête : pilule de contexte (façon barre de recherche) + filtres en chips. */
export function TopBar({ title, subtitle, heading, manual, fuel, radiusKm, mode, onFilter, onSearch }: Props) {
  return (
    <header className="relative z-10 border-b border-line bg-bg pt-[calc(env(safe-area-inset-top)+10px)]">
      <div className="px-4">
        <button
          type="button"
          onClick={onSearch}
          className="flex h-[60px] w-full max-w-xl items-center rounded-full border border-line bg-surface-2 text-left active:opacity-80"
          aria-label={`${title}. ${subtitle}. Rechercher une ville`}
        >
          <span className="grid h-full w-14 shrink-0 place-items-center border-r border-line text-ink" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" style={{ transform: `rotate(${heading ?? 0}deg)`, transition: 'transform 300ms' }}>
              {manual ? (
                <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" fill="currentColor" fillRule="evenodd" />
              ) : heading !== null ? (
                <path d="M12 3 19 20l-7-4-7 4z" fill="currentColor" />
              ) : (
                <>
                  <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                </>
              )}
            </svg>
          </span>
          <span className="min-w-0 px-4">
            <span className="block truncate text-[16px] font-medium leading-tight">{title}</span>
            <span className="block truncate text-[14px] leading-tight text-ink-3">{subtitle}</span>
          </span>
        </button>
      </div>
      <nav className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4 pb-3" aria-label="Filtres">
        <Chip label={FUEL_LABELS[fuel]} onClick={() => onFilter('fuel')} />
        <Chip label={`${radiusKm} km`} onClick={() => onFilter('radius')} />
        {!manual && <Chip label={mode === 'ahead' ? 'Devant moi' : 'Autour de moi'} onClick={() => onFilter('mode')} active={mode === 'ahead'} />}
      </nav>
    </header>
  );
}
