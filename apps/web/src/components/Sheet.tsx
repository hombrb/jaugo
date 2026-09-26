'use client';
import { animate, motion, useDragControls, useMotionValue, type PanInfo } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type SheetSnap = 'peek' | 'full';

interface Props {
  snap: SheetSnap;
  onSnapChange: (s: SheetSnap) => void;
  /** Hauteur visible en position « peek », en px. */
  peekHeight: number;
  children: ReactNode;
}

const SPRING = { type: 'spring', stiffness: 420, damping: 42 } as const;

/**
 * Feuille tirable (mobile) posée sur la carte ; panneau latéral sur grand écran.
 * Elle se positionne dans son conteneur (la zone sous l'en-tête).
 */
export function Sheet({ snap, onSnapChange, peekHeight, children }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(700);
  const [wide, setWide] = useState(false);
  const controls = useDragControls();
  const y = useMotionValue(0);

  useLayoutEffect(() => {
    const el = host.current?.parentElement;
    if (!el) return;
    const update = () => {
      setH(el.clientHeight);
      setWide(window.innerWidth >= 900);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const topFull = 12;
  const topPeek = Math.max(topFull, h - peekHeight);
  const target = snap === 'full' ? topFull : topPeek;

  useEffect(() => {
    if (wide) return;
    const a = animate(y, target, SPRING);
    return () => a.stop();
  }, [target, wide, y]);

  if (wide) {
    return (
      <div ref={host} className="absolute bottom-4 left-4 top-4 flex w-[400px] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-xl">
        <div className="no-scrollbar flex-1 overflow-y-auto px-4 pb-4 pt-3">{children}</div>
      </div>
    );
  }

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const projected = y.get() + info.velocity.y * 0.2;
    const next: SheetSnap = Math.abs(projected - topFull) < Math.abs(projected - topPeek) ? 'full' : 'peek';
    if (next === snap) animate(y, target, SPRING);
    onSnapChange(next);
  };

  return (
    <div ref={host} className="contents">
      <motion.div
        className="absolute inset-x-0 top-0 flex flex-col rounded-t-[28px] bg-surface shadow-[0_-4px_24px_rgba(0,0,0,0.12)]"
        style={{ y, height: h - topFull }}
        drag="y"
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ top: topFull, bottom: topPeek }}
        dragElastic={0.06}
        onDragEnd={onDragEnd}
      >
        <div
          className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center"
          onPointerDown={(e) => controls.start(e)}
          onClick={() => onSnapChange(snap === 'full' ? 'peek' : 'full')}
          role="button"
          aria-label={snap === 'full' ? 'Réduire la liste' : 'Afficher toute la liste'}
        >
          <span className="h-1 w-10 rounded-full bg-ink-3/40" />
        </div>
        <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+16px)]" style={{ touchAction: 'pan-y' }}>
          {children}
        </div>
      </motion.div>
    </div>
  );
}
