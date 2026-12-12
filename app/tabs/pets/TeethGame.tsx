'use client';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { PANDA_DARK, PENGUIN_COLORS } from './Avatar';
import { COATS } from './species';
import { type CoatId, type Species } from './types';

/* ───────────────────── ЧИСТКА ЗУБОВ ─────────────────────
 * Мордочка питомца с открытым ротиком: на зубках сидят злые микробы, водим щёткой —
 * зубки покрываются пеной, микробы дрожат и с «пуфф» улетают, питомец жмурится и
 * подставляет щёчки. В конце — пена смывается, зубки сверкают по очереди.
 */
const VB_X = 0;
const VB_Y = -78;
const VB_W = 300;
const VB_H = 328;

const TEETH = Array.from({ length: 10 }, (_, i) => ({ x: 55 + (i % 5) * 39, y: i < 5 ? 96 : 166, w: 34, h: 44 }));

const CHEERS = ['Щекотно! 😆', 'Ммм, мятная! 🌿', 'Ещё чуть-чуть…', 'Бе-е, микробы! 🦠', 'Хи-хи 😁', 'Так приятно ✨'];

function furOf(species: Species, coat: CoatId): { top: string; bottom: string; edge: string; ear: string; inner: string } {
  const p = COATS[coat];
  if (species === 'panda') return { top: '#FFFFFF', bottom: '#E4DFEA', edge: '#CFC8D8', ear: PANDA_DARK[coat], inner: '#6B5A78' };
  if (species === 'penguin') {
    const [a, b] = PENGUIN_COLORS[coat];
    return { top: a, bottom: b, edge: b, ear: b, inner: b };
  }
  if (species === 'fox' && coat === 'ginger') return { top: '#FF8C42', bottom: '#C94E18', edge: '#A83C10', ear: '#3B2820', inner: '#FFE6CF' };
  if (species === 'fox') return { top: p.mainTop, bottom: p.mainBottom, edge: p.earOuter, ear: '#3B2820', inner: '#FFF1E2' };
  return { top: p.mainTop, bottom: p.mainBottom, edge: p.earOuter, ear: p.earOuter, inner: p.earInner };
}

function Ears({ species, f }: { species: Species; f: ReturnType<typeof furOf> }) {
  const one = (flip: boolean): ReactNode => {
    const t = flip ? 'translate(300 0) scale(-1 1)' : undefined;
    switch (species) {
      case 'cat':
        return (
          <g transform={t}>
            <path d="M 30 78 Q 22 8 54 -6 Q 86 12 112 40 Z" fill={f.ear} />
            <path d="M 46 62 Q 42 22 58 8 Q 76 20 94 40 Z" fill={f.inner} />
          </g>
        );
      case 'fox':
        return (
          <g transform={t}>
            <path d="M 26 80 Q 14 6 48 -18 Q 90 6 114 42 Z" fill={f.ear} />
            <path d="M 46 64 Q 38 20 54 0 Q 80 18 98 44 Z" fill={f.inner} />
          </g>
        );
      case 'dog':
        return (
          <g transform={t}>
            <path d="M 28 84 Q 8 18 40 -6 Q 82 8 106 44 Z" fill={f.ear} />
            <path d="M 44 66 Q 32 26 46 8 Q 72 20 90 46 Z" fill={f.inner} />
          </g>
        );
      case 'bunny':
        return (
          <g transform={t}>
            <path d="M 62 44 Q 40 -40 76 -42 Q 118 -36 116 46 Z" fill={f.ear} />
            <path d="M 72 38 Q 62 -22 78 -26 Q 98 -22 100 40 Z" fill={f.inner} />
          </g>
        );
      case 'bear':
      case 'panda':
        return (
          <g transform={t}>
            <circle cx="60" cy="34" r="32" fill={f.ear} />
            <circle cx="60" cy="36" r="17" fill={species === 'panda' ? f.inner : f.inner} opacity={species === 'panda' ? 0.35 : 0.9} />
          </g>
        );
      case 'hamster':
        return (
          <g transform={t}>
            <circle cx="62" cy="36" r="26" fill={f.ear} />
            <circle cx="62" cy="38" r="15" fill={f.inner} />
          </g>
        );
      default:
        return null;
    }
  };
  return (
    <>
      {one(false)}
      {one(true)}
    </>
  );
}

