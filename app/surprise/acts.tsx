'use client';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import media from '../../lib/surpriseMedia.json';
import { randomPickup, type Act, type ThemeDef } from '../../lib/surprise';
import { STICKER_PACK, stickerUrl } from '../tabs/album/booth/types';
import { PhotoDrift, PhotoPop } from './PhotoFloat';

type Of<T extends Act['type']> = Extract<Act, { type: T }>;

export const INK = '#1a1024';

/* ───── общие мелочи ───── */

export function ActButton({ theme, onClick, children, ghost, style }: { theme: ThemeDef; onClick: () => void; children: ReactNode; ghost?: boolean; style?: CSSProperties }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="touch-manipulation rounded-full px-7 py-3 text-base font-semibold shadow-lg transition active:scale-95"
      style={ghost ? { color: '#fff', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.35)', background: 'rgba(255,255,255,.08)', ...style } : { background: theme.accent, color: INK, ...style }}
    >
      {children}
    </button>
  );
}

export interface Burst {
  id: number;
  x: number;
  y: number;
}

/** Сердечки из точки касания. */
export function useBursts() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const add = useCallback((x: number, y: number) => {
    const id = Date.now() + Math.random();
    setBursts((b) => [...b.slice(-5), { id, x, y }]);
    setTimeout(() => setBursts((b) => b.filter((q) => q.id !== id)), 1500);
  }, []);
  return [bursts, add] as const;
}

export function BurstLayer({ bursts, colors }: { bursts: Burst[]; colors: string[] }) {
  const rm = useReducedMotion();
  if (rm) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[66] overflow-hidden">
      {bursts.map((b) =>
        Array.from({ length: 9 }, (_, i) => {
          const a = (Math.PI * 2 * i) / 9 + Math.random() * 0.5;
          const r = 60 + Math.random() * 70;
          return (
            <motion.span
              key={`${b.id}-${i}`}
              className="absolute select-none"
              style={{ left: b.x, top: b.y, fontSize: 14 + Math.random() * 14, color: colors[i % colors.length], marginLeft: -10, marginTop: -10 }}
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
              animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r - 40, opacity: 0, scale: 1.1 }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
            >
              ♥
            </motion.span>
          );
        }),
      )}
    </div>
  );
}

/* ───── Акт: нажималка ───── */

export function TapsHearts({ act, theme, onNext }: { act: Of<'taps'>; theme: ThemeDef; onNext: () => void }) {
  const [i, setI] = useState(0);
  const [bursts, addBurst] = useBursts();
  const last = i >= act.messages.length - 1;

  const tap = (e: React.PointerEvent) => {
    addBurst(e.clientX, e.clientY);
    try {
      navigator.vibrate?.(12);
    } catch {}
    if (!last) setI((v) => v + 1);
  };

  return (
    <motion.div className="absolute inset-0 z-10 grid touch-manipulation select-none place-items-center px-6" onPointerDown={tap} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <AnimatePresence mode="wait">
        <motion.p
          key={i}
          className="max-w-md text-center font-hand text-5xl leading-[3.4rem] text-white sm:text-6xl"
          style={{ textShadow: `0 0 24px ${theme.accent}99` }}
          initial={{ opacity: 0, scale: 0.8, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 1.1, y: -14 }}
          transition={{ type: 'spring', damping: 18, stiffness: 240 }}
        >
          {act.messages[i]}
        </motion.p>
      </AnimatePresence>

      <div className="absolute inset-x-0 bottom-[max(2rem,env(safe-area-inset-bottom))] grid justify-items-center gap-4">
        {last ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <ActButton theme={theme} onClick={onNext}>
              {act.button}
            </ActButton>
          </motion.div>
        ) : (
          <p className="text-xs text-white/50">нажми, чтобы продолжить</p>
        )}
        <div className="flex gap-1.5">
          {act.messages.map((_, k) => (
            <span key={k} className="h-1.5 rounded-full transition-all" style={{ width: k === i ? 18 : 6, background: k <= i ? theme.accent : 'rgba(255,255,255,.25)' }} />
          ))}
        </div>
      </div>
      <BurstLayer bursts={bursts} colors={theme.hearts} />
    </motion.div>
  );
}

/* ───── Акт: сердце из частиц ───── */

