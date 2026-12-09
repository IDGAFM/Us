'use client';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { FxKind } from '../lib/surprise';

export const FX_LIST: { id: FxKind; emoji: string; label: string; notify: string }[] = [
  { id: 'rain', emoji: '💗', label: 'Сердечки', notify: 'дождь из сердечек' },
  { id: 'balloons', emoji: '🎈', label: 'Шарики', notify: 'шарики-сердечки' },
  { id: 'petals', emoji: '🌹', label: 'Лепестки', notify: 'лепестки роз' },
  { id: 'butterflies', emoji: '🦋', label: 'Бабочки', notify: 'бабочки' },
  { id: 'fireflies', emoji: '✨', label: 'Светлячки', notify: 'светлячки' },
  { id: 'heartbeat', emoji: '💓', label: 'Пульс', notify: 'стук моего сердца' },
  { id: 'constellation', emoji: '💫', label: 'Созвездие', notify: 'сердце из звёзд' },
  { id: 'meteors', emoji: '🌠', label: 'Желание', notify: 'падающие звёзды, загадай желание' },
  { id: 'aurora', emoji: '🌌', label: 'Сияние', notify: 'северное сияние' },
  { id: 'lanterns', emoji: '🏮', label: 'Фонарики', notify: 'небесные фонарики' },
  { id: 'bubbles', emoji: '🫧', label: 'Пузырьки', notify: 'пузырьки с сердечками' },
  { id: 'stars', emoji: '⭐', label: 'Звездопад', notify: 'звездопад' },
  { id: 'confetti', emoji: '🎊', label: 'Конфетти', notify: 'конфетти' },
  { id: 'fireworks', emoji: '🎆', label: 'Фейерверк', notify: 'фейерверк из сердец' },
];

export const pickFx = (): FxKind => FX_LIST[Math.floor(Math.random() * FX_LIST.length)].id;
export const fxNotify = (k: FxKind) => FX_LIST.find((f) => f.id === k)?.notify || 'сюрприз';

const COLORS = ['#FF7A93', '#FFD58A', '#EADCFF', '#7CE0C3', '#8EC5FF', '#FFB3C7'];
const PINKS = ['#FF7A93', '#FF5C84', '#FFB3C7', '#FFD58A', '#EADCFF', '#C9A4FF'];
const HEART = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
const STAR = 'M12 2L14.76 9L22.27 9.46L16.47 14.25L18.35 21.54L12 17.5L5.65 21.54L7.53 14.25L1.73 9.46L9.24 9z';
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const css = (o: Record<string, string | number>) => o as CSSProperties;
const cnt = (n: number, loop?: boolean) => Math.max(3, Math.round(n * (loop ? 0.5 : 1)));
/** В режиме фона частицы сразу «в пути» (отрицательная задержка), в разовом эффекте появляются по очереди. */
const dl = (d: number, loop?: boolean) => (loop ? -rnd(0, d) : rnd(-d * 0.6, 1.2));

