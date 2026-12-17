'use client';
import { useEffect, useRef } from 'react';

export type FxKind = 'snow' | 'leaves' | 'petals' | 'fireflies' | 'hearts';

/** Какой эффект по сезону: зима снег, весна лепестки, лето светлячки, осень листья. */
export function seasonKind(d: Date = new Date()): FxKind {
  const m = d.getMonth();
  if (m === 11 || m <= 1) return 'snow';
  if (m <= 4) return 'petals';
  if (m <= 7) return 'fireflies';
  return 'leaves';
}

export const FX_LABEL: Record<FxKind, string> = {
  snow: 'снег ❄️',
  leaves: 'листопад 🍂',
  petals: 'лепестки 🌸',
  fireflies: 'светлячки ✨',
  hearts: 'сердечки 💗',
};

type P = { x: number; y: number; r: number; vy: number; vx: number; ph: number; sp: number; rot: number; vr: number; c: string };

const LEAF = ['#E08A3C', '#C9622E', '#D9A441', '#B5502C'];

function heart(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.beginPath();
  g.moveTo(x, y + s * 0.35);
  g.bezierCurveTo(x - s, y - s * 0.4, x - s * 0.45, y - s, x, y - s * 0.4);
  g.bezierCurveTo(x + s * 0.45, y - s, x + s, y - s * 0.4, x, y + s * 0.35);
  g.fill();
}

/**
 * Лёгкий слой частиц поверх страницы (canvas, не ловит нажатия). ~30 кадров/с, останавливается,
 * когда вкладка скрыта, и не включается при «уменьшить движение» в системе.
 */
export function SeasonFx({ kind, enabled }: { kind: FxKind; enabled: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const cv = ref.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    let ps: P[] = [];
    const weak = (navigator.hardwareConcurrency || 4) <= 2;
    const accent = (getComputedStyle(document.documentElement).getPropertyValue('--c-coral') || '255 122 147').trim().split(/\s+/).join(',');

    const make = (initial: boolean): P => {
      const base: P = {
        x: Math.random() * w,
        y: initial ? Math.random() * h : -10,
        r: 1,
        vy: 30,
        vx: 0,
        ph: Math.random() * 6.28,
        sp: 0.6 + Math.random(),
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 2,
        c: '#fff',
      };
      if (kind === 'snow') return { ...base, r: 1 + Math.random() * 2.2, vy: 18 + Math.random() * 26 };
      if (kind === 'leaves') return { ...base, r: 3.5 + Math.random() * 3, vy: 22 + Math.random() * 28, c: LEAF[Math.floor(Math.random() * LEAF.length)]! };
      if (kind === 'petals') return { ...base, r: 2.5 + Math.random() * 2.5, vy: 16 + Math.random() * 20, c: '#FFC1D6' };
      if (kind === 'hearts') return { ...base, y: initial ? Math.random() * h : h + 10, r: 5 + Math.random() * 6, vy: -(28 + Math.random() * 32) };
      // fireflies
      return { ...base, y: Math.random() * h, r: 1.6 + Math.random() * 1.6, vy: (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 8, c: '#FFE9A0' };
    };

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      let n = Math.round((w * h) / 22000);
      if (kind === 'hearts') n = 14;
      if (kind === 'fireflies') n = 18;
      n = Math.max(12, Math.min(46, n));
      if (weak) n = Math.ceil(n / 2);
      ps = Array.from({ length: n }, () => make(true));
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = now - last;
      if (dt < 33) return; // ~30 кадров/с хватает, батарея важнее
      last = now;
      const s = Math.min(dt, 80) / 1000;
      g.clearRect(0, 0, w, h);
      for (const p of ps) {
        p.ph += s * p.sp;
        p.rot += p.vr * s;
        if (kind === 'fireflies') {
          p.x += (p.vx + Math.sin(p.ph) * 6) * s;
          p.y += (p.vy + Math.cos(p.ph * 0.8) * 6) * s;
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10;
          if (p.y > h + 10) p.y = -10;
          const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(p.ph * 2));
          const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
          grad.addColorStop(0, `rgba(255,233,160,${a})`);
          grad.addColorStop(1, 'rgba(255,233,160,0)');
          g.fillStyle = grad;
          g.fillRect(p.x - p.r * 4, p.y - p.r * 4, p.r * 8, p.r * 8);
          continue;
        }
        p.y += p.vy * s;
        p.x += Math.sin(p.ph) * (kind === 'snow' ? 14 : 22) * s;
        if (kind === 'hearts' ? p.y < -14 : p.y > h + 10) {
          Object.assign(p, make(false));
          if (kind === 'hearts') p.y = h + 10;
        }
        if (kind === 'snow') {
          g.fillStyle = 'rgba(255,255,255,0.75)';
          g.beginPath();
          g.arc(p.x, p.y, p.r, 0, 6.283);
          g.fill();
        } else if (kind === 'hearts') {
          g.fillStyle = `rgba(${accent},0.55)`;
          heart(g, p.x, p.y, p.r);
        } else {
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.rot);
          g.globalAlpha = 0.8;
          g.fillStyle = p.c;
          g.beginPath();
          g.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 6.283);
          g.fill();
          g.restore();
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [kind, enabled]);

  if (!enabled) return null;
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[2] h-full w-full opacity-80" />;
}