function HeartCanvas({ colors }: { colors: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    const resize = () => {
      const r = cv.getBoundingClientRect();
      w = r.width;
      h = r.height;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // спрайты-сердечки
    const sprites = colors.map((c) => {
      const s = document.createElement('canvas');
      s.width = s.height = 64;
      const g = s.getContext('2d')!;
      g.translate(32, 34);
      g.shadowColor = c;
      g.shadowBlur = 8;
      g.fillStyle = c;
      g.beginPath();
      for (let k = 0; k <= 64; k++) {
        const t = (k / 64) * Math.PI * 2;
        const x = 16 * Math.sin(t) ** 3;
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        if (k === 0) g.moveTo(x * 1.5, y * 1.5);
        else g.lineTo(x * 1.5, y * 1.5);
      }
      g.closePath();
      g.fill();
      return s;
    });

    const N = 480;
    const DUR = 2.3;
    const px = new Float32Array(N);
    const py = new Float32Array(N);
    const vx = new Float32Array(N);
    const vy = new Float32Array(N);
    const age = new Float32Array(N).fill(DUR + 1);
    const sp = new Uint8Array(N);
    let head = 0;
    let last = performance.now();
    let raf = 0;
    let carry = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      const S = Math.min(w, h * 0.8) / 38; // масштаб сердца
      const cx = w / 2;
      const cy = h * 0.4;

      carry += (N / DUR) * dt;
      while (carry >= 1) {
        carry -= 1;
        const t = Math.PI - 2 * Math.PI * Math.random();
        const hx = 16 * Math.sin(t) ** 3;
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 1;
        const len = Math.hypot(hx, hy) || 1;
        const i = head;
        head = (head + 1) % N;
        px[i] = cx + hx * S;
        py[i] = cy - hy * S;
        vx[i] = (hx / len) * S * 10;
        vy[i] = (-hy / len) * S * 10;
        age[i] = 0;
        sp[i] = Math.floor(Math.random() * sprites.length);
      }

      for (let i = 0; i < N; i++) {
        if (age[i] >= DUR) continue;
        age[i] += dt;
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        vx[i] *= 1 - 0.75 * dt;
        vy[i] *= 1 - 0.75 * dt;
        const k = Math.min(1, age[i] / DUR);
        const ease = (k - 1) ** 3 + 1;
        const size = 3.4 * S * ease + 2;
        ctx.globalAlpha = 1 - k;
        ctx.drawImage(sprites[sp[i]], px[i] - size / 2, py[i] - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [colors]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

export function HeartFrame({ act, theme, photos, onNext, visual }: { act: Of<'heart'>; theme: ThemeDef; photos: string[]; onNext: () => void; visual?: ReactNode }) {
  const [showBtn, setShowBtn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShowBtn(true), 2600);
    return () => clearTimeout(t);
  }, []);
  return (
    <motion.div className="absolute inset-0 z-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <PhotoDrift urls={photos} />
      {visual ?? <HeartCanvas colors={theme.hearts} />}
      <div className="pointer-events-none absolute inset-x-0 bottom-[22%] z-[6] grid justify-items-center gap-2 px-6 text-center">
        <motion.h1
          className="font-hand text-5xl leading-[3.2rem] text-white sm:text-6xl"
          style={{ textShadow: `0 0 28px ${theme.accent}` }}
          initial={{ opacity: 0, scale: 0.85, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 1.1, ease: 'easeOut' }}
        >
          {act.text}
        </motion.h1>
        {act.sub && (
          <motion.p className="text-white/75" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4, duration: 1 }}>
            {act.sub}
          </motion.p>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-[max(2rem,env(safe-area-inset-bottom))] grid place-items-center">
        {showBtn && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <ActButton theme={theme} onClick={onNext}>
              {act.button || 'Дальше'}
            </ActButton>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

/* ───── Акт: конверты ───── */

function Envelope({ theme, open, lines, lineIdx }: { theme: ThemeDef; open: boolean; lines: string[]; lineIdx: number }) {
  const [flapTop, setFlapTop] = useState(true);
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => setFlapTop(false), 260);
      return () => clearTimeout(t);
    }
    setFlapTop(true);
  }, [open]);
  const body = theme.accent;
  const W = 300;
  const H = 200;
  return (
    <div className="relative mx-auto" style={{ width: W, height: H + 150, perspective: 900 }}>
      <div className="absolute bottom-0 left-0" style={{ width: W, height: H }}>
        {/* задняя стенка */}
        <div className="absolute inset-0 rounded-xl" style={{ background: body, filter: 'brightness(.78)', boxShadow: '0 24px 50px rgba(0,0,0,.45)' }} />
        {/* письмо */}
        <motion.div
          className="absolute inset-x-4 top-4 z-[2] grid content-start justify-items-center rounded-lg bg-[#fff6ef] px-4 pt-4 text-center shadow-md"
          style={{ height: H + 10 }}
          animate={{ y: open ? -(H * 0.62) : 0 }}
          transition={{ delay: open ? 0.32 : 0, type: 'spring', damping: 20, stiffness: 120 }}
        >
          <AnimatePresence mode="wait">
            <motion.p
              key={open ? lineIdx : -1}
              className="font-hand text-[26px] leading-8"
              style={{ color: '#7a2c48' }}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
            >
              {open ? lines[lineIdx % lines.length] : ''}
            </motion.p>
          </AnimatePresence>
        </motion.div>
        {/* передний «карман» */}
        <div className="absolute inset-0 z-[3] rounded-xl" style={{ background: body, clipPath: 'polygon(0 0, 50% 54%, 100% 0, 100% 100%, 0 100%)', filter: 'brightness(1.05)' }} />
        {/* клапан */}
        <motion.div
          className="absolute left-0 top-0 w-full"
          style={{ height: H * 0.56, zIndex: flapTop ? 4 : 1, transformOrigin: 'top', background: body, filter: 'brightness(.92)', clipPath: 'polygon(0 0, 100% 0, 50% 100%)' }}
          animate={{ rotateX: open ? 180 : 0 }}
          transition={{ duration: 0.55, ease: 'easeInOut' }}
        />
        {!open && <div className="absolute left-1/2 top-[44%] z-[5] -translate-x-1/2 text-3xl drop-shadow">💗</div>}
      </div>
    </div>
  );
}

export function EnvelopeAct({ act, theme, photos, onNext }: { act: Of<'envelopes'>; theme: ThemeDef; photos: string[]; onNext: () => void }) {
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(false);
  const [lineIdx, setLineIdx] = useState(0);
  const [seen, setSeen] = useState(false);
  const [bursts, addBurst] = useBursts();
  const card = act.cards[idx];

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setLineIdx((v) => v + 1), 3200);
    return () => clearInterval(t);
  }, [open, idx]);

  const toggle = (e: React.MouseEvent) => {
    if (!open) {
      setOpen(true);
      setSeen(true);
      setLineIdx(0);
      addBurst(e.clientX, e.clientY);
      try {
        navigator.vibrate?.([20, 30, 40]);
      } catch {}
    } else {
      setOpen(false);
    }
  };
  const go = (d: number) => {
    setOpen(false);
    setLineIdx(0);
    setIdx((v) => (v + d + act.cards.length) % act.cards.length);
  };

  return (
    <motion.div className="absolute inset-0 z-10 grid content-center justify-items-center gap-5 px-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {open && <PhotoPop urls={photos} interval={3200} />}
      <p className="font-hand text-3xl text-white/90">{card.label}</p>
      <Envelope theme={theme} open={open} lines={card.lines} lineIdx={lineIdx} />
      <div className="relative z-20 flex items-center gap-4">
        {act.cards.length > 1 && (
          <button onClick={() => go(-1)} aria-label="Назад" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/25 active:scale-90">
            <ChevronLeft size={20} />
          </button>
        )}
        <button onClick={toggle} className="rounded-full px-7 py-3 font-semibold shadow-lg active:scale-95" style={{ background: theme.accent, color: INK }}>
          {open ? 'Закрыть' : 'Открыть'}
        </button>
        {act.cards.length > 1 && (
          <button onClick={() => go(1)} aria-label="Дальше" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/25 active:scale-90">
            <ChevronRight size={20} />
          </button>
        )}
      </div>
      <div className="relative z-20 flex items-center gap-1.5">
        {act.cards.map((_, k) => (
          <span key={k} className="h-1.5 rounded-full transition-all" style={{ width: k === idx ? 18 : 6, background: k === idx ? theme.accent : 'rgba(255,255,255,.25)' }} />
        ))}
      </div>
      <div className="relative z-20">
        <ActButton theme={theme} onClick={onNext} ghost={!seen}>
          {seen ? act.button || 'Дальше' : 'Пропустить'}
        </ActButton>
      </div>
      <BurstLayer bursts={bursts} colors={theme.hearts} />
    </motion.div>
  );
}