const CSS = `
.lf{position:fixed;inset:0;z-index:70;pointer-events:none;overflow:hidden;contain:strict}
.lf.in{position:absolute;z-index:0}
.lf.once{animation:lf-life var(--T) ease forwards}
.lf-dim{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 40%,rgba(10,5,30,.35),rgba(10,5,30,.7))}
.lf i{position:absolute;display:block;font-style:normal;will-change:transform}
.lf .lf-hit{pointer-events:auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
@keyframes lf-pop{0%{transform:scale(1);opacity:1}25%{transform:scale(1.25);opacity:1}100%{transform:scale(1.7);opacity:0}}
@keyframes lf-drop{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--px),var(--py)) scale(.2);opacity:0}}
@keyframes lf-ringpop{0%{transform:scale(.6);opacity:.9}100%{transform:scale(2.1);opacity:0}}
@keyframes lf-flick{0%,100%{transform:scale(1) translateY(0);opacity:.95}30%{transform:scale(1.12,.9) translateY(1px);opacity:.8}60%{transform:scale(.92,1.1) translateY(-1px);opacity:1}}
.lf b{position:relative;display:block;font-weight:400}
@keyframes lf-life{0%{opacity:0}8%{opacity:1}88%{opacity:1}100%{opacity:0}}
@keyframes lf-rise{0%{transform:translate3d(0,0,0);opacity:0}8%{opacity:var(--o,1)}85%{opacity:var(--o,1)}100%{transform:translate3d(var(--dx,0),-125vh,0);opacity:0}}
@keyframes lf-fall{0%{transform:translate3d(0,0,0) rotate(0);opacity:0}8%{opacity:var(--o,1)}88%{opacity:var(--o,1)}100%{transform:translate3d(var(--dx,0),118vh,0) rotate(var(--rot,180deg));opacity:0}}
@keyframes lf-sway{from{transform:translateX(calc(var(--sw,14px)*-1))}to{transform:translateX(var(--sw,14px))}}
@keyframes lf-swing{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}
@keyframes lf-tumble{from{transform:rotateX(0) rotateY(0)}to{transform:rotateX(540deg) rotateY(380deg)}}
@keyframes lf-twinkle{0%,100%{opacity:.15;transform:scale(.6)}50%{opacity:1;transform:scale(1)}}
@keyframes lf-drift{0%,100%{transform:translate(0,0)}33%{transform:translate(var(--x1),var(--y1))}66%{transform:translate(var(--x2),var(--y2))}}
@keyframes lf-glow{0%,100%{opacity:.08}50%{opacity:1}}
@keyframes lf-fly{0%{transform:translate(-18vw,var(--y0))}25%{transform:translate(24vw,var(--y1))}50%{transform:translate(52vw,var(--y2))}75%{transform:translate(80vw,var(--y1))}100%{transform:translate(118vw,var(--y0))}}
@keyframes lf-bob{from{transform:translateY(-14px) rotate(-6deg)}to{transform:translateY(14px) rotate(6deg)}}
@keyframes lf-flap{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.2)}}
@keyframes lf-beat{0%,100%{transform:scale(1)}14%{transform:scale(1.18)}28%{transform:scale(1)}42%{transform:scale(1.11)}70%{transform:scale(1)}}
@keyframes lf-ring{0%{transform:scale(.7);opacity:.75}100%{transform:scale(3.4);opacity:0}}
@keyframes lf-ecg{0%{stroke-dashoffset:1;opacity:1}55%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}
@keyframes lf-seg{0%{stroke-dashoffset:1;opacity:0}3%{opacity:.9}8%{stroke-dashoffset:0}80%{stroke-dashoffset:0;opacity:.9}100%{stroke-dashoffset:0;opacity:0}}
@keyframes lf-star{0%{opacity:0;transform:scale(0)}4%{opacity:1;transform:scale(1.7)}8%{transform:scale(1)}80%{opacity:1}100%{opacity:0}}
@keyframes lf-shoot{0%{transform:translateX(0);opacity:0}3%{opacity:1}22%{transform:translateX(75vw);opacity:0}100%{transform:translateX(75vw);opacity:0}}
@keyframes lf-aur{0%{transform:translateX(-12%) rotate(-8deg) scaleY(.8);opacity:.3}100%{transform:translateX(12%) rotate(8deg) scaleY(1.3);opacity:.8}}
@keyframes lf-burst{0%{transform:translate(0,0) scale(.5);opacity:0}2%{opacity:1}16%{transform:translate(var(--dx),var(--dy)) scale(1);opacity:1}32%{transform:translate(var(--dx),calc(var(--dy) + 60px)) scale(.4);opacity:0}100%{transform:translate(var(--dx),calc(var(--dy) + 60px)) scale(.4);opacity:0}}
@keyframes lf-flip{from{transform:rotateX(0)}to{transform:rotateX(720deg)}}
@keyframes lf-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
@keyframes lf-float{0%{transform:translate3d(0,0,0) scale(.2) rotate(var(--r0,0deg));opacity:0}10%{transform:translate3d(calc(var(--dx,0px)*.1),-13vh,0) scale(1.14) rotate(calc(var(--r0,0deg)*.6));opacity:var(--o,1)}18%{transform:translate3d(calc(var(--dx,0px)*.18),-23vh,0) scale(1) rotate(calc(var(--r0,0deg)*.3))}85%{opacity:var(--o,1)}100%{transform:translate3d(var(--dx,0px),-125vh,0) scale(.85) rotate(var(--r1,0deg));opacity:0}}
@keyframes lf-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
@keyframes lf-curtain{0%{transform:skewX(-16deg) scaleY(.65);opacity:.15}100%{transform:skewX(16deg) scaleY(1.2);opacity:.7}}
@keyframes lf-flash{0%{transform:scale(.3);opacity:0}2%{opacity:.95}10%{transform:scale(3.4);opacity:0}100%{transform:scale(3.4);opacity:0}}
@keyframes lf-rocket{0%{transform:translateY(var(--ry));opacity:0}3%{opacity:1}15%{transform:translateY(0);opacity:1}16%{transform:translateY(0);opacity:0}100%{transform:translateY(0);opacity:0}}
@media (prefers-reduced-motion:reduce){.lf *{animation:none!important}}
`;

interface P {
  loop?: boolean;
  onDone?: () => void;
}

function Shell({ loop, onDone, ms = 9500, dim, children }: P & { ms?: number; dim?: boolean; children: ReactNode }) {
  const rm = useReducedMotion();
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    if (loop) return;
    const t = setTimeout(() => cb.current?.(), ms);
    return () => clearTimeout(t);
  }, [loop, ms]);
  if (rm) return null;
  return (
    <div className={`lf ${loop ? 'in' : 'once'}`} style={css({ '--T': `${ms}ms` })} aria-hidden>
      <style>{CSS}</style>
      {dim && !loop && <div className="lf-dim" />}
      {children}
    </div>
  );
}

/** Частица, которая поднимается или падает и покачивается. */
function Mover({ kind, x, d, w, dx = 0, o = 1, sw = 14, sd = 3, rot = 180, children }: { kind: 'rise' | 'fall'; x: number; d: number; w: number; dx?: number; o?: number; sw?: number; sd?: number; rot?: number; children: ReactNode }) {
  return (
    <i style={css({ left: `${x}%`, [kind === 'rise' ? 'bottom' : 'top']: kind === 'rise' ? -100 : -40, '--dx': `${dx}px`, '--o': o, '--rot': `${rot}deg`, animation: `lf-${kind} ${d}s linear ${w}s infinite` })}>
      <b style={css({ '--sw': `${sw}px`, animation: `lf-sway ${sd}s ease-in-out ${w}s infinite alternate` })}>{children}</b>
    </i>
  );
}

