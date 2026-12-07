'use client';
// Варианты актов. SurpriseShow импортирует отсюда TapsAct / HeartAct / EnvelopesAct / CouponsAct:
// каждый смотрит на act.variant (его выставляет lib/surprise.ts) и рисует свою механику.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { couponUsed, markCoupon, type Act, type Coupon, type ThemeDef } from '../../lib/surprise';
import { ActButton, BurstLayer, EnvelopeAct, HeartFrame, INK, TapsHearts, useBursts, type Burst } from './acts';
import { PhotoPop } from './PhotoFloat';

type Of<T extends Act['type']> = Extract<Act, { type: T }>;
const buzz = (p: number | number[]) => {
  try {
    navigator.vibrate?.(p);
  } catch {}
};

/* ═════════════ НАЖИМАЛКА ═════════════ */

type TapsProps = { act: Of<'taps'>; theme: ThemeDef; onNext: () => void };

export function TapsAct(p: TapsProps) {
  switch (p.act.variant) {
    case 'chat':
      return <TapsChat {...p} />;
    case 'ripple':
      return <TapsRipple {...p} />;
    case 'hold':
      return <TapsHold {...p} />;
    default:
      return <TapsHearts {...p} />;
  }
}

/** «Переписка»: каждый тап — ему «печатают», и приходит следующее сообщение. */
function TapsChat({ act, theme, onNext }: TapsProps) {
  const [n, setN] = useState(1);
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const total = act.messages.length;
  const done = n >= total;
  const tap = () => {
    if (typing || done) return;
    buzz(10);
    setTyping(true);
    timer.current = setTimeout(() => {
      setN((v) => v + 1);
      setTyping(false);
    }, 750);
  };
  const from = Math.max(0, n - 5);
  const Avatar = (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-base" style={{ background: theme.accent }}>
      💗
    </span>
  );
  return (
    <motion.div className="absolute inset-0 z-10 flex touch-manipulation select-none flex-col justify-end px-4 pb-36 pt-24 sm:px-5" onPointerDown={tap} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="mx-auto flex w-full max-w-md flex-col gap-2.5">
        {act.messages.slice(from, n).map((m, k) => (
          <motion.div key={from + k} className="flex items-end gap-2" initial={{ opacity: 0, y: 22, scale: 0.92 }} animate={{ opacity: from > 0 && k === 0 ? 0.35 : 1, y: 0, scale: 1 }} transition={{ type: 'spring', damping: 18, stiffness: 260 }}>
            {Avatar}
            <p className="rounded-2xl rounded-bl-md bg-white/15 px-4 py-2.5 text-base text-white ring-1 ring-white/15 backdrop-blur sm:text-lg">{m}</p>
          </motion.div>
        ))}
        {typing && (
          <div className="flex items-end gap-2">
            {Avatar}
            <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white/15 px-4 py-3.5 ring-1 ring-white/15">
              {[0, 1, 2].map((d) => (
                <motion.span key={d} className="h-2 w-2 rounded-full bg-white/80" animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.7, delay: d * 0.12 }} />
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-[max(2rem,env(safe-area-inset-bottom))] grid justify-items-center gap-3">
        {done ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <ActButton theme={theme} onClick={onNext}>
              {act.button}
            </ActButton>
          </motion.div>
        ) : (
          <p className="text-xs text-white/50">нажми, чтобы получить ответ</p>
        )}
      </div>
    </motion.div>
  );
}

/** «Круги»: от касания расходятся кольца, фраза собирается по словам, снизу полоска прогресса. */
function RippleLayer({ bursts, colors }: { bursts: Burst[]; colors: string[] }) {
  const rm = useReducedMotion();
  if (rm) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[66] overflow-hidden">
      {bursts.map((b) => (
        <div key={b.id}>
          {[0, 1, 2].map((k) => (
            <motion.span
              key={k}
              className="absolute rounded-full border-2"
              style={{ left: b.x - 24, top: b.y - 24, width: 48, height: 48, borderColor: colors[k % colors.length] }}
              initial={{ scale: 0.2, opacity: 0.9 }}
              animate={{ scale: 3.2 + k * 1.6, opacity: 0 }}
              transition={{ duration: 1.3, delay: k * 0.16, ease: 'easeOut' }}
            />
          ))}
          <motion.span className="absolute text-2xl" style={{ left: b.x - 12, top: b.y - 12 }} initial={{ y: 0, opacity: 1, scale: 0.6 }} animate={{ y: -90, opacity: 0, scale: 1.2 }} transition={{ duration: 1.2 }}>
            ✨
          </motion.span>
        </div>
      ))}
    </div>
  );
}

function TapsRipple({ act, theme, onNext }: TapsProps) {
  const [i, setI] = useState(0);
  const [bursts, add] = useBursts();
  const last = i >= act.messages.length - 1;
  const tap = (e: React.PointerEvent) => {
    add(e.clientX, e.clientY);
    buzz(12);
    if (!last) setI((v) => v + 1);
  };
  return (
    <motion.div className="absolute inset-0 z-10 grid touch-manipulation select-none place-items-center px-5" onPointerDown={tap} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <p key={i} className="max-w-md text-center font-hand text-4xl leading-[3rem] text-white sm:text-6xl sm:leading-[3.6rem]" style={{ textShadow: `0 0 26px ${theme.accent}` }}>
        {act.messages[i].split(' ').map((w, k) => (
          <motion.span key={k} className="mr-2.5 inline-block sm:mr-3" initial={{ opacity: 0, y: 26, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: k * 0.1, duration: 0.45 }}>
            {w}
          </motion.span>
        ))}
      </p>
      <div className="absolute inset-x-0 bottom-[max(2rem,env(safe-area-inset-bottom))] grid justify-items-center gap-4 px-8">
        {last ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <ActButton theme={theme} onClick={onNext}>
              {act.button}
            </ActButton>
          </motion.div>
        ) : (
          <p className="text-xs text-white/50">коснись экрана</p>
        )}
        <div className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-white/20">
          <motion.div className="h-full rounded-full" style={{ background: theme.accent }} animate={{ width: `${((i + 1) / act.messages.length) * 100}%` }} />
        </div>
      </div>
      <RippleLayer bursts={bursts} colors={[theme.accent, theme.accent2, ...theme.hearts]} />
    </motion.div>
  );
}

