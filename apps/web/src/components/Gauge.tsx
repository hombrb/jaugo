'use client';
import { motion } from 'motion/react';

/** Jauge semi-circulaire qui se remplit au chargement. `value` ∈ [0, 1]. */
export function Gauge({ value, color, size = 76, loading = false }: { value: number; color: string; size?: number; loading?: boolean }) {
  const r = 30;
  const arc = Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <svg width={size} height={size * 0.6} viewBox="0 0 76 46" aria-hidden="true">
      <path d="M8 40 A30 30 0 0 1 68 40" fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth={8} strokeLinecap="round" />
      <motion.path
        d="M8 40 A30 30 0 0 1 68 40"
        fill="none"
        stroke={color}
        strokeWidth={8}
        strokeLinecap="round"
        strokeDasharray={arc}
        initial={{ strokeDashoffset: arc }}
        animate={
          loading
            ? { strokeDashoffset: [arc, arc * 0.2, arc], transition: { duration: 1.4, repeat: Infinity, ease: 'easeInOut' } }
            : { strokeDashoffset: arc * (1 - v), transition: { type: 'spring', stiffness: 60, damping: 14, delay: 0.1 } }
        }
      />
    </svg>
  );
}
