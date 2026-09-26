'use client';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';

export interface FilterOption<T> {
  value: T;
  label: string;
  hint?: string;
}

interface Props<T> {
  open: boolean;
  title: string;
  options: FilterOption<T>[];
  value: T;
  footer?: ReactNode;
  onPick: (v: T) => void;
  onClose: () => void;
}

/** Feuille modale de choix unique (carburant, rayon, mode, tri). */
export function FilterSheet<T extends string | number>({ open, title, options, value, footer, onPick, onClose }: Props<T>) {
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
            aria-label={title}
            className="w-full max-w-md rounded-t-[28px] bg-surface pb-[calc(env(safe-area-inset-bottom)+12px)] sm:rounded-[28px]"
            initial={{ y: 48 }}
            animate={{ y: 0 }}
            exit={{ y: 48 }}
            transition={{ type: 'spring', stiffness: 420, damping: 40 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <h2 className="text-[17px] font-semibold">{title}</h2>
              <button type="button" onClick={onClose} className="grid size-11 place-items-center rounded-full text-ink-2" aria-label="Fermer">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 3l10 10M13 3 3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <ul className="px-2">
              {options.map((o) => {
                const selected = o.value === value;
                return (
                  <li key={String(o.value)}>
                    <button
                      type="button"
                      onClick={() => onPick(o.value)}
                      aria-pressed={selected}
                      className="flex min-h-[60px] w-full items-center justify-between rounded-2xl px-3 text-left active:bg-surface-2"
                    >
                      <span>
                        <span className="block text-[16px]">{o.label}</span>
                        {o.hint && <span className="block text-[13px] text-ink-3">{o.hint}</span>}
                      </span>
                      <span
                        className={`grid size-6 place-items-center rounded-full border-2 ${selected ? 'border-accent' : 'border-line'}`}
                        aria-hidden="true"
                      >
                        {selected && <span className="size-3 rounded-full bg-accent" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {footer && <div className="px-5 pt-2 text-[13px] text-ink-3">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