/* ───── Акт: признание ───── */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const MEMES = (media as { file: string }[]).filter((m) => m && typeof m.file === 'string');
export function randomStickerImg(): string {
  const pool = [...STICKER_PACK.map((s) => stickerUrl(s.id)), ...MEMES.map((m) => `${BASE}/surprise/${m.file}`)];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function AskAct({ act, theme, photos, onYes, onFinish }: { act: Of<'ask'>; theme: ThemeDef; photos: string[]; onYes: () => void; onFinish: () => void }) {
  const [yes, setYes] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [pickup, setPickup] = useState<{ line: string; img: string } | null>(null);
  const [replyImg, setReplyImg] = useState('');
  const dodge = () => setPos({ x: (Math.random() - 0.5) * 220, y: (Math.random() - 0.5) * 140 });
  const nextPickup = () => setPickup({ line: randomPickup(), img: randomStickerImg() });
  return (
    <motion.div className="absolute inset-0 z-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="relative z-10 mx-auto grid h-full max-w-lg content-center justify-items-center gap-6 px-6 text-center">
        <motion.span animate={{ scale: [1, 1.18, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} className="text-5xl" style={{ color: theme.accent }}>
          ♥
        </motion.span>
        <h1 className="whitespace-pre-line font-hand text-5xl leading-[3.2rem] text-white sm:text-6xl">{act.title}</h1>
        <p className="text-white/70">{act.sub}</p>
        <div className="mt-4 flex items-center gap-4">
          <button
            className="rounded-2xl px-6 py-3 font-semibold active:scale-95"
            style={{ background: theme.accent, color: INK }}
            onClick={() => {
              setReplyImg(photos.length ? photos[Math.floor(Math.random() * photos.length)] : randomStickerImg());
              setYes(true);
              onYes();
            }}
          >
            {act.yes}
          </button>
          <motion.button animate={pos} onPointerEnter={dodge} onClick={dodge} className="rounded-2xl px-6 py-3 text-white ring-1 ring-white/25">
            {act.no}
          </motion.button>
        </div>
        <button onClick={nextPickup} className="rounded-full px-4 py-2 text-sm text-white/80 ring-1 ring-white/20 active:scale-95">
          💘 Подкат
        </button>
      </div>

      <AnimatePresence>
        {pickup && (
          <motion.div key="pickup" className="absolute inset-0 z-30 grid place-items-center bg-black/60 px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPickup(null)}>
            <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()} className="grid max-w-sm justify-items-center gap-4 rounded-[2rem] bg-[#2b1e40] p-6 text-center ring-1 ring-white/15">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={pickup.img} src={pickup.img} alt="" className="max-h-44 w-auto object-contain" draggable={false} />
              <p className="font-hand text-3xl leading-tight" style={{ color: theme.accent }}>
                {pickup.line}
              </p>
              <div className="flex gap-3">
                <button className="rounded-2xl px-5 py-2.5 font-semibold active:scale-95" style={{ background: theme.accent, color: INK }} onClick={nextPickup}>
                  Ещё
                </button>
                <button className="rounded-2xl px-5 py-2.5 text-white ring-1 ring-white/25 active:scale-95" onClick={() => setPickup(null)}>
                  Закрыть
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        {yes && (
          <motion.div key="reply" className="absolute inset-0 z-20 grid place-items-center bg-black/60 px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} className="max-h-[85vh] max-w-md overflow-auto rounded-[2rem] bg-[#2b1e40] p-7 text-center ring-1 ring-white/15">
              {replyImg && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={replyImg} alt="" className="mx-auto mb-3 max-h-40 w-auto rounded-xl object-contain" draggable={false} />
              )}
              <h2 className="font-hand text-4xl" style={{ color: theme.accent }}>
                {act.replyTitle}
              </h2>
              <div className="mt-4 grid gap-3 text-white/90">
                {act.reply.map((r) => (
                  <p key={r}>{r}</p>
                ))}
              </div>
              <button className="mt-6 rounded-2xl px-6 py-3 font-semibold" style={{ background: theme.accent, color: INK }} onClick={onFinish}>
                Закрыть
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}