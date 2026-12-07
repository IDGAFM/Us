'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

/** Поляроид, который по очереди всплывает в случайном месте (но не по центру, где текст). */
export function PhotoPop({ urls, interval = 4200, caption, size = 118 }: { urls: string[]; interval?: number; caption?: string; size?: number }) {
  const rm = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (urls.length === 0) return;
    const t = setInterval(() => setN((v) => v + 1), interval);
    return () => clearInterval(t);
  }, [urls.length, interval]);

  const spot = useMemo(() => {
    // верхняя или нижняя зона, по горизонтали с краю в край
    const top = n % 2 === 0;
    return {
      x: 3 + Math.random() * 52, // % от ширины (левый край поляроида)
      y: top ? 3 + Math.random() * 6 : 72 + Math.random() * 8,
      r: (Math.random() - 0.5) * 18,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  if (urls.length === 0) return null;
  const src = urls[n % urls.length];
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.figure
          key={n}
          className="absolute rounded-md bg-white p-1.5 pb-5 shadow-[0_10px_30px_rgba(0,0,0,.5)]"
          style={{ left: `${spot.x}%`, top: `${spot.y}%`, width: size, rotate: spot.r }}
          initial={rm ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 20 }}
          animate={rm ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" draggable={false} className="aspect-square w-full rounded-[3px] object-cover" />
          {caption && <figcaption className="absolute inset-x-1 bottom-0.5 truncate text-center font-hand text-[13px] leading-4 text-[#7a3b52]">{caption}</figcaption>}
        </motion.figure>
      </AnimatePresence>
    </div>
  );
}

/** Маленькие фото медленно плывут снизу вверх, как пузыри. */
export function PhotoDrift({ urls, count = 7 }: { urls: string[]; count?: number }) {
  const rm = useReducedMotion();
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: 4 + ((i * 97) % 84),
        size: 40 + ((i * 23) % 28),
        dur: 16 + ((i * 5) % 9),
        delay: -(i * 3.1),
        sway: ((i % 2 ? 1 : -1) * (10 + ((i * 7) % 24))),
        rot: ((i * 37) % 30) - 15,
      })),
    [count],
  );
  const ref = useRef<HTMLDivElement>(null);
  if (urls.length === 0 || rm) return null;
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-[4] overflow-hidden">
      {items.map((it, i) => (
        <motion.div
          key={i}
          className="absolute bottom-[-120px]"
          style={{ left: `${it.x}%`, width: it.size }}
          animate={{ y: ['0vh', '-125vh'], x: [0, it.sway, -it.sway, 0], rotate: [it.rot, -it.rot, it.rot] }}
          transition={{ duration: it.dur, delay: it.delay, repeat: Infinity, ease: 'linear' }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urls[i % urls.length]} alt="" draggable={false} className="aspect-square w-full rounded-xl border-2 border-white/80 object-cover opacity-60 shadow-lg" />
        </motion.div>
      ))}
    </div>
  );
}
