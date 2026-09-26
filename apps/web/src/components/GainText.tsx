import { formatGain } from '@jaugo/core';
import { cx } from '@/lib/cx';

/** Économie nette (détour compris) sur un plein, formulée pour être lue d'un coup d'œil. */
export function gainInfo(gain: number | null, short = false): { text: string; tone: 'good' | 'neutral' | 'bad' } {
  if (gain === null) return { text: short ? '' : 'Hors classement', tone: 'neutral' };
  if (gain >= 0.5) return { text: short ? formatGain(gain) : `${formatGain(gain)} économisés`, tone: 'good' };
  if (gain > -0.5) return { text: short ? '≈ moyenne' : 'Au prix moyen', tone: 'neutral' };
  return { text: short ? formatGain(gain) : `${formatGain(gain)} vs moyenne`, tone: 'bad' };
}

export function GainText({ gain, className, short }: { gain: number | null; className?: string; short?: boolean }) {
  const { text, tone } = gainInfo(gain, short);
  return (
    <span className={cx('num', tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : 'text-ink-2', className)}>{text}</span>
  );
}