/** «Удержи»: зажми сердце — оно заполняется, фразы открываются по порядку; отпустишь — немного остывает. */
function TapsHold({ act, theme, onNext }: TapsProps) {
  const n = act.messages.length;
  const [p, setP] = useState(0);
  const pRef = useRef(0);
  const holding = useRef(false);
  const lastIdx = useRef(0);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let v = pRef.current;
      if (v >= 1) return;
      if (holding.current) v += dt / (n * 0.9);
      else v = Math.max(Math.floor(v * n) / n, v - dt * 0.12);
      v = Math.min(1, v);
      if (v !== pRef.current) {
        pRef.current = v;
        setP(v);
        const idx = Math.min(n - 1, Math.floor(v * n));
        if (idx !== lastIdx.current) {
          lastIdx.current = idx;
          buzz(18);
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [n]);

  const idx = Math.min(n - 1, Math.floor(p * n));
  const done = p >= 1;
  const R = 92;
  const C = 2 * Math.PI * R;
  const press = (e: React.PointerEvent<HTMLButtonElement>) => {
    holding.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };
  const release = () => {
    holding.current = false;
  };

  return (
    <motion.div className="absolute inset-0 z-10 flex select-none flex-col items-center justify-center gap-8 px-5 sm:gap-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <AnimatePresence mode="wait">
        <motion.p key={idx} className="min-h-[6.5rem] max-w-md text-center font-hand text-4xl leading-[3rem] text-white sm:text-5xl sm:leading-[3.4rem]" style={{ textShadow: `0 0 24px ${theme.accent}99` }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          {act.messages[idx]}
        </motion.p>
      </AnimatePresence>

      <button
        type="button"
        onPointerDown={press}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Удерживай"
        className="relative grid h-[200px] w-[200px] touch-none select-none place-items-center rounded-full sm:h-[216px] sm:w-[216px]"
        style={{ WebkitTouchCallout: 'none' }}
      >
        <svg className="absolute inset-0" viewBox="0 0 216 216">
          <circle cx="108" cy="108" r={R} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="8" />
          <circle cx="108" cy="108" r={R} fill="none" stroke={theme.accent} strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p)} transform="rotate(-90 108 108)" />
        </svg>
        <motion.span className="text-7xl drop-shadow-lg" animate={{ scale: [1 + p * 0.5, 1.12 + p * 0.6, 1 + p * 0.5] }} transition={{ repeat: Infinity, duration: 1.2 - p * 0.6 }}>
          💗
        </motion.span>
      </button>

      <div className="grid h-12 place-items-center">
        {done ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <ActButton theme={theme} onClick={onNext}>
              {act.button}
            </ActButton>
          </motion.div>
        ) : (
          <p className="text-xs text-white/50">{p < 0.02 ? 'зажми сердце и держи' : 'не отпускай'}</p>
        )}
      </div>
    </motion.div>
  );
}

