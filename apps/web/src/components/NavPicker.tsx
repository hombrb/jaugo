'use client';
import { NAV_APP_LABELS, type NavApp } from '@jaugo/core';
import { AnimatePresence, motion } from 'motion/react';

const APPS: NavApp[] = ['waze', 'google', 'apple'];

/** Choix de l'app de navigation (mémorisé ensuite). */
export function NavPicker({ open, current, onPick, onClose }: { open: boolean; current: NavApp | null; onPick: (a: NavApp) => void; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="pointer-events-auto fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Ouvrir avec"
            className="w-full max-w-md rounded-t-3xl bg-surface p-4 pb-[calc(env(safe-area-inset-bottom)+16px)] sm:rounded-3xl"
            initial={{ y: 40 }}
            animate={{ y: 0 }}
            exit={{ y: 40 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-2 px-1 text-lg font-bold">Ouvrir avec</h2>
            {APPS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onPick(a)}
                className="mb-2 flex min-h-[60px] w-full items-center justify-between rounded-2xl bg-surface-2 px-4 text-lg font-semibold active:scale-[0.99]"
              >
                {NAV_APP_LABELS[a]}
                {current === a && <span className="text-sm font-medium text-accent">par défaut</span>}
              </button>
            ))}
            <button type="button" onClick={onClose} className="min-h-[52px] w-full text-ink-3">
              Annuler
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