/** Сердце с объёмом: подсветка сверху-слева, затемнённый край, блик. Рисуется внутри <svg viewBox="0 0 24 24">. */
function HeartShape({ fill }: { fill: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <>
      <defs>
        <radialGradient id={`${id}h`} cx="32%" cy="26%" r="78%">
          <stop offset="0" stopColor="#fff" stopOpacity=".8" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".14" />
          <stop offset=".62" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#3a0020" stopOpacity=".5" />
        </radialGradient>
      </defs>
      <path d={HEART} fill={fill} />
      <path d={HEART} fill={`url(#${id}h)`} />
      <ellipse cx="7.4" cy="7.6" rx="2.4" ry="1.25" transform="rotate(-38 7.4 7.6)" fill="#fff" fillOpacity=".75" />
      <circle cx="10.6" cy="5.6" r=".55" fill="#fff" fillOpacity=".7" />
    </>
  );
}

const Heart = ({ size, fill, glow }: { size: number; fill: string; glow?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: 'visible', filter: glow ? `drop-shadow(0 0 ${size / 4}px ${fill}cc) drop-shadow(0 ${size / 12}px ${size / 8}px rgba(60,0,40,.35))` : undefined }}>
    <HeartShape fill={fill} />
  </svg>
);

const Star = ({ size, glow = '#FFD58A' }: { size: number; glow?: string }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: 'visible', filter: `drop-shadow(0 0 ${size / 3}px ${glow}) drop-shadow(0 0 ${size}px ${glow}88)` }}>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF6D6" />
          <stop offset=".5" stopColor="#FFD58A" />
          <stop offset="1" stopColor="#FF9F6B" />
        </linearGradient>
      </defs>
      <path d={STAR} fill={`url(#${id}s)`} stroke="#FFE9B0" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 2L14.76 9L12 12.8z" fill="#fff" fillOpacity=".45" />
    </svg>
  );
};

/* ───── 1. Сердечки: слои глубины, объём, пружинистое появление, лёгкое покачивание и «биение» ───── */
function Hearts({ loop, onDone }: P) {
  const items = useMemo(
    () =>
      Array.from({ length: cnt(32, loop) }, (_, i) => {
        const z = Math.random(); // 0 — далеко, 1 — близко
        const d = rnd(8, 13) - z * 3.5;
        return { x: rnd(2, 96), z, s: 14 + z * z * 46, d, w: dl(d, loop), dx: rnd(-70, 70), c: PINKS[i % PINKS.length], r0: rnd(-28, 28), r1: rnd(-45, 45), beat: rnd(1.1, 1.8), sd: rnd(2, 4), sw: 8 + z * 16 };
      }).sort((p, q) => p.z - q.z),
    [loop],
  );
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((h, i) => {
        const far = h.z < 0.3;
        return (
          <i key={i} style={css({ left: `${h.x}%`, bottom: -100, '--dx': `${h.dx}px`, '--o': loop ? 0.35 : 0.5 + h.z * 0.5, '--r0': `${h.r0}deg`, '--r1': `${h.r1}deg`, animation: `lf-float ${h.d}s linear ${h.w}s infinite` })}>
            <b style={css({ '--sw': `${h.sw}px`, animation: `lf-sway ${h.sd}s ease-in-out ${h.w}s infinite alternate` })}>
              <span style={{ display: 'block', filter: far ? `blur(${(1 - h.z / 0.3) * 1.8}px)` : undefined, animation: `lf-beat ${h.beat}s ease-in-out ${h.w}s infinite` }}>
                <Heart size={h.s} fill={h.c} glow={!far} />
              </span>
            </b>
          </i>
        );
      })}
    </Shell>
  );
}