/* ═════════════ СЕРДЦЕ ═════════════ */

type HeartProps = { act: Of<'heart'>; theme: ThemeDef; photos: string[]; onNext: () => void };

export function HeartAct(p: HeartProps) {
  if (p.act.variant === 'draw') return <HeartFrame {...p} visual={<HeartDraw theme={p.theme} />} />;
  if (p.act.variant === 'words') return <HeartFrame {...p} visual={<HeartWords theme={p.theme} text={p.act.text} />} />;
  return <HeartFrame {...p} />;
}

/** Контур сердца «рисуется» линией, потом заливается и бьётся. */
/** Контур сердца «рисуется» линией, потом заливается и бьётся. */
function HeartDraw({ theme }: { theme: ThemeDef }) {
  const d = useMemo(() => {
    let s = '';
    for (let k = 0; k <= 120; k++) {
      const t = (k / 120) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3;
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      s += `${k ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)} `;
    }
    return s + 'Z';
  }, []);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[6%] flex h-[52%] items-center justify-center">
      <motion.svg
        viewBox="-19 -15 38 34"
        className="h-full w-auto max-w-[80vw]"
        style={{ overflow: 'visible', filter: `drop-shadow(0 0 10px ${theme.accent})` }}
        animate={{ scale: [1, 1.05, 1] }}
        transition={{ delay: 3.4, repeat: Infinity, duration: 1.4 }}
      >
        <motion.path
          d={d}
          pathLength={1}
          strokeDasharray={1}
          fill={theme.accent}
          stroke={theme.accent}
          strokeWidth={0.7}
          strokeLinejoin="round"
          initial={{ strokeDashoffset: 1, fillOpacity: 0 }}
          animate={{ strokeDashoffset: 0, fillOpacity: 0.28 }}
          transition={{
            strokeDashoffset: { duration: 2.4, ease: 'easeInOut' },
            fillOpacity: { delay: 2.3, duration: 1 },
          }}
        />
        <motion.path
          d={d}
          pathLength={1}
          strokeDasharray={1}
          transform="scale(.78)"
          fill="none"
          stroke={theme.accent2}
          strokeWidth={0.5}
          strokeLinejoin="round"
          initial={{ strokeDashoffset: 1 }}
          animate={{ strokeDashoffset: 0 }}
          transition={{ delay: 0.9, duration: 2.4, ease: 'easeInOut' }}
        />
      </motion.svg>
    </div>
  );
}

