'use client';
import type { StationHistoryResponse } from '@jaugo/api';
import { formatDay, formatPrice, FUEL_LABELS, historyChart, historyPriceAt, type FuelId } from '@jaugo/core';
import { useMemo, useState } from 'react';
import { cx } from '@/lib/cx';

const RANGES = [
  { days: 30, label: '1 mois' },
  { days: 90, label: '3 mois' },
  { days: 365, label: '1 an' },
] as const;

const W = 320;
const H = 96;

interface Props {
  history: StationHistoryResponse | null;
  fuel: FuelId;
  loading: boolean;
}

/** Courbe en escalier du prix relevé chaque jour, avec lecture au doigt. */
export function PriceHistory({ history, fuel, loading }: Props) {
  const [days, setDays] = useState<number>(90);
  const [hover, setHover] = useState<number | null>(null);
  const points = history?.series[fuel];
  const to = history?.to ?? 0;
  const from = to - days;
  const chart = useMemo(() => (history ? historyChart(points, from, to, { width: W, height: H, padding: 4 }) : null), [history, points, from, to]);

  if (loading) return <p className="py-3 text-[14px] text-ink-3">Chargement…</p>;
  if (!history) return <p className="py-3 text-[14px] text-ink-3">Historique indisponible</p>;
  if (!chart || !points || points.length < 2) {
    return <p className="py-3 text-[14px] text-ink-3">Pas encore assez de relevés pour le {FUEL_LABELS[fuel]}. Un prix est relevé chaque jour.</p>;
  }

  const hoverDay = hover === null ? null : Math.round(from + (hover / W) * days);
  const shownDay = hoverDay ?? to;
  const shownPrice = historyPriceAt(points, shownDay);
  const change = chart.change === null ? null : Math.round(chart.change * 100);

  const onPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W)));
  };

  return (
    <div>
      <div className="flex items-baseline justify-between py-1">
        <div className="text-[14px] text-ink-2">
          <span className="num font-semibold text-ink">{formatPrice(shownPrice)} €</span>
          <span className="ml-2 text-ink-3">{hoverDay === null ? 'aujourd’hui' : formatDay(hoverDay)}</span>
        </div>
        {hoverDay === null && change !== null && (
          <span className="num text-[13px] text-ink-3">
            {change === 0 ? 'stable' : `${change > 0 ? '+' : '−'}${Math.abs(change)} c`} sur {RANGES.find((r) => r.days === days)?.label}
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-24 w-full touch-none select-none overflow-visible"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Prix du ${FUEL_LABELS[fuel]} : entre ${formatPrice(chart.min)} et ${formatPrice(chart.max)} € sur la période`}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onPointerLeave={() => setHover(null)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && setHover(null)}
      >
        <path d={chart.path} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {hover !== null && <line x1={hover} x2={hover} y1={0} y2={H} stroke="var(--ink-3)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
      </svg>

      <div className="mt-1 flex justify-between text-[12px] text-ink-3">
        <span>{formatDay(from)}</span>
        <span className="num">
          min {formatPrice(chart.min)} · max {formatPrice(chart.max)}
        </span>
        <span>{formatDay(to)}</span>
      </div>

      <div className="mt-3 flex gap-2" role="group" aria-label="Période">
        {RANGES.map((r) => (
          <button
            key={r.days}
            type="button"
            onClick={() => setDays(r.days)}
            aria-pressed={days === r.days}
            className={cx(
              'min-h-[36px] rounded-full border px-3 text-[13px]',
              days === r.days ? 'border-ink bg-ink text-bg' : 'border-line text-ink-2 active:bg-surface-2',
            )}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}