/* ───── 2. Шарики-сердечки на ниточках ───── */
function Balloons({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(16, loop) }, (_, i) => { const d = rnd(9, 15); return { x: rnd(2, 92), s: rnd(34, 64), d, w: dl(d, loop), c: PINKS[i % PINKS.length], sd: rnd(2.2, 4), dx: rnd(-30, 30) }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((b, i) => (
        <Mover key={i} kind="rise" x={b.x} d={b.d} w={b.w} dx={b.dx} o={loop ? 0.45 : 1} sw={10} sd={b.sd}>
          <svg width={b.s} height={b.s * 2.4} viewBox="0 0 24 58" style={{ overflow: 'visible', transformOrigin: '50% 100%', filter: `drop-shadow(0 0 ${b.s / 5}px ${b.c}88) drop-shadow(0 ${b.s / 14}px ${b.s / 10}px rgba(60,0,40,.3))`, animation: `lf-swing ${b.sd}s ease-in-out ${b.w}s infinite alternate` }}>
            <HeartShape fill={b.c} />
            <path d="M10.5 21.2h3l-1.5 2.6z" fill={b.c} />
            <path d="M12 24c-4 7 4 14 0 22s-2 11 0 12" stroke="#fff" strokeOpacity=".55" strokeWidth=".6" fill="none" />
          </svg>
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 3. Лепестки роз, кувыркаются в 3D ───── */
function Petals({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(34, loop) }, (_, i) => { const d = rnd(6, 11); return { x: rnd(0, 98), s: rnd(14, 28), d, w: dl(d, loop), tum: rnd(3, 6), dx: rnd(-120, 120), sd: rnd(2, 3.5), rot: rnd(-200, 200), c: ['#FF5C84', '#E0446E', '#FF8FAB', '#C9304F'][i % 4] }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((p, i) => (
        <Mover key={i} kind="fall" x={p.x} d={p.d} w={p.w} dx={p.dx} o={loop ? 0.5 : 0.95} sw={30} sd={p.sd} rot={p.rot}>
          <span style={{ display: 'block', perspective: 400 }}>
            <span style={{ display: 'block', width: p.s, height: p.s * 1.25, background: `radial-gradient(circle at 30% 25%, #fff6, ${p.c} 55%, ${p.c}cc)`, borderRadius: '70% 0 70% 0', boxShadow: `inset -2px -3px 6px rgba(70,0,30,.35), inset 1px 1px 3px #fff5, 0 0 8px ${p.c}66`, filter: i % 5 === 0 ? 'blur(1.2px)' : undefined, animation: `lf-tumble ${p.tum}s linear ${p.w}s infinite` }} />
          </span>
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 4. Светлячки ───── */
function Fireflies({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(34, loop) }, (_, i) => ({ x: rnd(2, 96), y: rnd(6, 94), s: rnd(4, 9), d: rnd(9, 18), g: rnd(2, 4.5), w: rnd(-12, 0), c: ['#FFD58A', '#FF9FB8', '#FFF1C9', '#B8A4FF'][i % 4], x1: rnd(-90, 90), y1: rnd(-90, 90), x2: rnd(-90, 90), y2: rnd(-90, 90) })), [loop]);
  return (
    <Shell loop={loop} onDone={onDone} dim>
      {items.map((f, i) => (
        <i key={i} style={css({ left: `${f.x}%`, top: `${f.y}%`, '--x1': `${f.x1}px`, '--y1': `${f.y1}px`, '--x2': `${f.x2}px`, '--y2': `${f.y2}px`, animation: `lf-drift ${f.d}s ease-in-out ${f.w}s infinite` })}>
          <b style={{ width: f.s, height: f.s, borderRadius: '50%', background: f.c, boxShadow: `0 0 ${f.s * 2.5}px ${f.s * 0.9}px ${f.c}aa`, animation: `lf-glow ${f.g}s ease-in-out ${f.w}s infinite` }} />
        </i>
      ))}
    </Shell>
  );
}

/* ───── 5. Северное сияние ───── */
function Aurora({ loop, onDone }: P) {
  const bands = useMemo(() => [['#FF7AB8', 8, 7], ['#8E6BFF', 22, 9], ['#4FF3D0', 38, 11], ['#FFD58A', 52, 8]].map(([c, t, d]) => ({ c: c as string, t: t as number, d: d as number })), []);
  const sparks = useMemo(() => Array.from({ length: cnt(40, loop) }, () => ({ x: rnd(0, 100), y: rnd(0, 70), s: rnd(1, 3), d: rnd(2, 5), w: rnd(-5, 0) })), [loop]);
  const curtains = useMemo(() => Array.from({ length: cnt(9, loop) }, (_, i) => ({ x: rnd(-4, 92), w: rnd(8, 18), t: rnd(2, 22), h: rnd(38, 62), d: rnd(5, 9), dl: rnd(-8, 0), c: ['#4FF3D0', '#8E6BFF', '#FF7AB8', '#7CE0C3'][i % 4] })), [loop]);
  return (
    <Shell loop={loop} onDone={onDone} dim>
      {curtains.map((c, i) => (
        <i key={`c${i}`} style={{ left: `${c.x}%`, top: `${c.t}%`, width: `${c.w}vw`, height: `${c.h}%`, background: `linear-gradient(to top, transparent, ${c.c} 45%, ${c.c}55 75%, transparent)`, filter: 'blur(14px)', mixBlendMode: 'screen', transformOrigin: '50% 100%', animation: `lf-curtain ${c.d}s ease-in-out ${c.dl}s infinite alternate` }} />
      ))}
      {bands.map((b, i) => (
        <i key={i} style={{ left: '-10%', top: `${b.t}%`, width: '120%', height: '44%', background: `radial-gradient(closest-side, ${b.c}, transparent)`, filter: 'blur(26px)', mixBlendMode: 'screen', animation: `lf-aur ${b.d}s ease-in-out ${-i * 2}s infinite alternate` }} />
      ))}
      {sparks.map((s, i) => (
        <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, borderRadius: '50%', background: '#fff', animation: `lf-twinkle ${s.d}s ease-in-out ${s.w}s infinite` }} />
      ))}
    </Shell>
  );
}

/* ───── 6. Небесные фонарики ───── */
/** Объёмный бумажный фонарик: цилиндрическая шейдинг-заливка, рёбра каркаса, светящееся отверстие с язычком пламени, сердце просвечивает сквозь бумагу. */
function Lantern({ s, pal, tilt, flick }: { s: number; pal: string[]; tilt: number; flick: number }) {
  const id = useId().replace(/:/g, '');
  const [mid, light, dark] = pal;
  return (
    <svg width={s} height={s * 1.35} viewBox="0 0 40 54" style={{ overflow: 'visible', transformOrigin: '50% 30%', transform: `rotate(${tilt}deg)`, filter: `drop-shadow(0 0 ${s / 2.2}px ${mid}cc) drop-shadow(0 ${s / 12}px ${s / 8}px rgba(40,10,30,.45))` }}>
      <defs>
        <linearGradient id={`${id}b`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={dark} />
          <stop offset=".22" stopColor={mid} />
          <stop offset=".5" stopColor={light} />
          <stop offset=".78" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <radialGradient id={`${id}g`} cx="50%" cy="100%" r="85%">
          <stop offset="0" stopColor="#fffbe0" stopOpacity=".95" />
          <stop offset=".45" stopColor="#ffe08a" stopOpacity=".5" />
          <stop offset="1" stopColor={mid} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}o`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".5" stopColor="#ffe9a8" />
          <stop offset="1" stopColor="#ff9f4a" />
        </radialGradient>
        <linearGradient id={`${id}t`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={dark} />
          <stop offset=".5" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      {/* ореол */}
      <ellipse cx="20" cy="30" rx="26" ry="30" fill={mid} fillOpacity=".12" />
      {/* корпус */}
      <path d="M9 7C3 18 2 33 6 45H34C38 33 37 18 31 7Z" fill={`url(#${id}b)`} />
      {/* свет изнутри */}
      <path d="M9 7C3 18 2 33 6 45H34C38 33 37 18 31 7Z" fill={`url(#${id}g)`} />
      {/* рёбра каркаса */}
      <path d="M14.5 7C10 18 9 33 11.5 45M20 7V45M25.5 7C30 18 31 33 28.5 45" stroke={dark} strokeOpacity=".28" strokeWidth=".6" fill="none" />
      <path d="M5.2 25C14 27.2 26 27.2 34.8 25" stroke={dark} strokeOpacity=".18" strokeWidth=".5" fill="none" />
      {/* сердце, просвечивающее сквозь бумагу */}
      <g transform="translate(12.5 17.5) scale(.62)">
        <path d={HEART} fill="#d4264f" fillOpacity=".55" />
        <path d={HEART} fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth=".7" />
      </g>
      {/* блик слева */}
      <path d="M9.5 9C6 19 5.5 31 8 42" stroke="#fff" strokeOpacity=".4" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      {/* верхний обод */}
      <ellipse cx="20" cy="7" rx="11.2" ry="2.6" fill={`url(#${id}t)`} />
      <ellipse cx="20" cy="6.6" rx="8.6" ry="1.5" fill="#fff" fillOpacity=".22" />
      {/* нижнее светящееся отверстие */}
      <ellipse cx="20" cy="45" rx="14.2" ry="3.5" fill={dark} />
      <ellipse cx="20" cy="44.7" rx="12" ry="2.7" fill={`url(#${id}o)`} />
      <g style={{ transformOrigin: '20px 46px', animation: `lf-flick ${flick}s ease-in-out infinite` }}>
        <path d="M20 37C23 41.5 22.4 45 20 46.5C17.6 45 17 41.5 20 37Z" fill="#fff4c2" />
        <path d="M20 40.5C21.4 43 21.2 45 20 45.8C18.8 45 18.6 43 20 40.5Z" fill="#ffb347" />
      </g>
    </svg>
  );
}

const LANTERN_PALS = [
  ['#FFA94D', '#FFE2A0', '#B8431F'],
  ['#FF8A7A', '#FFD3C2', '#A8324A'],
  ['#FFC15E', '#FFF1C4', '#B5611F'],
];

function Lanterns({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(14, loop) }, (_, i) => { const d = rnd(14, 22); return { x: rnd(3, 92), s: rnd(30, 58), d, w: dl(d, loop), pal: LANTERN_PALS[i % LANTERN_PALS.length], tilt: rnd(-6, 6), flick: rnd(0.9, 1.7), dx: rnd(-50, 50), sd: rnd(3, 5) }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone} dim>
      {items.map((l, i) => (
        <Mover key={i} kind="rise" x={l.x} d={l.d} w={l.w} dx={l.dx} o={loop ? 0.6 : 1} sw={12} sd={l.sd}>
          <Lantern s={l.s} pal={l.pal} tilt={l.tilt} flick={l.flick} />
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 7. Бабочки: градиентные крылья с прожилками, нижняя пара, полёт с покачиванием ───── */
function Butterfly({ s: sz, c, f }: { s: number; c: string[]; f: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={sz} height={sz * 0.75} viewBox="0 0 40 30" style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor={c[0]} stopOpacity=".45" />
          <stop offset="1" stopColor={c[0]} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}w`} cx="50%" cy="85%" r="95%">
          <stop offset="0" stopColor={c[1]} />
          <stop offset=".55" stopColor={c[0]} />
          <stop offset="1" stopColor={c[0]} stopOpacity=".7" />
        </radialGradient>
      </defs>
      <ellipse cx="20" cy="15" rx="26" ry="20" fill={`url(#${id}glow)`} />
      <g style={{ transformOrigin: '20px 15px', animation: `lf-flap ${f}s ease-in-out infinite` }}>
        <path d="M20 15C14 1 1 1 3 12c1 8 9 12 17 4z" fill={`url(#${id}w)`} stroke="#fff" strokeOpacity=".35" strokeWidth=".5" />
        <path d="M20 15C26 1 39 1 37 12c-1 8-9 12-17 4z" fill={`url(#${id}w)`} stroke="#fff" strokeOpacity=".35" strokeWidth=".5" />
        <path d="M20 16C14 17 6 19 8 26c4 3 10-3 12-9z" fill={`url(#${id}w)`} fillOpacity=".9" />
        <path d="M20 16C26 17 34 19 32 26c-4 3-10-3-12-9z" fill={`url(#${id}w)`} fillOpacity=".9" />
        <path d="M20 15L7 6M20 15L5 13M20 15L9 22M20 15L33 6M20 15L35 13M20 15L31 22" stroke="#fff" strokeOpacity=".3" strokeWidth=".4" fill="none" />
        <circle cx="10" cy="9" r="2.4" fill="#fff" fillOpacity=".55" />
        <circle cx="30" cy="9" r="2.4" fill="#fff" fillOpacity=".55" />
        <circle cx="10" cy="9" r="1.1" fill={c[1]} />
        <circle cx="30" cy="9" r="1.1" fill={c[1]} />
      </g>
      <rect x="19" y="8" width="2" height="15" rx="1" fill="#2a1a3f" />
      <path d="M20 8c-1-3-3-5-5-5.5M20 8c1-3 3-5 5-5.5" stroke="#2a1a3f" strokeWidth=".7" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Butterflies({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(11, loop) }, (_, i) => { const d = rnd(11, 18); return { d, w: dl(d, loop), y0: `${rnd(10, 80)}vh`, y1: `${rnd(5, 85)}vh`, y2: `${rnd(5, 85)}vh`, s: rnd(30, 58), c: [['#FF7A93', '#FFD58A'], ['#B8A4FF', '#FF9FDC'], ['#8EC5FF', '#EADCFF'], ['#FFD58A', '#FF7A93']][i % 4], f: rnd(0.28, 0.45), bob: rnd(1.5, 2.6) }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone} ms={12000}>
      {items.map((b, i) => (
        <i key={i} style={css({ left: 0, top: 0, '--y0': b.y0, '--y1': b.y1, '--y2': b.y2, opacity: loop ? 0.6 : 1, animation: `lf-fly ${b.d}s ease-in-out ${b.w}s infinite` })}>
          <b style={{ animation: `lf-bob ${b.bob}s ease-in-out infinite alternate` }}>
            <Butterfly s={b.s} c={b.c} f={b.f} />
          </b>
        </i>
      ))}
    </Shell>
  );
}

/* ───── 8. Пульс: сердце бьётся, расходятся сердечные волны, бежит кардиограмма ───── */
function Heartbeat({ loop, onDone }: P) {
  const size = loop ? 'min(38vw,160px)' : 'min(52vw,240px)';
  return (
    <Shell loop={loop} onDone={onDone} ms={9000} dim>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', opacity: loop ? 0.45 : 1 }}>
        <svg viewBox="0 0 400 80" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, right: 0, top: '50%', width: '100%', height: 80, transform: 'translateY(-50%)' }}>
          <path d="M0 40H110L124 40 134 12 148 68 160 26 168 40H400" pathLength={1} fill="none" stroke="#FF7A93" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" style={{ animation: 'lf-ecg 1.6s linear infinite', filter: 'drop-shadow(0 0 6px #FF7A93)' }} />
        </svg>
        {[0, 0.55, 1.1].map((w) => (
          <svg key={w} viewBox="0 0 24 24" style={{ position: 'absolute', width: size, animation: `lf-ring 1.65s ease-out ${w}s infinite` }}>
            <path d={HEART} fill="none" stroke="#FF9FB8" strokeWidth=".35" />
          </svg>
        ))}
        <svg viewBox="0 0 24 24" style={{ position: 'relative', width: size, filter: 'drop-shadow(0 0 28px #FF5C84)', animation: 'lf-beat 1.65s ease-in-out infinite' }}>
          <defs>
            <radialGradient id="lfhb" cx="35%" cy="30%" r="80%">
              <stop offset="0" stopColor="#FFB3C7" />
              <stop offset=".6" stopColor="#FF5C84" />
              <stop offset="1" stopColor="#C9304F" />
            </radialGradient>
          </defs>
          <path d={HEART} fill="url(#lfhb)" />
        </svg>
      </div>
    </Shell>
  );
}

/* ───── 9. Созвездие: сердце вычерчивается звёздами ───── */
const CONST = Array.from({ length: 25 }, (_, i) => {
  const t = (Math.PI * 2 * i) / 24;
  const x = 16 * Math.sin(t) ** 3;
  const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
  return { x: 50 + x * 2.4, y: 44 + y * 2.4 };
});
function Constellation({ loop, onDone }: P) {
  const bg = useMemo(() => Array.from({ length: cnt(36, loop) }, () => ({ x: rnd(0, 100), y: rnd(0, 100), s: rnd(1, 3), d: rnd(2, 5), w: rnd(-5, 0) })), [loop]);
  const T = 9;
  return (
    <Shell loop={loop} onDone={onDone} ms={10500} dim>
      {bg.map((s, i) => (
        <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, borderRadius: '50%', background: '#fff', animation: `lf-twinkle ${s.d}s ease-in-out ${s.w}s infinite` }} />
      ))}
      <svg viewBox="0 0 100 100" style={{ position: 'absolute', left: '50%', top: '50%', width: 'min(92vw,62vh)', transform: 'translate(-50%,-50%)', opacity: loop ? 0.5 : 1, overflow: 'visible' }}>
        {CONST.slice(0, -1).map((p, i) => (
          <line key={`l${i}`} x1={p.x} y1={p.y} x2={CONST[i + 1].x} y2={CONST[i + 1].y} pathLength={1} stroke="#FFD58A" strokeOpacity=".8" strokeWidth=".35" strokeDasharray="1" style={{ animation: `lf-seg ${T}s ease-out ${i * 0.17}s infinite`, opacity: 0 }} />
        ))}
        {CONST.map((p, i) => (
          <g key={`s${i}`} style={{ transformOrigin: `${p.x}px ${p.y}px`, transformBox: 'view-box' as never, animation: `lf-star ${T}s ease-out ${i * 0.17}s infinite`, opacity: 0 }}>
            <circle cx={p.x} cy={p.y} r="1.1" fill="#fff" />
            <circle cx={p.x} cy={p.y} r="2.6" fill="#FFD58A" fillOpacity=".25" />
          </g>
        ))}
      </svg>
    </Shell>
  );
}

/* ───── 10. Падающие звёзды: загадай желание ───── */
function Meteors({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(10, loop) }, (_, i) => ({ x: rnd(-5, 60), y: rnd(0, 45), a: rnd(18, 34), len: rnd(90, 170), d: rnd(3.5, 7), w: loop ? -rnd(0, 6) : rnd(0, 5), c: ['#fff', '#FFD58A', '#FFB3C7', '#CFE4FF'][i % 4] })), [loop]);
  const bg = useMemo(() => Array.from({ length: cnt(40, loop) }, () => ({ x: rnd(0, 100), y: rnd(0, 100), s: rnd(1, 2.6), d: rnd(2, 5), w: rnd(-5, 0) })), [loop]);
  return (
    <Shell loop={loop} onDone={onDone} dim>
      {bg.map((s, i) => (
        <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, borderRadius: '50%', background: '#fff', animation: `lf-twinkle ${s.d}s ease-in-out ${s.w}s infinite` }} />
      ))}
      {items.map((m, i) => (
        <i key={i} style={{ left: `${m.x}%`, top: `${m.y}%`, transform: `rotate(${m.a}deg)` }}>
          <b style={{ width: m.len, height: 3, borderRadius: 3, background: `linear-gradient(90deg, transparent, ${m.c}66 60%, ${m.c})`, boxShadow: `0 0 10px 2px ${m.c}88`, animation: `lf-shoot ${m.d}s ease-in ${m.w}s infinite` }}>
            <span style={{ position: 'absolute', right: -3, top: '50%', width: 7, height: 7, marginTop: -3.5, borderRadius: '50%', background: '#fff', boxShadow: `0 0 8px 3px ${m.c}, 0 0 24px 7px ${m.c}88` }} />
          </b>
        </i>
      ))}
    </Shell>
  );
}

/* ───── 11. Пузырьки с сердечками ───── */
/** Пузырёк: по тапу лопается — плёнка расширяется и тает, расходится кольцо и разлетаются брызги (из сердечного пузыря вылетает сердечко). */
function Bubble({ s, c, heart, interactive }: { s: number; c: string; heart: boolean; interactive: boolean }) {
  const [popped, setPopped] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!popped) return;
    const t = setTimeout(() => setGone(true), 750);
    return () => clearTimeout(t);
  }, [popped]);
  const drops = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 10 + rnd(-0.3, 0.3);
        const r = s * rnd(0.6, 1.1);
        return { px: Math.cos(a) * r, py: Math.sin(a) * r + 8, sz: rnd(2, 5) };
      }),
    [s],
  );
  if (gone) return null;
  const pop = () => {
    if (popped) return;
    try { navigator.vibrate?.(10); } catch {}
    setPopped(true);
  };
  const sphere: CSSProperties = {
    display: 'grid', placeItems: 'center', width: s, height: s, borderRadius: '50%',
    background: `radial-gradient(circle at 30% 28%, #fffd 0, #fff2 22%, transparent 40%), radial-gradient(circle at 60% 70%, ${c}55, transparent 60%), radial-gradient(circle, transparent 55%, ${c}66 100%)`,
    boxShadow: `inset 0 0 ${s / 4}px #fff6, 0 0 ${s / 3}px ${c}55`, fontSize: s * 0.38, color: '#FF5C84',
  };
  return (
    <span
      className={interactive && !popped ? 'lf-hit' : undefined}
      onPointerDown={interactive ? pop : undefined}
      style={{ display: 'block', position: 'relative', padding: 6, margin: -6 }}
    >
      <span style={popped ? { ...sphere, animation: 'lf-pop .28s ease-out forwards' } : sphere}>{heart && !popped ? '♥' : ''}</span>
      {popped && (
        <>
          <span style={{ position: 'absolute', inset: 6, borderRadius: '50%', border: `2px solid ${c}`, boxShadow: `0 0 8px ${c}`, animation: 'lf-ringpop .45s ease-out forwards' }} />
          {drops.map((d, k) => (
            <span key={k} style={css({ position: 'absolute', left: '50%', top: '50%', width: d.sz, height: d.sz, marginLeft: -d.sz / 2, marginTop: -d.sz / 2, borderRadius: '50%', background: `radial-gradient(circle at 35% 30%, #fff, ${c})`, '--px': `${d.px}px`, '--py': `${d.py}px`, animation: 'lf-drop .6s cubic-bezier(.2,.7,.3,1) forwards' })} />
          ))}
          {heart && (
            <span style={css({ position: 'absolute', left: '50%', top: '50%', marginLeft: -s * 0.2, marginTop: -s * 0.25, fontSize: s * 0.4, lineHeight: 1, color: '#FF5C84', '--px': '0px', '--py': `${-s * 1.1}px`, animation: 'lf-drop .75s ease-out forwards' })}>♥</span>
          )}
        </>
      )}
    </span>
  );
}

