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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Ouvrir avec"
            className="w-full max-w-md rounded-t-[28px] bg-surface p-4 pb-[calc(env(safe-area-inset-bottom)+16px)] sm:rounded-[28px]"
            initial={{ y: 40 }}
            animate={{ y: 0 }}
            exit={{ y: 40 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-2 px-1 pt-1 text-[17px] font-semibold">Ouvrir avec</h2>
            {APPS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onPick(a)}
                className="flex min-h-[60px] w-full items-center justify-between border-b border-line px-1 text-[16px] last-of-type:border-0 active:opacity-70"
              >
                {NAV_APP_LABELS[a]}
                {current === a && <span className="text-[13px] text-accent">Par défaut</span>}
              </button>
            ))}
            <button type="button" onClick={onClose} className="mt-2 min-h-[52px] w-full rounded-full border border-line text-[16px] text-ink-2">
              Annuler
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