/** Сердце, собранное из букв самой надписи. */
function HeartWords({ theme, text }: { theme: ThemeDef; text: string }) {
  const letters = useMemo(() => (text.replace(/\s+/g, '') || '♥').split(''), [text]);
  const pts = useMemo(() => {
    const a: { x: number; y: number; k: number }[] = [];
    let k = 0;
    for (let y = 1.3; y >= -1.2; y -= 0.115) for (let x = -1.3; x <= 1.3; x += 0.115) if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0) a.push({ x, y, k: k++ });
    return a;
  }, []);
  return (
    <motion.div className="pointer-events-none absolute left-1/2 top-[5%] -translate-x-1/2" style={{ width: 'min(84vw, 360px)', aspectRatio: '1 / 1' }} animate={{ scale: [1, 1.04, 1] }} transition={{ delay: 3, repeat: Infinity, duration: 1.5 }}>
      {pts.map((p) => (
        <motion.span
          key={p.k}
          className="absolute font-hand leading-none"
          style={{ left: `${((p.x + 1.35) / 2.7) * 100}%`, top: `${((1.35 - p.y) / 2.7) * 100}%`, marginLeft: '-0.3em', marginTop: '-0.5em', fontSize: 'clamp(12px, 3.8vw, 18px)', color: theme.hearts[p.k % theme.hearts.length] }}
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: ((p.k * 37) % 100) / 100 * 2, duration: 0.5, type: 'spring' }}
        >
          {letters[p.k % letters.length]}
        </motion.span>
      ))}
    </motion.div>
  );
}

/* ═════════════ КОНВЕРТЫ ═════════════ */

type EnvProps = { act: Of<'envelopes'>; theme: ThemeDef; photos: string[]; onNext: () => void };

export function EnvelopesAct(p: EnvProps) {
  if (p.act.variant === 'gift') return <GiftsAct {...p} />;
  if (p.act.variant === 'flip') return <FlipAct {...p} />;
  return <EnvelopeAct {...p} />;
}

function Skip({ theme, seen, label, onNext }: { theme: ThemeDef; seen: boolean; label?: string; onNext: () => void }) {
  return (
    <div className="relative z-20">
      <ActButton theme={theme} onClick={onNext} ghost={!seen}>
        {seen ? label || 'Дальше' : 'Пропустить'}
      </ActButton>
    </div>
  );
}

