'use client';
import { animate, motion, useDragControls, useMotionValue, type PanInfo } from 'motion/react';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';

export type SheetSnap = 'peek' | 'full';

interface Props {
  snap: SheetSnap;
  onSnapChange: (s: SheetSnap) => void;
  /** Hauteur visible en position « peek », en px. */
  peekHeight: number;
  children: ReactNode;
  header?: ReactNode;
}

/**
 * Bottom sheet tirable (mobile) façon Plans / Flighty ; panneau latéral fixe sur grand écran.
 */
export function Sheet({ snap, onSnapChange, peekHeight, children, header }: Props) {
  const [vh, setVh] = useState(800);
  const [wide, setWide] = useState(false);
  const controls = useDragControls();
  const y = useMotionValue(0);

  useLayoutEffect(() => {
    const update = () => {
      setVh(window.innerHeight);
      setWide(window.innerWidth >= 900);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const topFull = Math.round(vh * 0.08);
  const topPeek = Math.max(topFull, vh - peekHeight);
  const target = snap === 'full' ? topFull : topPeek;

  useEffect(() => {
    if (wide) return;
    const a = animate(y, target, { type: 'spring', stiffness: 380, damping: 38 });
    return () => a.stop();
  }, [target, wide, y]);

  if (wide) {
    return (
      <aside className="pointer-events-auto absolute bottom-4 left-4 top-20 flex w-[400px] flex-col overflow-hidden rounded-3xl bg-surface-2/95 shadow-2xl ring-1 ring-line backdrop-blur">
        {header}
        <div className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">{children}</div>
      </aside>
    );
  }

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const current = y.get();
    const projected = current + info.velocity.y * 0.2;
    const next: SheetSnap = Math.abs(projected - topFull) < Math.abs(projected - topPeek) ? 'full' : 'peek';
    if (next === snap) animate(y, target, { type: 'spring', stiffness: 380, damping: 38 });
    onSnapChange(next);
  };

  return (
    <motion.div
      className="pointer-events-auto absolute inset-x-0 top-0 flex flex-col rounded-t-3xl bg-surface-2/95 shadow-[0_-8px_30px_rgba(0,0,0,0.18)] ring-1 ring-line backdrop-blur"
      style={{ y, height: vh - topFull }}
      drag="y"
      dragListener={false}
      dragControls={controls}
      dragConstraints={{ top: topFull, bottom: topPeek }}
      dragElastic={0.08}
      onDragEnd={onDragEnd}
    >
      <div
        className="flex min-h-[28px] cursor-grab touch-none items-center justify-center"
        onPointerDown={(e) => controls.start(e)}
        onClick={() => onSnapChange(snap === 'full' ? 'peek' : 'full')}
        role="button"
        aria-label={snap === 'full' ? 'Réduire la liste' : 'Afficher toute la liste'}
      >
        <span className="h-1.5 w-10 rounded-full bg-ink-3/40" />
      </div>
      <div className="touch-none" onPointerDown={(e) => controls.start(e)}>
        {header}
      </div>
      <div
        className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(env(safe-area-inset-bottom)+16px)]"
        style={{ touchAction: 'pan-y' }}
      >
        {children}
      </div>
    </motion.div>
  );
}