function Bubbles({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(24, loop) }, (_, i) => { const d = rnd(8, 15); return { x: rnd(2, 94), s: rnd(26, 72), d, w: dl(d, loop), heart: i % 3 === 0, dx: rnd(-40, 40), sd: rnd(2.5, 4.5), c: ['#FF9FDC', '#9FD4FF', '#FFE29F'][i % 3] }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((b, i) => (
        <Mover key={i} kind="rise" x={b.x} d={b.d} w={b.w} dx={b.dx} o={loop ? 0.55 : 1} sw={18} sd={b.sd}>
          <Bubble s={b.s} c={b.c} heart={b.heart} interactive={!loop} />
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 12. Звездопад ───── */
function Stars({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(30, loop) }, (_, i) => { const d = rnd(3.8, 6.5); return { x: rnd(0, 100), s: rnd(14, 34), d, w: dl(d, loop), dx: rnd(-60, 60), spin: rnd(3, 7), sd: rnd(1.5, 3), glow: ['#FFD58A', '#FFB3C7', '#CFE4FF'][i % 3] }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((s, i) => (
        <Mover key={i} kind="fall" x={s.x} d={s.d} w={s.w} dx={s.dx} o={loop ? 0.5 : 1} sw={8} sd={s.sd}>
          <span style={{ display: 'block', animation: `lf-spin ${s.spin}s linear infinite` }}>
            <Star size={s.s} glow={s.glow} />
          </span>
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 13. Конфетти (с 3D-переворотами) ───── */
function Confetti({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(60, loop) }, (_, i) => { const d = rnd(3.5, 6); return { x: rnd(0, 100), w: rnd(6, 12), h: rnd(10, 18), d, dl: dl(d, loop), dx: rnd(-90, 90), rot: rnd(360, 900) * (i % 2 ? 1 : -1), sd: rnd(1, 2), flip: rnd(0.8, 1.8), c: COLORS[i % COLORS.length], round: i % 4 === 0 }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((p, i) => (
        <Mover key={i} kind="fall" x={p.x} d={p.d} w={p.dl} dx={p.dx} o={loop ? 0.6 : 1} sw={10} sd={p.sd} rot={p.rot}>
          <span style={{ display: 'block', perspective: 300 }}>
            <span style={{ display: 'block', width: p.w, height: p.round ? p.w : p.h, background: p.c, borderRadius: p.round ? '50%' : 2, animation: `lf-flip ${p.flip}s linear infinite` }} />
          </span>
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 14. Фейерверк: часть залпов складывается в сердце ───── */
function Fireworks({ loop, onDone }: P) {
  const bursts = useMemo(
    () =>
      Array.from({ length: cnt(6, loop) + 1 }, (_, b) => {
        const heart = b % 3 === 0;
        const n = heart ? 26 : 18;
        return {
          x: rnd(16, 84), y: rnd(16, 50), w: b * 0.85, c: COLORS[b % COLORS.length],
          parts: Array.from({ length: n }, (_, i) => {
            const t = (Math.PI * 2 * i) / n;
            if (heart) return { dx: 16 * Math.sin(t) ** 3 * 5.2, dy: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 5.2, s: 6 };
            const r = rnd(70, 125);
            return { dx: Math.cos(t) * r, dy: Math.sin(t) * r, s: rnd(4, 8) };
          }),
        };
      }),
    [loop],
  );
  return (
    <Shell loop={loop} onDone={onDone} ms={9000} dim>
      {bursts.map((b, bi) => (
        <div key={bi} style={{ position: 'absolute', left: `${b.x}%`, top: `${b.y}%` }}>
          <i style={css({ left: -1.5, top: 0, width: 3, height: 22, borderRadius: 3, background: 'linear-gradient(to top, transparent, #fff)', boxShadow: `0 0 10px 2px ${b.c}`, '--ry': `${100 - b.y}vh`, opacity: 0, animation: `lf-rocket 5.4s cubic-bezier(.3,.6,.4,1) ${b.w - 0.864}s infinite` })} />
          <i style={{ left: -30, top: -30, width: 60, height: 60, borderRadius: '50%', background: `radial-gradient(circle, #fff 0%, ${b.c}99 35%, transparent 70%)`, opacity: 0, animation: `lf-flash 5.4s ease-out ${b.w}s infinite` }} />
          {[0, 1].map((layer) => (
            <div key={layer} style={{ position: 'absolute', opacity: layer ? 0.45 : 1 }}>
              {b.parts.map((p, i) => (
                <i key={i} style={css({ width: layer ? p.s * 0.65 : p.s, height: layer ? p.s * 0.65 : p.s, borderRadius: '50%', background: layer ? b.c : `radial-gradient(circle, #fff 0%, ${b.c} 60%)`, boxShadow: `0 0 ${layer ? 6 : 12}px ${layer ? 1 : 2}px ${b.c}`, '--dx': `${p.dx * (layer ? 0.97 : 1)}px`, '--dy': `${p.dy * (layer ? 0.97 : 1)}px`, opacity: 0, animation: `lf-burst 5.4s cubic-bezier(.15,.8,.3,1) ${b.w + (layer ? 0.11 : 0)}s infinite` })} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </Shell>
  );
}

/** Эффекты мемоизированы: родитель (HomeTab) перерисовывается каждую секунду из-за часов, и без memo частицы дёргались. */
const M = (c: ComponentType<P>) => memo(c) as unknown as ComponentType<P>;
const MAP: Record<FxKind, ComponentType<P>> = {
  rain: M(Hearts), balloons: M(Balloons), petals: M(Petals), fireflies: M(Fireflies), aurora: M(Aurora), lanterns: M(Lanterns),
  butterflies: M(Butterflies), heartbeat: M(Heartbeat), constellation: M(Constellation), meteors: M(Meteors),
  bubbles: M(Bubbles), stars: M(Stars), confetti: M(Confetti), fireworks: M(Fireworks),
};

/** Анимация на весь экран. Без `loop` играет разово и вызывает onDone; с `loop` — тихий бесконечный фон внутри родителя. */
export function FxLayer({ kind, onDone, loop }: { kind: FxKind; onDone?: () => void; loop?: boolean }) {
  const C = MAP[kind] ?? MAP.rain;
  const cb = useRef(onDone);
  cb.current = onDone;
  const stableDone = useCallback(() => cb.current?.(), []);
  return <C loop={loop} onDone={stableDone} />;
}