/** «Подарки»: коробки, тап — крышка слетает, внутри письмо. */
function GiftsAct({ act, theme, photos, onNext }: EnvProps) {
  const [opened, setOpened] = useState<Set<number>>(() => new Set());
  const [cur, setCur] = useState<number | null>(null);
  const [bursts, add] = useBursts();
  const open = (i: number, e: React.MouseEvent) => {
    setOpened((s) => new Set(s).add(i));
    add(e.clientX, e.clientY);
    buzz([20, 30, 40]);
    setTimeout(() => setCur(i), 450);
  };
  const colors = [theme.accent, theme.accent2];
  return (
    <motion.div className="absolute inset-0 z-10 grid content-center justify-items-center gap-6 px-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="text-center">
        <p className="font-hand text-4xl text-white">Выбери подарок</p>
        <p className="mt-1 text-xs text-white/55">тапни по коробочке</p>
      </div>
      <div className="flex max-w-sm flex-wrap justify-center gap-x-6 gap-y-5">
        {act.cards.map((c, i) => {
          const body = colors[i % 2];
          const rib = colors[(i + 1) % 2];
          const isOpen = opened.has(i);
          return (
            <button key={i} type="button" onClick={(e) => (isOpen ? setCur(i) : open(i, e))} className="grid touch-manipulation justify-items-center gap-1.5 active:scale-95">
              <span className="relative block h-28 w-28">
                <span className="absolute inset-x-0 bottom-0 block h-[84px] overflow-hidden rounded-lg shadow-lg" style={{ background: body, filter: 'brightness(.9)' }}>
                  <span className="absolute left-1/2 top-0 h-full w-4 -translate-x-1/2" style={{ background: rib }} />
                </span>
                <motion.span className="absolute -inset-x-1.5 top-[18px] block h-9 rounded-md shadow-md" style={{ background: body }} animate={isOpen ? { y: -46, x: 16, rotate: -20, opacity: 0.9 } : { y: 0, x: 0, rotate: 0 }} transition={{ type: 'spring', damping: 12, stiffness: 160 }}>
                  <span className="absolute left-1/2 top-0 h-full w-4 -translate-x-1/2" style={{ background: rib }} />
                  <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl">🎀</span>
                </motion.span>
                {isOpen && (
                  <motion.span className="absolute left-1/2 top-2 -translate-x-1/2 text-2xl" initial={{ y: 10, opacity: 0 }} animate={{ y: -18, opacity: 1 }}>
                    ✨
                  </motion.span>
                )}
              </span>
              <span className="font-hand text-xl text-white/90">{isOpen ? '✓ ' : ''}{c.label}</span>
            </button>
          );
        })}
      </div>
      <Skip theme={theme} seen={opened.size > 0} label={act.button} onNext={onNext} />
      <BurstLayer bursts={bursts} colors={theme.hearts} />

      <AnimatePresence>
        {cur !== null && (
          <motion.div key="gift" className="absolute inset-0 z-30 grid place-items-center bg-black/60 px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <PhotoPop urls={photos} interval={3200} />
            <motion.div initial={{ scale: 0.85, y: 24 }} animate={{ scale: 1, y: 0 }} className="relative z-10 grid max-w-sm justify-items-center gap-3 rounded-[2rem] bg-[#fff3fa] p-7 text-center shadow-2xl">
              <p className="font-hand text-3xl" style={{ color: '#a23b72' }}>
                {act.cards[cur].label}
              </p>
              {act.cards[cur].lines.map((l, idx) => (
                <p key={`${idx}-${l}`} className="font-hand text-2xl leading-8" style={{ color: '#6b275a' }}>
                  {l}
                </p>
              ))}
              <button type="button" className="mt-2 rounded-full px-6 py-2.5 font-semibold active:scale-95" style={{ background: theme.accent, color: INK }} onClick={() => setCur(null)}>
                Ок
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** «Карточки»: рубашкой вверх, тап — переворот с текстом на обороте. */
function FlipAct({ act, theme, onNext }: EnvProps) {
  const [flipped, setFlipped] = useState<Set<number>>(() => new Set());
  const [bursts, add] = useBursts();
  const flip = (i: number, e: React.MouseEvent) => {
    if (!flipped.has(i)) {
      add(e.clientX, e.clientY);
      buzz(15);
    }
    setFlipped((s) => {
      const n = new Set(s);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });
  };
  const everSeen = flipped.size > 0;
  return (
    <motion.div className="absolute inset-0 z-10 grid content-center justify-items-center gap-6 px-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="text-center">
        <p className="font-hand text-4xl text-white">Переворачивай</p>
        <p className="mt-1 text-xs text-white/55">каждая карточка с секретом</p>
      </div>
      <div className={'grid w-full max-w-sm gap-3 ' + (act.cards.length === 1 ? 'grid-cols-1' : 'grid-cols-2')} style={{ perspective: 1000 }}>
        {act.cards.map((c, i) => {
          const on = flipped.has(i);
          return (
            <button key={i} type="button" onClick={(e) => flip(i, e)} className="relative h-[190px] touch-manipulation active:scale-[.97]">
              <motion.div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }} animate={{ rotateY: on ? 180 : 0 }} transition={{ duration: 0.6, type: 'spring', damping: 16, stiffness: 90 }}>
                <div className="absolute inset-0 grid place-items-center rounded-2xl p-3 shadow-xl" style={{ backfaceVisibility: 'hidden', background: `linear-gradient(145deg, ${theme.accent}, ${theme.accent2})` }}>
                  <div className="grid h-full w-full place-items-center rounded-xl border-2 border-dashed" style={{ borderColor: 'rgba(26,16,36,.35)', color: INK }}>
                    <span className="grid justify-items-center gap-1">
                      <span className="text-4xl">♥</span>
                      <span className="font-hand text-2xl">{c.label}</span>
                    </span>
                  </div>
                </div>
                <div className="absolute inset-0 grid place-items-center overflow-hidden rounded-2xl bg-[#fff3fa] p-4 text-center shadow-xl" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                  <div className="grid gap-1.5">
                    {c.lines.map((l, idx) => (
                      <p key={`${idx}-${l}`} className="font-hand text-[19px] leading-6" style={{ color: '#6b275a' }}>
                        {l}
                      </p>
                    ))}
                  </div>
                </div>
              </motion.div>
            </button>
          );
        })}
      </div>
      <Skip theme={theme} seen={everSeen} label={act.button} onNext={onNext} />
      <BurstLayer bursts={bursts} colors={theme.hearts} />
    </motion.div>
  );
}

/* ═════════════ КУПОНЫ (НЕЖНО-РОЗОВЫЙ / ФИОЛЕТОВЫЙ СТИЛЬ) ═════════════ */

type CouponProps = { act: Of<'coupons'>; theme: ThemeDef; me?: string; onNext: () => void; onRedeem: () => void };

export function CouponsAct(p: CouponProps) {
  return p.act.variant === 'scratch' ? <CouponsScratch {...p} /> : <CouponsTickets {...p} />;
}

/** Состояние «использовано» + уведомление партнёру. */
function useRedeem(act: Of<'coupons'>, me: string | undefined, onRedeem: () => void) {
  const [used, setUsed] = useState<Set<string>>(() => new Set(act.coupons.filter((c) => couponUsed(c.id)).map((c) => c.id)));
  const redeem = (c: Coupon) => {
    markCoupon(c.id);
    setUsed((s) => new Set(s).add(c.id));
    if (me) notifyPartner(me, `🎟 <b>Купон использован:</b> ${esc(`${c.emoji} ${c.title}`)}`);
    buzz([20, 30, 40]);
    onRedeem();
  };
  return [used, redeem] as const;
}

/** Две ступени, чтобы не потратить купон случайным тапом. */
function RedeemButton({ onRedeem }: { onRedeem: () => void }) {
  const [arm, setArm] = useState(false);
  useEffect(() => {
    if (!arm) return;
    const t = setTimeout(() => setArm(false), 2500);
    return () => clearTimeout(t);
  }, [arm]);
  return (
    <button
      type="button"
      onClick={() => {
        if (arm) {
          setArm(false);
          onRedeem();
        } else setArm(true);
      }}
      className="rounded-full px-4 py-2 text-xs font-semibold shadow-sm transition active:scale-95 sm:text-sm"
      style={{
        background: arm
          ? '#ffffff'
          : 'linear-gradient(135deg, #f9a8d4 0%, #d8b4fe 100%)',
        color: '#3b1245',
        boxShadow: arm ? '0 0 0 2px #d8b4fe' : '0 4px 14px rgba(216, 180, 254, 0.35)',
      }}
    >
      {arm ? 'Точно использовать?' : 'Использовать'}
    </button>
  );
}

function Stamp() {
  return (
    <motion.span
      className="inline-block rounded-md border-2 px-2 py-0.5 text-xs font-bold tracking-widest sm:text-sm"
      style={{ color: '#a21caf', borderColor: '#c026d3', background: 'rgba(250, 232, 255, 0.75)' }}
      initial={{ scale: 2.2, opacity: 0, rotate: -4 }}
      animate={{ scale: 1, opacity: 1, rotate: -8 }}
      transition={{ type: 'spring', damping: 11, stiffness: 260 }}
    >
      ИСПОЛЬЗОВАНО
    </motion.span>
  );
}

const NOTCH =
  'radial-gradient(circle 9px at 84px 0, #0000 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 9px at 84px 100%, #0000 98%, #000) bottom / 100% 51% no-repeat';

/** «Билетики»: список купонов с нежно-розово-фиолетовым оформлением и перфорацией. */
function CouponsTickets({ act, theme, me, onNext, onRedeem }: CouponProps) {
  const [used, redeem] = useRedeem(act, me, onRedeem);
  return (
    <motion.div className="absolute inset-0 z-10 flex flex-col items-center px-3.5 pt-[max(4.75rem,calc(env(safe-area-inset-top)+3.25rem))] sm:px-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <h1 className="text-center font-hand text-4xl text-white" style={{ textShadow: '0 0 22px rgba(249, 168, 212, 0.65)' }}>
        {act.title}
      </h1>
      {act.sub && <p className="mt-1 text-center text-xs text-pink-100/75 sm:text-sm">{act.sub}</p>}
      <div className="mt-4 grid min-h-0 w-full max-w-md flex-1 content-start gap-3 overflow-y-auto pb-4" style={{ WebkitOverflowScrolling: 'touch' }}>
        {act.coupons.map((c, i) => {
          const isUsed = used.has(c.id);
          return (
            <motion.div
              key={`ticket-${c.id}-${i}`}
              className="relative flex min-h-[96px] overflow-hidden rounded-2xl shadow-lg"
              style={{
                background: 'linear-gradient(145deg, #fff1f8 0%, #f3e8ff 100%)',
                WebkitMask: NOTCH,
                mask: NOTCH,
                opacity: isUsed ? 0.68 : 1,
              }}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: isUsed ? 0.68 : 1, x: 0 }}
              transition={{ delay: 0.08 + i * 0.1 }}
            >
              <div
                className="grid w-[84px] shrink-0 place-items-center text-4xl"
                style={{ background: 'linear-gradient(160deg, #fbcfe8 0%, #e9d5ff 100%)' }}
              >
                {c.emoji}
              </div>
              <div
                className="flex min-w-0 flex-1 flex-col justify-between gap-2 border-l-2 border-dashed p-3"
                style={{ borderColor: 'rgba(168, 85, 247, 0.3)' }}
              >
                <div>
                  <p className="font-semibold leading-tight" style={{ color: '#4c1d57' }}>
                    {c.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug" style={{ color: 'rgba(88, 28, 92, 0.8)' }}>
                    {c.desc}
                  </p>
                </div>
                <div>{isUsed ? <Stamp /> : <RedeemButton onRedeem={() => redeem(c)} />}</div>
              </div>
            </motion.div>
          );
        })}
      </div>
      <div className="pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2">
        <ActButton theme={theme} onClick={onNext}>
          {act.button || 'Дальше'}
        </ActButton>
      </div>
    </motion.div>
  );
}

const SW = 320;
const SH = 200;

function CouponFace({ c }: { c: Coupon }) {
  return (
    <div
      className="absolute inset-0 grid place-items-center rounded-2xl p-5 text-center shadow-xl ring-1 ring-pink-200/70"
      style={{ background: 'linear-gradient(145deg, #fff1f8 0%, #f3e8ff 100%)' }}
    >
      <div className="pointer-events-none absolute inset-2 rounded-xl border border-dashed border-purple-300/60" />
      <div className="relative grid justify-items-center gap-1.5">
        <span className="text-5xl drop-shadow-sm">{c.emoji}</span>
        <p className="font-hand text-3xl leading-8" style={{ color: '#86198f' }}>
          {c.title}
        </p>
        <p className="max-w-[240px] text-xs leading-snug" style={{ color: 'rgba(88, 28, 92, 0.82)' }}>
          {c.desc}
        </p>
      </div>
    </div>
  );
}

/** Нежно-розово-фиолетовое «защитное» покрытие, которое стирается пальцем. */
function ScratchCover({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const moves = useRef(0);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const g = ctx.createLinearGradient(0, 0, SW, SH);
    g.addColorStop(0, '#f5d0fe');
    g.addColorStop(0.5, '#fbcfe8');
    g.addColorStop(1, '#ddd6fe');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SW, SH);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(10, 10, SW - 20, SH - 20);
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let k = 0; k < 90; k++) ctx.fillRect(Math.random() * SW, Math.random() * SH, 2, 2);

    ctx.fillStyle = '#6b21a8';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Сотри, чтобы узнать ✨', SW / 2, SH / 2 + 7);
  }, []);

  const erase = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || gone) return;
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const r = cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * SW;
    const y = ((e.clientY - r.top) / r.height) * SH;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 25, 0, Math.PI * 2);
    ctx.fill();
    if (++moves.current % 6 !== 0) return;
    const data = ctx.getImageData(0, 0, SW, SH).data;
    let clear = 0;
    let total = 0;
    for (let py = 0; py < SH; py += 8)
      for (let px = 0; px < SW; px += 8) {
        total++;
        if (data[(py * SW + px) * 4 + 3] < 40) clear++;
      }
    if (clear / total > 0.5) {
      setGone(true);
      buzz(20);
      onDone();
    }
  };

  return (
    <motion.canvas
      ref={ref}
      width={SW}
      height={SH}
      className="absolute inset-0 h-full w-full touch-none rounded-2xl"
      animate={{ opacity: gone ? 0 : 1 }}
      style={{ pointerEvents: gone ? 'none' : 'auto' }}
      onPointerDown={(e) => {
        drawing.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        erase(e);
      }}
      onPointerMove={erase}
      onPointerUp={() => (drawing.current = false)}
      onPointerCancel={() => (drawing.current = false)}
    />
  );
}

