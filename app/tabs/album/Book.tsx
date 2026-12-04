import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { type Photo } from '../../shared/types';
import { CoverFront } from './CoverFront';
import { Nav } from './Nav';
import { SignPage } from './SignPage';
import { clamp } from './helpers';

export const paper = (side: 'l' | 'r') => `linear-gradient(${side === 'r' ? 90 : 270}deg, #D8CAB4 0, #F6EEE2 7%, #F6EEE2 96%, #EADFCF 100%)`;
export const coverBg = 'linear-gradient(135deg, #7A2748, #4A1530)';

export type BookProps = {
  photos: Photo[]; count: number; N: number; g: number; setG: (n: number) => void; mobile: boolean; editing: boolean;
  surface: (pg: number) => ReactNode; sign: [string, string]; onSign: (i: 0 | 1, v: string) => void; onSecret?: () => void;
};

export function Book({ photos, count, N, g, setG, mobile, editing, surface, sign, onSign, onSecret }: BookProps) {
  const L = N / 2 + 2;
  const last = N + 2;
  const cur = Math.min(Math.ceil(g / 2), L - 1);
  const go = useCallback((d: number) => {
    if (mobile) setG(clamp(g + d, 0, last));
    else { const c = clamp(cur + d, 0, L - 1); setG(c === 0 ? 0 : 2 * c); }
  }, [mobile, g, cur, L, last, setG]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [go]);

  const label = mobile
    ? (g === 0 ? 'Обложка' : g === last ? 'Конец' : g === 1 ? 'Мы' : `Страница ${g - 1} из ${N}`)
    : (cur === 0 ? 'Обложка' : cur === L - 1 ? 'Конец' : `Разворот ${cur} из ${L - 2}`);
  const atStart = mobile ? g === 0 : cur === 0, atEnd = mobile ? g === last : cur === L - 1;

  const face = (side: 'l' | 'r', child: ReactNode, back: boolean, interactive: boolean, dark?: boolean) => (
    <div
      className={`absolute inset-0 overflow-hidden ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
      style={{
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        transform: back ? 'rotateY(180deg)' : undefined,
        background: dark ? coverBg : paper(side),
        borderRadius: side === 'r' ? '2px 14px 14px 2px' : '14px 2px 2px 14px',
      }}
    >
      {child}
    </div>
  );

  const touch = useRef<{ x: number; y: number } | null>(null);
  if (mobile) {
    const dark = g === 0 || g === last;
    return (
      <div className="grid gap-4">
        <div className="relative mx-auto aspect-[3/4] w-full max-w-[540px] overflow-hidden rounded-2xl shadow-[0_25px_40px_rgba(0,0,0,.55)] ring-1 ring-white/10" style={{ background: dark ? coverBg : paper('r') }}
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const s = touch.current; touch.current = null;
            if (!s || editing) return;
            const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
            if (Math.abs(dx) > 60 && Math.abs(dy) < 50) go(dx < 0 ? 1 : -1);
          }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={g} className="absolute inset-0" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ duration: 0.22 }}>
              {g === 0 ? <CoverFront photos={photos} onOpen={() => go(1)} /> : g === last ? null : g === 1 ? <SignPage count={count} sign={sign} onSign={onSign} onSecret={onSecret} /> : surface(g - 2)}
            </motion.div>
          </AnimatePresence>
        </div>
        <Nav label={label} atStart={atStart} atEnd={atEnd} go={go} />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="mx-auto aspect-[3/2] w-full max-w-[1360px] drop-shadow-[0_32px_45px_rgba(0,0,0,.6)]" style={{ perspective: 2800 }}>
        <div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d', transition: 'transform .65s cubic-bezier(.45,.05,.25,1)', transform: `translateX(${cur === 0 ? '-25%' : '0'})` }}>
          {cur > 0 && cur < L - 1 && (
            <div className="pointer-events-none absolute inset-y-0 left-1/2 z-[1500] w-8 -translate-x-1/2 bg-gradient-to-r from-black/0 via-black/20 to-black/0" />
          )}
          {Array.from({ length: L }, (_, i) => {
            const turned = i < cur, k = i - 1;
            const isFrontVisible = !turned && i === cur;
            const isBackVisible = turned && i === cur - 1;
            const front = i === 0 ? <CoverFront photos={photos} onOpen={() => go(1)} /> : i === L - 1 ? <div className="h-full w-full" /> : surface(2 * k);
            const back = i === 0 ? <SignPage count={count} sign={sign} onSign={onSign} onSecret={onSecret} /> : i === L - 1 ? null : surface(2 * k + 1);
            return (
              <div
                key={i}
                className="pointer-events-none absolute right-0 top-0 h-full w-1/2"
                style={{
                  transformOrigin: 'left center',
                  transformStyle: 'preserve-3d',
                  transform: `rotateY(${turned ? -180 : 0}deg)`,
                  zIndex: isFrontVisible || isBackVisible ? 50 : turned ? i : L - i,
                  transition: 'transform .65s cubic-bezier(.45,.05,.25,1)',
                }}
              >
                {face('r', front, false, isFrontVisible, i === 0 || i === L - 1)}
                {face('l', back, true, isBackVisible, false)}
              </div>
            );
          })}
        </div>
      </div>
      <Nav label={label} atStart={atStart} atEnd={atEnd} go={go} />
    </div>
  );
}