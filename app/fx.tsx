'use client';
import { useEffect, useMemo, useRef, type ComponentType, type CSSProperties, type ReactNode } from 'react';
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
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const css = (o: Record<string, string | number>) => o as CSSProperties;
const cnt = (n: number, loop?: boolean) => Math.max(3, Math.round(n * (loop ? 0.5 : 1)));
/** В режиме фона частицы сразу «в пути» (отрицательная задержка), в разовом эффекте появляются по очереди. */
const dl = (d: number, loop?: boolean) => (loop ? -rnd(0, d) : rnd(0, 3.5));

const CSS = `
.lf{position:fixed;inset:0;z-index:70;pointer-events:none;overflow:hidden;contain:strict}
.lf.in{position:absolute;z-index:0}
.lf.once{animation:lf-life var(--T) ease forwards}
.lf-dim{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 40%,rgba(10,5,30,.35),rgba(10,5,30,.7))}
.lf i{position:absolute;display:block;font-style:normal;will-change:transform}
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

const Heart = ({ size, fill, glow }: { size: number; fill: string; glow?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ filter: glow ? `drop-shadow(0 0 ${size / 3}px ${fill})` : undefined }}>
    <path d={HEART} fill={fill} />
  </svg>
);

/* ───── 1. Сердечки ───── */
function Hearts({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(28, loop) }, (_, i) => { const d = rnd(6, 11); return { x: rnd(2, 96), s: rnd(16, 48), d, w: dl(d, loop), dx: rnd(-40, 40), c: PINKS[i % PINKS.length] }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((h, i) => (
        <Mover key={i} kind="rise" x={h.x} d={h.d} w={h.w} dx={h.dx} o={loop ? 0.35 : 0.95} sd={rnd(2, 4)}>
          <Heart size={h.s} fill={h.c} glow />
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 2. Шарики-сердечки на ниточках ───── */
function Balloons({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(16, loop) }, (_, i) => { const d = rnd(9, 15); return { x: rnd(2, 92), s: rnd(34, 64), d, w: dl(d, loop), c: PINKS[i % PINKS.length], sd: rnd(2.2, 4) }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((b, i) => (
        <Mover key={i} kind="rise" x={b.x} d={b.d} w={b.w} dx={rnd(-30, 30)} o={loop ? 0.45 : 1} sw={10} sd={b.sd}>
          <svg width={b.s} height={b.s * 2.4} viewBox="0 0 24 58" style={{ transformOrigin: '50% 100%', animation: `lf-swing ${b.sd}s ease-in-out ${b.w}s infinite alternate` }}>
            <path d={HEART} fill={b.c} />
            <path d="M6 7.5c.6-1.8 2-2.8 3.6-2.8" stroke="#fff" strokeOpacity=".55" strokeWidth="1.3" strokeLinecap="round" fill="none" />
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
  const items = useMemo(() => Array.from({ length: cnt(34, loop) }, (_, i) => { const d = rnd(6, 11); return { x: rnd(0, 98), s: rnd(14, 28), d, w: dl(d, loop), tum: rnd(3, 6), c: ['#FF5C84', '#E0446E', '#FF8FAB', '#C9304F'][i % 4] }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((p, i) => (
        <Mover key={i} kind="fall" x={p.x} d={p.d} w={p.w} dx={rnd(-120, 120)} o={loop ? 0.5 : 0.95} sw={30} sd={rnd(2, 3.5)} rot={rnd(-200, 200)}>
          <span style={{ display: 'block', perspective: 400 }}>
            <span style={{ display: 'block', width: p.s, height: p.s * 1.25, background: `radial-gradient(circle at 30% 25%, #fff6, ${p.c} 55%, ${p.c}cc)`, borderRadius: '70% 0 70% 0', boxShadow: `0 0 8px ${p.c}66`, animation: `lf-tumble ${p.tum}s linear ${p.w}s infinite` }} />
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
  return (
    <Shell loop={loop} onDone={onDone} dim>
      {bands.map((b, i) => (
        <i key={i} style={{ left: '-10%', top: `${b.t}%`, width: '120%', height: '44%', background: `radial-gradient(closest-side, ${b.c}, transparent)`, mixBlendMode: 'screen', animation: `lf-aur ${b.d}s ease-in-out ${-i * 2}s infinite alternate` }} />
      ))}
      {sparks.map((s, i) => (
        <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, borderRadius: '50%', background: '#fff', animation: `lf-twinkle ${s.d}s ease-in-out ${s.w}s infinite` }} />
      ))}
    </Shell>
  );
}

