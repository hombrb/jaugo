'use client';
import { placeDetail, type Place } from '@jaugo/core';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { usePlaceSearch } from '@/hooks/usePlaceSearch';

interface Props {
  open: boolean;
  /** Ville choisie actuellement, null = position de l'appareil. */
  current: Place | null;
  onPick: (place: Place | null) => void;
  onClose: () => void;
}

/** Recherche d'une ville, ou retour à « Ma position ». */
export function PlaceSheet({ open, current, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const { places, loading, error } = usePlaceSearch(open ? query : '');
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);
  const typed = query.trim().length >= 2;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Rechercher une ville"
            className="w-full max-w-md rounded-b-[28px] bg-surface pb-3 pt-[calc(env(safe-area-inset-top)+12px)] sm:rounded-[28px] sm:pt-3"
            initial={{ y: -24 }}
            animate={{ y: 0 }}
            exit={{ y: -24 }}
            transition={{ type: 'spring', stiffness: 420, damping: 40 }}
            onClick={(e) => e.stopPropagation()}
          >
            <form
              className="flex items-center gap-2 px-4"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                if (places[0]) onPick(places[0]);
              }}
            >
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ville ou code postal"
                aria-label="Ville ou code postal"
                enterKeyHint="search"
                autoComplete="off"
                className="h-[52px] min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-5 text-[16px] text-ink outline-none placeholder:text-ink-3 focus:border-ink-3"
              />
              <button type="button" onClick={onClose} className="h-11 shrink-0 px-2 text-[15px] text-ink-2">
                Annuler
              </button>
            </form>

            <ul className="mt-2 max-h-[60vh] overflow-y-auto px-2" aria-live="polite">
              {!typed && (
                <li>
                  <button
                    type="button"
                    onClick={() => onPick(null)}
                    aria-pressed={current === null}
                    className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-3 text-left active:bg-surface-2"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" className="shrink-0 text-ink" aria-hidden="true">
                      <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                    </svg>
                    <span>
                      <span className="block text-[16px]">Ma position</span>
                      <span className="block text-[13px] text-ink-3">Arrondie à ~100 m, jamais conservée</span>
                    </span>
                  </button>
                </li>
              )}
              {typed &&
                places.map((p) => (
                  <li key={`${p.name}|${p.department}`}>
                    <button
                      type="button"
                      onClick={() => onPick(p)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl px-3 text-left active:bg-surface-2"
                    >
                      <span className="min-w-0 truncate text-[16px]">{p.name}</span>
                      <span className="num shrink-0 text-[14px] text-ink-3">{placeDetail(p)}</span>
                    </button>
                  </li>
                ))}
              {typed && !loading && !error && places.length === 0 && (
                <li className="px-3 py-4 text-[14px] text-ink-3">Aucune ville avec une station ne correspond.</li>
              )}
              {error && <li className="px-3 py-4 text-[14px] text-bad">Recherche indisponible ({error})</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