function PetFace({ species, coat, happy, scrub }: { species: Species; coat: CoatId; happy: boolean; scrub: boolean }) {
  const f = furOf(species, coat);
  const furId = `tgfur${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const dark = '#2A1B24';
  const squint = happy || scrub;
  const penguin = species === 'penguin';
  const panda = species === 'panda';
  return (
    <g>
      <defs>
        <radialGradient id={furId} cx="42%" cy="26%" r="78%">
          <stop offset="0" stopColor={f.top} />
          <stop offset="0.75" stopColor={f.bottom} />
          <stop offset="1" stopColor={f.edge} />
        </radialGradient>
      </defs>
      <Ears species={species} f={f} />
      <ellipse cx="150" cy="120" rx="138" ry="120" fill={`url(#${furId})`} />
      {/* блик */}
      <ellipse cx="94" cy="34" rx="48" ry="16" transform="rotate(-14 94 34)" fill="#FFFFFF" opacity="0.26" />
      {penguin && <ellipse cx="150" cy="70" rx="104" ry="52" fill="#FFFDF9" />}
      {species === 'cat' && (
        <g stroke={COATS[coat].accent} strokeWidth="4" strokeLinecap="round" opacity="0.4" fill="none">
          <path d="M 136 12 V 28 M 150 8 V 28 M 164 12 V 28" />
        </g>
      )}
      {species === 'dog' && <path d="M 144 2 Q 150 30 150 60 Q 150 30 156 2 Z" fill="#FFFDF9" />}
      {species === 'fox' && (
        <g>
          <path d="M 16 100 Q 70 90 104 56 Q 96 100 40 128 Z" fill="#FFFDF9" />
          <path d="M 284 100 Q 230 90 196 56 Q 204 100 260 128 Z" fill="#FFFDF9" />
        </g>
      )}
      {panda &&
        [88, 212].map((x) => (
          <ellipse key={x} cx={x} cy="50" rx="24" ry="29" transform={`rotate(${x < 150 ? 22 : -22} ${x} 50)`} fill={f.ear} />
        ))}
      {/* щёчки */}
      <ellipse cx="46" cy="76" rx="20" ry="12" fill="#FF8FA3" opacity="0.5" />
      <ellipse cx="254" cy="76" rx="20" ry="12" fill="#FF8FA3" opacity="0.5" />
      {/* глаза */}
      {[92, 208].map((x) => (
        <g key={x}>
          {squint ? (
            <path d={`M ${x - 14} 52 Q ${x} 34 ${x + 14} 52`} fill="none" stroke={panda ? '#FFFFFF' : dark} strokeWidth="6" strokeLinecap="round" />
          ) : (
            <g style={{ transformOrigin: `${x}px 48px`, animation: 'pet-blink 4.2s ease-in-out infinite' }}>
              <ellipse cx={x} cy="48" rx="12" ry="14" fill={dark} />
              <circle cx={x + 4} cy="42" r="4.4" fill="#FFFFFF" />
              <circle cx={x - 3} cy="54" r="2" fill="#FFFFFF" opacity="0.8" />
            </g>
          )}
        </g>
      ))}
      {/* нос / клюв */}
      {penguin ? (
        <path d="M 130 68 Q 150 58 170 68 Q 150 86 130 68 Z" fill="#FFA94D" stroke="#F08A2C" strokeWidth="2" />
      ) : (
        <>
          <ellipse cx="150" cy="70" rx={species === 'bunny' || species === 'hamster' ? 8 : 12} ry={species === 'bunny' || species === 'hamster' ? 6 : 8.5} fill={species === 'bunny' || species === 'hamster' || species === 'cat' ? '#FF8FA3' : dark} />
          <ellipse cx="147" cy="67" rx="3.5" ry="2" fill="#FFFFFF" opacity="0.7" />
        </>
      )}
      {/* усики */}
      {(species === 'cat' || species === 'hamster' || species === 'bunny' || species === 'fox') && (
        <g stroke="#FFFFFF" strokeOpacity="0.75" strokeWidth="2" strokeLinecap="round" fill="none">
          <path d="M 70 78 L 20 70 M 70 86 L 20 90" />
          <path d="M 230 78 L 280 70 M 230 86 L 280 90" />
        </g>
      )}
    </g>
  );
}