/* ───── 6. Небесные фонарики ───── */
function Lanterns({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(14, loop) }, (_, i) => { const d = rnd(14, 22); return { x: rnd(3, 92), s: rnd(28, 50), d, w: dl(d, loop), c: ['#FFD58A', '#FFAB76', '#FF9FB8'][i % 3] }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone} dim>
      {items.map((l, i) => (
        <Mover key={i} kind="rise" x={l.x} d={l.d} w={l.w} dx={rnd(-50, 50)} o={loop ? 0.6 : 1} sw={12} sd={rnd(3, 5)}>
          <span style={{ display: 'block', filter: `drop-shadow(0 0 ${l.s / 2}px ${l.c})` }}>
            <span style={{ display: 'grid', placeItems: 'center', width: l.s, height: l.s * 1.25, background: `radial-gradient(ellipse at 50% 85%, #fff8d6 0%, ${l.c} 45%, #c2573a 100%)`, clipPath: 'polygon(12% 0,88% 0,100% 100%,0 100%)', fontSize: l.s * 0.36, color: '#8a1f3d', animation: `lf-pulse ${rnd(1.6, 3)}s ease-in-out infinite` }}>♥</span>
          </span>
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 7. Бабочки ───── */
function Butterflies({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(11, loop) }, (_, i) => { const d = rnd(11, 18); return { d, w: loop ? -rnd(0, d) : rnd(0, 4), y0: `${rnd(10, 80)}vh`, y1: `${rnd(5, 85)}vh`, y2: `${rnd(5, 85)}vh`, s: rnd(30, 56), c: [['#FF7A93', '#FFD58A'], ['#B8A4FF', '#FF9FDC'], ['#8EC5FF', '#EADCFF'], ['#FFD58A', '#FF7A93']][i % 4], f: rnd(0.28, 0.45) }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone} ms={12000}>
      {items.map((b, i) => (
        <i key={i} style={css({ left: 0, top: 0, '--y0': b.y0, '--y1': b.y1, '--y2': b.y2, opacity: loop ? 0.6 : 1, animation: `lf-fly ${b.d}s ease-in-out ${b.w}s infinite` })}>
          <b style={{ animation: `lf-bob ${rnd(1.5, 2.6)}s ease-in-out infinite alternate` }}>
            <svg width={b.s} height={b.s * 0.75} viewBox="0 0 40 30" style={{ filter: `drop-shadow(0 0 6px ${b.c[0]}99)`, overflow: 'visible' }}>
              <g style={{ transformOrigin: '20px 15px', animation: `lf-flap ${b.f}s ease-in-out infinite` }}>
                <path d="M20 15C14 1 1 1 3 12c1 8 9 12 17 4z" fill={b.c[0]} />
                <path d="M20 15C26 1 39 1 37 12c-1 8-9 12-17 4z" fill={b.c[0]} />
                <circle cx="10" cy="10" r="3" fill={b.c[1]} />
                <circle cx="30" cy="10" r="3" fill={b.c[1]} />
              </g>
              <rect x="19" y="8" width="2" height="15" rx="1" fill="#2a1a3f" />
            </svg>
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
          <b style={{ width: m.len, height: 2.5, borderRadius: 3, background: `linear-gradient(90deg, transparent, ${m.c})`, boxShadow: `0 0 10px 2px ${m.c}88`, animation: `lf-shoot ${m.d}s ease-in ${m.w}s infinite` }} />
        </i>
      ))}
    </Shell>
  );
}

/* ───── 11. Пузырьки с сердечками ───── */
function Bubbles({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(24, loop) }, (_, i) => { const d = rnd(8, 15); return { x: rnd(2, 94), s: rnd(22, 70), d, w: dl(d, loop), heart: i % 3 === 0, c: ['#FF9FDC', '#9FD4FF', '#FFE29F'][i % 3] }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((b, i) => (
        <Mover key={i} kind="rise" x={b.x} d={b.d} w={b.w} dx={rnd(-40, 40)} o={loop ? 0.55 : 1} sw={18} sd={rnd(2.5, 4.5)}>
          <span style={{ display: 'grid', placeItems: 'center', width: b.s, height: b.s, borderRadius: '50%', background: `radial-gradient(circle at 30% 28%, #fffd 0, #fff2 22%, transparent 40%), radial-gradient(circle at 60% 70%, ${b.c}55, transparent 60%), radial-gradient(circle, transparent 55%, ${b.c}66 100%)`, boxShadow: `inset 0 0 ${b.s / 4}px #fff6, 0 0 ${b.s / 3}px ${b.c}55`, fontSize: b.s * 0.38, color: '#FF5C84' }}>
            {b.heart ? '♥' : ''}
          </span>
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 12. Звездопад ───── */
function Stars({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(30, loop) }, (_, i) => { const d = rnd(3.8, 6.5); return { x: rnd(0, 100), s: rnd(16, 34), d, w: dl(d, loop), dx: rnd(-60, 60), g: i % 3 === 0 ? '✨' : '⭐' }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((s, i) => (
        <Mover key={i} kind="fall" x={s.x} d={s.d} w={s.w} dx={s.dx} o={loop ? 0.5 : 1} sw={8} sd={rnd(1.5, 3)}>
          <span style={{ fontSize: s.s, filter: 'drop-shadow(0 0 8px rgba(255,213,138,.8))' }}>{s.g}</span>
        </Mover>
      ))}
    </Shell>
  );
}

/* ───── 13. Конфетти (с 3D-переворотами) ───── */
function Confetti({ loop, onDone }: P) {
  const items = useMemo(() => Array.from({ length: cnt(60, loop) }, (_, i) => { const d = rnd(3.5, 6); return { x: rnd(0, 100), w: rnd(6, 12), h: rnd(10, 18), d, dl: dl(d, loop), dx: rnd(-90, 90), rot: rnd(360, 900) * (i % 2 ? 1 : -1), c: COLORS[i % COLORS.length], round: i % 4 === 0 }; }), [loop]);
  return (
    <Shell loop={loop} onDone={onDone}>
      {items.map((p, i) => (
        <Mover key={i} kind="fall" x={p.x} d={p.d} w={p.dl} dx={p.dx} o={loop ? 0.6 : 1} sw={10} sd={rnd(1, 2)} rot={p.rot}>
          <span style={{ display: 'block', perspective: 300 }}>
            <span style={{ display: 'block', width: p.w, height: p.round ? p.w : p.h, background: p.c, borderRadius: p.round ? '50%' : 2, animation: `lf-flip ${rnd(0.8, 1.8)}s linear infinite` }} />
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
          {b.parts.map((p, i) => (
            <i key={i} style={css({ width: p.s, height: p.s, borderRadius: '50%', background: b.c, boxShadow: `0 0 10px ${b.c}`, '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, opacity: 0, animation: `lf-burst 5.4s cubic-bezier(.15,.8,.3,1) ${b.w}s infinite` })} />
          ))}
        </div>
      ))}
    </Shell>
  );
}

const MAP: Record<FxKind, ComponentType<P>> = {
  rain: Hearts, balloons: Balloons, petals: Petals, fireflies: Fireflies, aurora: Aurora, lanterns: Lanterns,
  butterflies: Butterflies, heartbeat: Heartbeat, constellation: Constellation, meteors: Meteors,
  bubbles: Bubbles, stars: Stars, confetti: Confetti, fireworks: Fireworks,
};

/** Анимация на весь экран. Без `loop` играет разово и вызывает onDone; с `loop` — тихий бесконечный фон внутри родителя. */
export function FxLayer({ kind, onDone, loop }: { kind: FxKind; onDone?: () => void; loop?: boolean }) {
  const C = MAP[kind] ?? Hearts;
  return <C loop={loop} onDone={onDone} />;
}