/** «Стирашка»: купоны под нежно-розово-фиолетовым слоем, листаются стрелками. */
function CouponsScratch({ act, theme, me, onNext, onRedeem }: CouponProps) {
  const [used, redeem] = useRedeem(act, me, onRedeem);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set(act.coupons.filter((c) => couponUsed(c.id)).map((c) => c.id)));
  const c = act.coupons[idx];
  const open = revealed.has(c.id);
  const go = (d: number) => setIdx((v) => (v + d + act.coupons.length) % act.coupons.length);
  return (
    <motion.div className="absolute inset-0 z-10 grid content-center justify-items-center gap-5 px-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="text-center">
        <h1 className="font-hand text-4xl text-white" style={{ textShadow: '0 0 22px rgba(249, 168, 212, 0.65)' }}>
          {act.title}
        </h1>
        {act.sub && <p className="mt-1 text-xs text-pink-100/75 sm:text-sm">{act.sub}</p>}
      </div>

      <div className="relative aspect-[320/200] w-full max-w-[320px]">
        <CouponFace key={`face-${c.id}-${idx}`} c={c} />
        {!open && <ScratchCover key={`cover-${c.id}-${idx}`} onDone={() => setRevealed((s) => new Set(s).add(c.id))} />}
      </div>

      <div className="grid h-10 place-items-center">
        {!open ? (
          <p className="text-xs text-pink-100/60">води пальцем по карточке</p>
        ) : used.has(c.id) ? (
          <Stamp />
        ) : (
          <RedeemButton key={`redeem-${c.id}-${idx}`} onRedeem={() => redeem(c)} />
        )}
      </div>

      <div className="flex items-center gap-4">
        <button type="button" onClick={() => go(-1)} aria-label="Назад" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/25 active:scale-90">
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-1.5">
          {act.coupons.map((k, i) => (
            <span
              key={`dot-${k.id}-${i}`}
              className="h-1.5 rounded-full transition-all"
              style={{
                width: i === idx ? 18 : 6,
                background: i === idx ? '#f9a8d4' : revealed.has(k.id) ? 'rgba(249,168,212,.55)' : 'rgba(255,255,255,.25)',
              }}
            />
          ))}
        </div>
        <button type="button" onClick={() => go(1)} aria-label="Дальше" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/25 active:scale-90">
          <ChevronRight size={20} />
        </button>
      </div>

      <ActButton theme={theme} onClick={onNext} ghost={revealed.size === 0}>
        {revealed.size === 0 ? 'Пропустить' : act.button || 'Дальше'}
      </ActButton>
    </motion.div>
  );
}