export function TeethGame({ teeth, species = 'cat', coat = 'cream', onDone }: { teeth: number; species?: Species; coat?: CoatId; onDone: () => void }) {
  const [dirt, setDirt] = useState<number[]>(() => {
    const n = Math.max(4, Math.min(10, Math.round((100 - teeth) / 10) + 3));
    const ids = Array.from({ length: 10 }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, n);
    return Array.from({ length: 10 }, (_, i) => (ids.includes(i) ? 3 : 0));
  });
  const startDirty = useRef(dirt.map((d) => d > 0));
  const [brush, setBrush] = useState<{ x: number; y: number } | null>(null);
  const [scrub, setScrub] = useState(false);
  const [finished, setFinished] = useState(false);
  const [pops, setPops] = useState<{ id: number; i: number }[]>([]);
  const [bubbles, setBubbles] = useState<{ id: number; x: number; y: number; r: number }[]>([]);
  const [wob, setWob] = useState<Record<number, number>>({});
  const [cheer, setCheer] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const down = useRef(false);
  const lastHit = useRef<number[]>(Array(10).fill(0));
  const dirtRef = useRef(dirt);
  dirtRef.current = dirt;
  const scrubTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hits = useRef(0);
  const lastBuzz = useRef(0);

  const total = startDirty.current.filter(Boolean).length;
  const left = dirt.filter((d) => d > 0).length;
  const cleaned = total - left;

  useEffect(() => () => clearTimeout(scrubTimer.current), []);

  const brushAt = (cx: number, cy: number) => {
    const el = svgRef.current;
    if (!el || finished) return;
    const r = el.getBoundingClientRect();
    const sx = VB_X + ((cx - r.left) / r.width) * VB_W;
    const sy = VB_Y + ((cy - r.top) / r.height) * VB_H;
    setBrush({ x: sx, y: sy });
    const now = Date.now();
    let changed = false;
    const next = [...dirtRef.current];
    TEETH.forEach((t, i) => {
      if (sx >= t.x - 6 && sx <= t.x + t.w + 6 && sy >= t.y - 6 && sy <= t.y + t.h + 6) {
        // щётка на зубе: любой зуб пенится, грязный — ещё и чистится
        if (now - lastHit.current[i] > 120) {
          lastHit.current[i] = now;
          if (next[i] > 0) {
            next[i] -= 1;
            changed = true;
            hits.current += 1;
            setWob((w) => ({ ...w, [i]: now }));
            if (next[i] === 0) {
              const id = now + i;
              setPops((p) => [...p, { id, i }]);
              setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 900);
            }
            if (hits.current % 7 === 0) {
              setCheer(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
              setTimeout(() => setCheer(null), 1700);
            }
          }
          const bid = now + Math.random();
          setBubbles((b) => [...b.slice(-9), { id: bid, x: sx + (Math.random() - 0.5) * 20, y: sy + (Math.random() - 0.5) * 14, r: 2.5 + Math.random() * 3 }]);
          setTimeout(() => setBubbles((b) => b.filter((q) => q.id !== bid)), 800);
        }
      }
    });
    setScrub(true);
    clearTimeout(scrubTimer.current);
    scrubTimer.current = setTimeout(() => setScrub(false), 260);
    if (now - lastBuzz.current > 90) {
      lastBuzz.current = now;
      try {
        navigator.vibrate?.(5);
      } catch {
        /* ничего */
      }
    }
    if (changed) {
      dirtRef.current = next;
      setDirt(next);
      if (next.every((d) => d === 0)) {
        setFinished(true);
        setScrub(false);
        setTimeout(onDone, 2100);
      }
    }
  };

  const happy = finished;
  const bx = brush?.x ?? 252;
  const by = brush?.y ?? 232;

  return (
    <>
      <style>{`
        @keyframes tg-germ { 0%,100% { transform: translate(0,0) scale(1); } 25% { transform: translate(-1.5px,1px) scale(1.06,.94); } 60% { transform: translate(1.5px,-1px) scale(.94,1.06); } }
        @keyframes tg-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-2.4px); } 75% { transform: translateX(2.4px); } }
        @keyframes tg-scrub { 0%,100% { transform: translate(-3px,0) rotate(-4deg); } 50% { transform: translate(3px,0) rotate(4deg); } }
        @keyframes tg-hint { 0%,100% { transform: translate(0,0); } 50% { transform: translate(-26px,-14px); } }
        @keyframes tg-puff { 0% { transform: scale(.4); opacity: 1; } 100% { transform: scale(2.1); opacity: 0; } }
        @keyframes tg-fly { 0% { transform: translate(0,0) rotate(0); opacity: 1; } 100% { transform: translate(var(--fx), -64px) rotate(240deg); opacity: 0; } }
        @keyframes tg-glint { 0% { transform: scale(0) rotate(0); opacity: 0; } 40% { transform: scale(1.2) rotate(40deg); opacity: 1; } 100% { transform: scale(0) rotate(90deg); opacity: 0; } }
        @keyframes tg-bub { 0% { transform: translateY(0) scale(.5); opacity: .95; } 100% { transform: translateY(-26px) scale(1.2); opacity: 0; } }
        @keyframes tg-head { 0%,100% { transform: rotate(0); } 50% { transform: rotate(1.6deg); } }
        @keyframes tg-tongue { 0%,100% { transform: translateY(0); } 50% { transform: translateY(2.4px); } }
        @keyframes tg-heart { 0% { transform: translateY(0) scale(.6); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(-70px) scale(1.2); opacity: 0; } }
      `}</style>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>🪥 Чистим зубки</span>
        <span>{left > 0 ? `Микробов: ${left}` : 'Ни одного!'}</span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-teal-200 to-sky-300 transition-all duration-200" style={{ width: `${total ? (cleaned / total) * 100 : 100}%` }} />
      </div>
      <div
        onPointerDown={(e) => {
          down.current = true;
          (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
          brushAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (down.current) brushAt(e.clientX, e.clientY);
          else if (e.pointerType === 'mouse') {
            const el = svgRef.current;
            if (el) {
              const r = el.getBoundingClientRect();
              setBrush({ x: VB_X + ((e.clientX - r.left) / r.width) * VB_W, y: VB_Y + ((e.clientY - r.top) / r.height) * VB_H });
            }
          }
        }}
        onPointerUp={() => {
          down.current = false;
          setScrub(false);
        }}
        onPointerCancel={() => {
          down.current = false;
          setScrub(false);
        }}
        style={{
          touchAction: 'none',
          background: 'radial-gradient(120% 100% at 50% 0%, #CFF1F7 0%, #8CC9DB 65%, #6FB4C9 100%)',
        }}
        className="relative cursor-pointer overflow-hidden rounded-3xl p-2 ring-1 ring-white/20 select-none"
      >
        {/* плитка на фоне */}
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)', backgroundSize: '34px 34px' }} />
        <svg ref={svgRef} viewBox={`${VB_X} ${VB_Y} ${VB_W} ${VB_H}`} className="relative block w-full overflow-visible">
          <defs>
            <linearGradient id="tg-tooth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#E3ECF4" />
            </linearGradient>
            <clipPath id="tg-mouth">
              <rect x="46" y="90" width="208" height="126" rx="46" />
            </clipPath>
          </defs>

          <g style={{ transformOrigin: '150px 220px', animation: scrub ? 'tg-head .3s ease-in-out infinite' : undefined }}>
            <PetFace species={species} coat={coat} happy={happy} scrub={scrub} />

            {/* ротик */}
            <rect x="46" y="90" width="208" height="126" rx="46" fill="#7A1F3D" stroke="#C93E6B" strokeWidth="5" />
            <g clipPath="url(#tg-mouth)">
              <ellipse cx="150" cy="104" rx="104" ry="26" fill="#5A1230" opacity="0.7" />
              <g style={{ animation: 'tg-tongue 1.6s ease-in-out infinite' }}>
                <ellipse cx="150" cy="176" rx="62" ry="26" fill="#FF6B8B" />
                <path d="M 150 156 V 186" stroke="#E5527A" strokeWidth="2.4" strokeLinecap="round" />
                <ellipse cx="136" cy="168" rx="14" ry="5" fill="#FFFFFF" opacity="0.22" />
              </g>

              {TEETH.map((t, i) => {
                const d = dirt[i];
                const wobbling = wob[i] && Date.now() - wob[i] < 260;
                const foam = startDirty.current[i] ? (d === 0 ? 1 : (3 - d) / 3) : 0;
                return (
                  <g key={i} style={wobbling ? { animation: 'tg-shake .24s linear' } : undefined}>
                    <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="10" fill="url(#tg-tooth)" stroke="#C9D8E6" strokeWidth="1.2" />
                    <rect x={t.x + 5} y={t.y + 5} width="6" height={t.h - 16} rx="3" fill="#FFFFFF" opacity="0.8" />
                    {d > 0 && (
                      <>
                        <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="10" fill="#C9A13E" opacity={d * 0.2} />
                        {Array.from({ length: d + 1 }, (_, k) => (
                          <circle key={k} cx={t.x + 9 + ((k * 11) % 20)} cy={t.y + 12 + ((k * 13) % 26)} r={2.2 + (k % 2)} fill="#7A5A1E" opacity="0.6" />
                        ))}
                      </>
                    )}
                    {/* пена: растёт, пока чистим; в конце смывается */}
                    {foam > 0 && (
                      <g style={{ opacity: finished ? 0 : 1, transition: 'opacity .9s ease-out .2s' }}>
                        {[[0.3, 0.3, 7], [0.7, 0.4, 6], [0.5, 0.66, 8], [0.25, 0.8, 5], [0.78, 0.82, 5.5]].map(([fx, fy, r], k) => (
                          <circle key={k} cx={t.x + t.w * (fx as number)} cy={t.y + t.h * (fy as number)} r={(r as number) * Math.min(1, foam + 0.15)} fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1" opacity={0.85 * Math.min(1, foam * 1.3)} />
                        ))}
                      </g>
                    )}
                    {/* микроб */}
                    {d > 0 && (
                      <g transform={`translate(${t.x + t.w / 2} ${t.y + t.h / 2 + 2})`}>
                        <g style={{ animation: `tg-germ ${1.1 + (i % 3) * 0.3}s ease-in-out ${i * 0.13}s infinite` }}>
                          <circle r={9 + d * 1.2} fill="#7FBF4F" stroke="#4E8A2C" strokeWidth="1.6" />
                          {[0, 60, 120, 180, 240, 300].map((a) => (
                            <line key={a} x1="0" y1="0" x2={Math.cos((a * Math.PI) / 180) * (13 + d * 1.2)} y2={Math.sin((a * Math.PI) / 180) * (13 + d * 1.2)} stroke="#4E8A2C" strokeWidth="2" strokeLinecap="round" />
                          ))}
                          <circle cx="-3.4" cy="-1.6" r="2.4" fill="#FFFFFF" />
                          <circle cx="3.4" cy="-1.6" r="2.4" fill="#FFFFFF" />
                          <circle cx="-3" cy="-1.4" r="1.1" fill="#2A1B24" />
                          <circle cx="3.8" cy="-1.4" r="1.1" fill="#2A1B24" />
                          <path d="M -6 -5.4 L -1.4 -3.4 M 6 -5.4 L 1.4 -3.4" stroke="#2A1B24" strokeWidth="1.3" strokeLinecap="round" />
                          <path d="M -3 4 Q 0 2 3 4" stroke="#2A1B24" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                        </g>
                      </g>
                    )}
                    {/* блеск в конце */}
                    {finished && (
                      <path
                        transform={`translate(${t.x + t.w * 0.7} ${t.y + t.h * 0.3})`}
                        d="M 0 -11 L 2.6 -2.6 L 11 0 L 2.6 2.6 L 0 11 L -2.6 2.6 L -11 0 L -2.6 -2.6 Z"
                        fill="#FFF6B0"
                        style={{ animation: `tg-glint .8s ease-out ${0.5 + i * 0.1}s both` }}
                      />
                    )}
                  </g>
                );
              })}
            </g>
            <rect x="46" y="90" width="208" height="126" rx="46" fill="none" stroke="#C93E6B" strokeWidth="5" />
          </g>

          {/* микробы улетают */}
          {pops.map((p) => {
            const t = TEETH[p.i];
            return (
              <g key={p.id} transform={`translate(${t.x + t.w / 2} ${t.y + t.h / 2})`}>
                <circle r="12" fill="none" stroke="#FFFFFF" strokeWidth="3" style={{ animation: 'tg-puff .5s ease-out forwards' }} />
                <g style={{ ['--fx' as string]: `${(p.i % 2 ? 1 : -1) * 26}px`, animation: 'tg-fly .8s ease-in forwards' }}>
                  <circle r="8" fill="#7FBF4F" stroke="#4E8A2C" strokeWidth="1.4" />
                  <path d="M -3 -1 L -1 0 M 3 -1 L 1 0" stroke="#2A1B24" strokeWidth="1.4" strokeLinecap="round" />
                  <path d="M -2.6 3.4 Q 0 5.2 2.6 3.4" stroke="#2A1B24" strokeWidth="1.2" fill="none" strokeLinecap="round" />
                </g>
              </g>
            );
          })}

          {/* пузырьки у щётки */}
          {bubbles.map((b) => (
            <circle key={b.id} cx={b.x} cy={b.y} r={b.r} fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1" style={{ animation: 'tg-bub .8s ease-out forwards' }} />
          ))}

          {/* щётка */}
          {!finished && (
            <g transform={`translate(${bx} ${by})`} style={{ pointerEvents: 'none' }}>
              <g transform="rotate(28)" style={{ animation: scrub ? 'tg-scrub .16s ease-in-out infinite' : !brush ? 'tg-hint 1.8s ease-in-out infinite' : undefined }}>
                <rect x="-6" y="6" width="12" height="74" rx="6" fill="#FF8FB5" stroke="#E5629A" strokeWidth="1.5" />
                <rect x="-6" y="30" width="12" height="8" fill="#FFFFFF" opacity="0.5" />
                <rect x="-11" y="-28" width="22" height="38" rx="6" fill="#7FD6C2" stroke="#4FA6A0" strokeWidth="1.5" />
                {Array.from({ length: 7 }, (_, k) => (
                  <line key={k} x1={-8 + k * 2.7} y1="-32" x2={-8 + k * 2.7} y2="-22" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                ))}
                <path d="M -9 -32 Q 0 -44 9 -32 Q 4 -27 0 -30 Q -4 -27 -9 -32 Z" fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1" />
              </g>
            </g>
          )}

          {/* сердечки в конце */}
          {finished &&
            [70, 120, 180, 230].map((x, i) => (
              <text key={x} x={x} y="150" fontSize="26" textAnchor="middle" style={{ animation: `tg-heart 1.6s ease-out ${0.3 + i * 0.3}s infinite` }}>
                {i % 2 ? '💖' : '✨'}
              </text>
            ))}
        </svg>
        {cheer && !finished && (
          <div className="pointer-events-none absolute top-3 right-3 z-10" style={{ animation: 'pet-pop 0.25s ease-out' }}>
            <div className="rounded-2xl rounded-br-sm bg-white/92 px-2.5 py-1.5 text-[12px] font-medium text-[#2A1B24] shadow-lg">{cheer}</div>
          </div>
        )}
        {finished && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 grid place-items-center">
            <p style={{ animation: 'pet-pop 0.3s ease-out' }} className="rounded-full bg-white/85 px-4 font-hand text-4xl text-sky-900 shadow">
              Улыбка 😁✨
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">Води щёткой по зубкам с микробами — каждый нужно потереть несколько раз</p>
    </>
  );
}
