'use client';
import { FUEL_LABELS, RADII_KM, SELECTABLE_FUELS, type FuelId, type RadiusKm, type SearchMode } from '@jaugo/core';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { cx } from '@/lib/cx';

interface Props {
  open: boolean;
  fuel: FuelId;
  radiusKm: RadiusKm;
  mode: SearchMode;
  headingAvailable: boolean;
  onChange: (patch: { fuel?: FuelId; radiusKm?: RadiusKm; mode?: SearchMode }) => void;
  onClose: () => void;
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'min-h-[60px] rounded-2xl px-4 text-[17px] font-semibold ring-1 active:scale-[0.98]',
        active ? 'bg-accent text-white ring-accent' : 'bg-surface-2 text-ink ring-line',
      )}
    >
      {children}
    </button>
  );
}

export function SettingsPanel({ open, fuel, radiusKm, mode, headingAvailable, onChange, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="pointer-events-auto fixed inset-0 z-40 flex items-start justify-center bg-black/40 p-3 pt-[calc(env(safe-area-inset-top)+12px)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Réglages de recherche"
            className="w-full max-w-md rounded-3xl bg-surface p-4 shadow-2xl"
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-3">Carburant</h2>
            <div className="grid grid-cols-3 gap-2">
              {SELECTABLE_FUELS.map((f) => (
                <Chip key={f} active={f === fuel} onClick={() => onChange({ fuel: f })}>
                  {FUEL_LABELS[f]}
                </Chip>
              ))}
            </div>

            <h2 className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wide text-ink-3">Rayon</h2>
            <div className="grid grid-cols-4 gap-2">
              {RADII_KM.map((r) => (
                <Chip key={r} active={r === radiusKm} onClick={() => onChange({ radiusKm: r })}>
                  <span className="num">{r} km</span>
                </Chip>
              ))}
            </div>

            <h2 className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wide text-ink-3">Recherche</h2>
            <div className="grid grid-cols-2 gap-2">
              <Chip active={mode === 'ahead'} onClick={() => onChange({ mode: 'ahead' })}>
                Devant moi
              </Chip>
              <Chip active={mode === 'around'} onClick={() => onChange({ mode: 'around' })}>
                Autour de moi
              </Chip>
            </div>
            <p className="mt-2 text-sm text-ink-3">
              {mode === 'ahead'
                ? headingAvailable
                  ? 'Stations dans un cône de ±45° autour de votre direction, sans demi-tour.'
                  : 'Direction inconnue pour l’instant : recherche en cercle. Le cône s’active dès 15 km/h.'
                : 'Toutes les stations dans le rayon choisi.'}
            </p>

            <button type="button" onClick={onClose} className="mt-5 min-h-[60px] w-full rounded-2xl bg-ink text-lg font-bold text-surface">
              Terminé
            </button>
            <Link href="/confidentialite/" className="mt-3 block text-center text-sm text-ink-3 underline">
              Confidentialité
            </Link>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
