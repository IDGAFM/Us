import { useEffect, useRef, useState } from 'react';
import { CutePetAvatar } from './Avatar';
import { WalkScene } from './WalkScenes';
import { DISLIKES, type Food } from './items';
import { itemLabel, type Tod, type Walk, WALK_SECONDS, WATER } from './places';
import { type AccessoryId, type CoatId, type OutfitId, type Species, type Treat } from './types';

/* ───────────────────── УХОД: купание, зубки, прогулка, панели ───────────────────── */
export function toTreat(f: Food, sp: Species): Treat {
  const bad = DISLIKES[sp].includes(f.id);
  return {
    emoji: f.emoji,
    label: f.label,
    bonus: bad ? Math.round(f.hunger * 0.5) : f.hunger,
    joy: bad ? -6 : f.joy,
    teeth: f.teeth,
    potty: f.potty,
    fav: f.cat === 'fav',
  };
}

/** Купание: сначала намыливаем, потом смываем — водим пальцем по питомцу */
export function BathGame({
  species,
  coat,
  accessory,
  outfit,
  dirty,
  onDone,
}: {
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit: OutfitId;
  dirty: boolean;
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<'soap' | 'rinse'>('soap');
  const [prog, setProg] = useState(0);
  const [finished, setFinished] = useState(false);
  const [drops, setDrops] = useState<{ id: number; x: number; y: number; e: string }[]>([]);
  const progRef = useRef(0);
  const phaseRef = useRef<'soap' | 'rinse'>('soap');
  const down = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const acc = useRef(0);
  const area = useRef<HTMLDivElement>(null);
  const water = WATER[species];

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!down.current || finished) return;
    const r = area.current?.getBoundingClientRect();
    if (!r) return;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const l = last.current;
    last.current = { x, y };
    if (!l) return;
    const d = Math.hypot(x - l.x, y - l.y);
    progRef.current = Math.min(100, progRef.current + d * 0.1);
    setProg(progRef.current);
    acc.current += d;
    if (acc.current > 30) {
      acc.current = 0;
      const id = Date.now() + Math.random();
      const emoji = phaseRef.current === 'soap' ? '🫧' : '💧';
      setDrops((p) => [...p.slice(-14), { id, x, y, e: emoji }]);
      setTimeout(() => setDrops((p) => p.filter((q) => q.id !== id)), 900);
    }
    if (progRef.current >= 100) {
      if (phaseRef.current === 'soap') {
        phaseRef.current = 'rinse';
        progRef.current = 0;
        setPhase('rinse');
        setProg(0);
      } else {
        setFinished(true);
        setTimeout(onDone, 900);
      }
    }
  };

  const foam = phase === 'soap' ? prog / 100 : 1 - prog / 100;
  const mood = finished ? 'love' : water === 'hate' ? 'normal' : 'happy';
  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>🛁 {phase === 'soap' ? 'Намыливаем' : 'Смываем пену'}</span>
        <span>{Math.round(prog)}%</span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-150 ${phase === 'soap' ? 'bg-gradient-to-r from-pink-300 to-fuchsia-400' : 'bg-gradient-to-r from-sky-300 to-cyan-400'}`}
          style={{ width: `${prog}%` }}
        />
      </div>
      <div
        ref={area}
        onPointerDown={(e) => {
          down.current = true;
          last.current = null;
          (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={onMove}
        onPointerUp={() => {
          down.current = false;
          last.current = null;
        }}
        onPointerCancel={() => {
          down.current = false;
        }}
        style={{
          touchAction: 'none',
          background:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.0) 0 25px, rgba(122,200,214,0.35) 25px 26px), repeating-linear-gradient(90deg, rgba(255,255,255,0.0) 0 25px, rgba(122,200,214,0.35) 25px 26px), linear-gradient(180deg,#D9F1F5,#BEE4EC)',
        }}
        className="relative h-[22rem] cursor-pointer overflow-hidden rounded-3xl ring-1 ring-white/20 select-none"
      >
        {/* окошко, плитка и лейка */}
        <div className="pointer-events-none absolute top-3 left-4 h-14 w-16 rounded-xl bg-gradient-to-b from-sky-200 to-sky-100 ring-4 ring-white/90">
          <span className="absolute top-1 right-1.5 text-lg" style={{ animation: 'walk-float 3s ease-in-out infinite' }}>☀️</span>
        </div>
        <svg viewBox="0 0 60 70" className="pointer-events-none absolute top-0 right-6 h-20 w-16">
          <path d="M 30 0 V 18 Q 30 26 40 26" fill="none" stroke="#9DB6C0" strokeWidth="4" strokeLinecap="round" />
          <path d="M 28 24 L 52 24 L 56 34 L 24 34 Z" fill="#C9D6DC" stroke="#9DB6C0" strokeWidth="2" strokeLinejoin="round" />
          {[28, 34, 40, 46, 52].map((x) => (
            <circle key={x} cx={x} cy="38" r="1.2" fill="#9DB6C0" />
          ))}
        </svg>
        {phase === 'rinse' &&
          [0, 1, 2, 3, 4, 5, 6].map((i) => (
            <span
              key={`s${i}`}
              style={{ right: `${1.6 + i * 0.42}rem`, top: '4.2rem', animation: `bath-drop 0.7s linear ${i * 0.1}s infinite` }}
              className="pointer-events-none absolute h-3 w-0.5 rounded-full bg-sky-300/90"
            />
          ))}
        {/* пузырьки всплывают сами */}
        {[8, 22, 40, 58, 74, 90].map((l, i) => (
          <span
            key={l}
            style={{ left: `${l}%`, bottom: '5.5rem', animation: `bath-bubble ${2.6 + (i % 3) * 0.7}s ease-in ${i * 0.45}s infinite` }}
            className="pointer-events-none absolute text-lg"
          >
            🫧
          </span>
        ))}
        <div className="pointer-events-none absolute bottom-16 left-1/2 w-56 origin-bottom -translate-x-1/2 scale-[0.85]" style={finished ? { animation: 'pet-shake 0.55s ease-in-out 3', transformOrigin: '50% 100%' } : undefined}>
          <CutePetAvatar
            species={species}
            coat={coat}
            accessory={accessory}
            outfit={outfit}
            mood={mood}
            squish={false}
            foam={foam}
            dirty={dirty && phase === 'soap' && prog < 35}
          />
        </div>
        {/* борт ванны с водой — перекрывает лапки */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 h-[5.5rem] rounded-t-2xl rounded-b-[2.5rem] bg-gradient-to-b from-sky-200/85 to-sky-400/90 ring-2 ring-white/80">
          <div className="absolute inset-x-6 top-3 h-px bg-white/60" />
          <div className="absolute inset-x-12 top-7 h-px bg-white/40" />
          {[12, 30, 52, 74, 88].map((l, i) => (
            <span key={l} style={{ left: `${l}%`, top: `${8 + (i % 3) * 18}px` }} className="absolute text-base opacity-80">
              🫧
            </span>
          ))}
        </div>
        <span className="pointer-events-none absolute bottom-16 left-4 text-3xl" style={{ animation: 'walk-float 2.6s ease-in-out infinite' }}>
          🐥
        </span>
        {drops.map((d) => (
          <span key={d.id} style={{ left: d.x, top: d.y, animation: 'pet-float-up 0.9s ease-out forwards' }} className="pointer-events-none absolute -translate-x-1/2 text-xl">
            {d.e}
          </span>
        ))}
        {finished && (
          <>
            {['💦', '💦', '💦', '💦', '💦', '💦'].map((d, i) => (
              <span key={i} style={{ left: `${18 + i * 13}%`, top: '45%', animation: `pet-float-up 0.9s ease-out ${i * 0.12}s infinite` }} className="pointer-events-none absolute z-10 text-xl">{d}</span>
            ))}
            <span style={{ animation: 'pet-pop 0.6s ease-out' }} className="pointer-events-none absolute top-6 left-1/2 z-10 -translate-x-1/2 text-6xl">🌈</span>
            {['✨', '⭐', '✨', '💫'].map((d, i) => (
              <span key={i} style={{ left: `${14 + i * 24}%`, top: `${22 + (i % 2) * 22}%`, animation: `pet-twinkle 0.9s ease-in-out ${i * 0.2}s infinite` }} className="pointer-events-none absolute z-10 text-2xl">{d}</span>
            ))}
          </>
        )}
        {finished && (
          <div className="absolute inset-x-0 bottom-28 z-10 grid place-items-center">
            <p style={{ animation: 'pet-pop 0.3s ease-out' }} className="rounded-full bg-white/80 px-4 font-hand text-4xl text-sky-900 shadow">
              Чистенький! ✨
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">
        {water === 'love'
          ? 'Обожает воду — плещется от радости! 💦'
          : water === 'hate'
            ? 'Не любит воду, но терпит ради вас 😿'
            : phase === 'soap'
              ? '🧼 Води пальцем по питомцу — пена растёт'
              : '🚿 Води пальцем ещё раз — пена смывается'}
      </p>
    </>
  );
}

/** Чистка зубов: водим щёткой по грязным зубкам, пока не заблестят */
export function TeethGame({ teeth, onDone }: { teeth: number; onDone: () => void }) {
  const [dirt, setDirt] = useState<number[]>(() => {
    const n = Math.max(4, Math.min(10, Math.round((100 - teeth) / 10) + 3));
    const ids = Array.from({ length: 10 }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, n);
    return Array.from({ length: 10 }, (_, i) => (ids.includes(i) ? 3 : 0));
  });
  const [brush, setBrush] = useState<{ x: number; y: number } | null>(null);
  const [finished, setFinished] = useState(false);
  const [sparks, setSparks] = useState<number[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const down = useRef(false);
  const lastHit = useRef<number[]>(Array(10).fill(0));
  const dirtRef = useRef(dirt);
  dirtRef.current = dirt;

  const rects = Array.from({ length: 10 }, (_, i) => ({
    x: 50 + (i % 5) * 40,
    y: i < 5 ? 56 : 120,
    w: 34,
    h: 46,
  }));
  const left = dirt.filter((d) => d > 0).length;

  const brushAt = (cx: number, cy: number) => {
    const el = svgRef.current;
    if (!el || finished) return;
    const r = el.getBoundingClientRect();
    const sx = ((cx - r.left) / r.width) * 300;
    const sy = ((cy - r.top) / r.height) * 220;
    setBrush({ x: cx - r.left, y: cy - r.top });
    const now = Date.now();
    let changed = false;
    const next = [...dirtRef.current];
    rects.forEach((t, i) => {
      if (next[i] > 0 && sx >= t.x - 4 && sx <= t.x + t.w + 4 && sy >= t.y - 4 && sy <= t.y + t.h + 4 && now - lastHit.current[i] > 130) {
        lastHit.current[i] = now;
        next[i] -= 1;
        changed = true;
        if (next[i] === 0) {
          setSparks((p) => [...p, i]);
          setTimeout(() => setSparks((p) => p.filter((q) => q !== i)), 700);
        }
      }
    });
    if (changed) {
      dirtRef.current = next;
      setDirt(next);
      if (next.every((d) => d === 0)) {
        setFinished(true);
        setTimeout(onDone, 900);
      }
    }
  };

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>🪥 Чистим зубки</span>
        <span>{left > 0 ? `Осталось: ${left}` : 'Блестят!'}</span>
      </div>
      <div
        onPointerDown={(e) => {
          down.current = true;
          (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
          brushAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (down.current) brushAt(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          down.current = false;
          setBrush(null);
        }}
        onPointerCancel={() => {
          down.current = false;
          setBrush(null);
        }}
        style={{
          touchAction: 'none',
          background: 'radial-gradient(120% 100% at 50% 0%, #BFE9F2 0%, #8CC9DB 70%, #6FB4C9 100%)',
        }}
        className="relative cursor-pointer overflow-hidden rounded-3xl p-2 ring-1 ring-white/20 select-none"
      >
        <svg ref={svgRef} viewBox="0 0 300 220" className="block w-full">
          <defs>
            <linearGradient id="tg-tooth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#E6EEF5" />
            </linearGradient>
          </defs>
          {[96, 204].map((x) => (
            <g key={x}>
              <circle cx={x} cy="22" r="13" fill="#FFFFFF" />
              <circle cx={x + 2} cy="24" r="6.5" fill="#2A1B24" />
              <circle cx={x + 4} cy="21" r="2" fill="#FFFFFF" />
            </g>
          ))}
          <rect x="30" y="40" width="240" height="160" rx="52" fill="#FF7D96" stroke="#E5527A" strokeWidth="4" />
          <rect x="40" y="50" width="220" height="140" rx="44" fill="#7A1F3D" />
          <ellipse cx="150" cy="176" rx="62" ry="22" fill="#FF6B8B" />
          <path d="M 150 160 V 186" stroke="#E5527A" strokeWidth="2" />
          {rects.map((t, i) => (
            <g key={i}>
              <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="9" fill="url(#tg-tooth)" />
              {dirt[i] > 0 && (
                <>
                  <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="9" fill="#B8923A" opacity={dirt[i] * 0.22} />
                  {Array.from({ length: dirt[i] + 1 }, (_, k) => (
                    <circle key={k} cx={t.x + 9 + ((k * 11) % 20)} cy={t.y + 12 + ((k * 13) % 26)} r={2.2 + (k % 2)} fill="#7A5A1E" opacity="0.65" />
                  ))}
                </>
              )}
              {sparks.includes(i) && (
                <path
                  transform={`translate(${t.x + t.w / 2} ${t.y + t.h / 2})`}
                  d="M 0 -12 L 3 -3 L 12 0 L 3 3 L 0 12 L -3 3 L -12 0 L -3 -3 Z"
                  fill="#FFF6B0"
                  style={{ animation: 'pet-pop 0.4s ease-out' }}
                />
              )}
            </g>
          ))}
        </svg>
        {brush && (
          <span style={{ left: brush.x + 8, top: brush.y - 8 }} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 -rotate-12 text-5xl drop-shadow">
            🪥
          </span>
        )}
        {finished && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-white/25">
            <p style={{ animation: 'pet-pop 0.3s ease-out' }} className="font-hand text-5xl text-sky-900">
              Улыбка 😁✨
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">Води щёткой по жёлтым зубкам — каждый нужно потереть несколько раз</p>
    </>
  );
}

export interface WalkEv {
  id: number;
  kind: 'critter' | 'treasure' | 'potty';
  emoji: string;
  label: string;
  line: string;
  air: boolean;
  pos: number;
  dur: number;
}

/** Прогулка: мир едет мимо, нужно ловить встречи, находки и вовремя сводить в туалет */
export function WalkGame({
  walk,
  species,
  coat,
  accessory,
  outfit,
  tod,
  needPotty,
  duo,
  finds,
  onDone,
  onCancel,
}: {
  walk: Walk;
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit: OutfitId;
  tod: Tod;
  needPotty: boolean;
  duo: boolean;
  finds: string[];
  onDone: (r: { score: number; found?: string; pottied: boolean }) => void;
  onCancel: () => void;
}) {
  const [left, setLeft] = useState(WALK_SECONDS);
  const [score, setScore] = useState(0);
  const [events, setEvents] = useState<WalkEv[]>([]);
  const [pops, setPops] = useState<{ id: number; x: number; y: number; emoji: string }[]>([]);
  const [caption, setCaption] = useState(`Пошли гулять: ${walk.emoji} ${walk.title}!`);
  const [wantPotty, setWantPotty] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const doneRef = useRef(false);
  const scoreRef = useRef(0);
  const foundRef = useRef<string | undefined>(undefined);
  const pottiedRef = useRef(false);
  const pottyShown = useRef(false);
  const startedAt = useRef(Date.now());
  const cb = useRef({ onDone, onCancel });
  cb.current = { onDone, onCancel };

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    cb.current.onDone({ score: scoreRef.current, found: foundRef.current, pottied: pottiedRef.current });
  };

  useEffect(() => {
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left <= 0) finish();
  }, [left]); // eslint-disable-line

  useEffect(() => {
    const spawn = () => {
      if (doneRef.current) return;
      const elapsed = (Date.now() - startedAt.current) / 1000;
      setEvents((prev) => {
        const t = Date.now();
        const alive = prev.filter((e) => t - e.id < e.dur + 200);
        if (alive.length >= 4) return alive;
        seq.current += 1;
        const base = { id: t + seq.current, pos: Math.random() };
        let ev: WalkEv;
        if (needPotty && !pottiedRef.current && !pottyShown.current && elapsed > 9) {
          pottyShown.current = true;
          setWantPotty(true);
          ev = { ...base, kind: 'potty', emoji: '🌳', label: 'Туалет', line: 'Ему срочно надо… вот подходящее местечко! 🚽', air: false, dur: 9000 };
        } else if (!foundRef.current && finds.length && Math.random() < 0.15) {
          ev = { ...base, kind: 'treasure', emoji: '🎁', label: 'Находка', line: 'Что-то блестит на земле!', air: false, dur: 6500 };
        } else {
          const c = walk.critters[Math.floor(Math.random() * walk.critters.length)];
          ev = { ...base, kind: 'critter', emoji: c.emoji, label: c.label, line: c.line, air: Boolean(c.air), dur: 6500 };
        }
        return [...alive, ev];
      });
    };
    const first = setTimeout(spawn, 700);
    const iv = setInterval(spawn, 2200);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
    };
  }, []); // eslint-disable-line

  const tap = (e: WalkEv, ev: React.PointerEvent<HTMLButtonElement>) => {
    ev.stopPropagation();
    const st = stageRef.current?.getBoundingClientRect();
    const r = ev.currentTarget.getBoundingClientRect();
    const px = r.left - (st?.left ?? 0) + r.width / 2;
    const py = r.top - (st?.top ?? 0);
    setEvents((p) => p.filter((x) => x.id !== e.id));
    let gain = 1;
    let pop = e.emoji;
    if (e.kind === 'potty') {
      pottiedRef.current = true;
      setWantPotty(false);
      gain = 2;
      pop = '✅';
      setCaption('Фух, полегчало! Молодец 🌟');
    } else if (e.kind === 'treasure') {
      const pick = finds[Math.floor(Math.random() * finds.length)];
      foundRef.current = pick;
      gain = 3;
      pop = '🎁';
      setCaption(`Находка: ${itemLabel(pick)}!`);
    } else {
      setCaption(e.line);
    }
    scoreRef.current += gain;
    setScore(scoreRef.current);
    const id = Date.now() + Math.random();
    setPops((p) => [...p.slice(-8), { id, x: px, y: py, emoji: pop }]);
    setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 1000);
    try {
      navigator.vibrate?.(10);
    } catch {
      /* no-op */
    }
  };

  const leave = () => {
    if (doneRef.current) return;
    if (Date.now() - startedAt.current < 8000) {
      doneRef.current = true;
      cb.current.onCancel();
    } else finish();
  };

  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold text-gold">
        <span className="truncate">
          {walk.emoji} {walk.title}
          {duo ? ' · 💞 вдвоём' : ''}
        </span>
        <span>✨ {score}</span>
        <span>{Math.max(0, left)}с</span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-gold transition-all duration-1000 ease-linear"
          style={{ width: `${(Math.max(0, left) / WALK_SECONDS) * 100}%` }}
        />
      </div>
      <div ref={stageRef} className="relative h-[21rem] touch-manipulation overflow-hidden rounded-3xl ring-1 ring-white/20 select-none">
        <WalkScene id={walk.id} tod={tod} />

        {/* поводок */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          <path d="M 29 76 Q 14 74 0 58" fill="none" stroke="#FF6B8B" strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
        </svg>

        {/* пыль из-под лап и следы */}
        {[0, 1, 2].map((i) => (
          <span key={i} style={{ animation: `walk-dust 1.2s ease-out ${i * 0.4}s infinite` }} className="pointer-events-none absolute bottom-6 left-[9%] z-[1] text-lg opacity-0">💨</span>
        ))}
        {duo && ['💞', '💗'].map((h, i) => (
          <span key={h} style={{ animation: `pet-float-up 2.6s ease-out ${i * 1.3}s infinite` }} className="pointer-events-none absolute bottom-40 left-[22%] z-[3] text-xl">{h}</span>
        ))}
        {/* питомец шагает */}
        <div className="pointer-events-none absolute bottom-5 left-[8%] z-[2] w-56 origin-bottom-left scale-[0.62]" style={{ animation: 'walk-bob 0.7s cubic-bezier(.37,0,.63,1) infinite' }}>
          <CutePetAvatar species={species} coat={coat} accessory={accessory} outfit={outfit} mood={wantPotty ? 'hungry' : 'happy'} squish={false} />
        </div>
        {wantPotty && (
          <span style={{ animation: 'pet-pop 0.3s ease-out' }} className="pointer-events-none absolute bottom-[10.5rem] left-[10%] z-[3] rounded-2xl rounded-bl-sm bg-white/90 px-2 py-1 text-[11px] font-medium text-[#2A1B24] shadow">
            Мне надо… 🚽
          </span>
        )}

        {/* встречи по пути */}
        {events.map((e) => (
          <button
            key={e.id}
            type="button"
            onPointerDown={(ev) => tap(e, ev)}
            style={{
              animation: `walk-drift ${e.dur}ms linear forwards`,
              ...(e.air ? { top: `${12 + e.pos * 28}%` } : { bottom: `${6 + e.pos * 9}%` }),
            }}
            className={`absolute z-[4] -translate-x-1/2 rounded-full p-1.5 leading-none drop-shadow-lg active:scale-75 ${
              e.kind === 'treasure'
                ? 'bg-amber-300/30 text-4xl ring-2 ring-amber-300'
                : e.kind === 'potty'
                  ? 'bg-emerald-300/30 text-4xl ring-2 ring-emerald-300'
                  : 'text-3xl'
            }`}
            aria-label={e.label}
          >
            {e.emoji}
          </button>
        ))}

        {pops.map((p) => (
          <span key={p.id} style={{ left: p.x, top: p.y, animation: 'pet-float-up 1s ease-out forwards' }} className="pointer-events-none absolute z-[5] -translate-x-1/2 text-2xl">
            {p.emoji}
          </span>
        ))}

        <div className="pointer-events-none absolute inset-x-0 top-2 z-[6] flex justify-center px-3">
          <span key={caption} style={{ animation: 'pet-pop 0.25s ease-out' }} className="rounded-full bg-ink/80 px-3 py-1 text-center text-[11px] font-medium text-lilac ring-1 ring-gold/30 backdrop-blur">
            {caption}
          </span>
        </div>
        <button
          type="button"
          onClick={leave}
          className="absolute right-2 bottom-2 z-[6] rounded-full bg-black/45 px-3 py-1 text-[11px] text-lilac/85 ring-1 ring-white/20 active:scale-95"
        >
          🏠 Домой
        </button>
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">
        Ловите встречи по пути 🦆, ищите 🎁 и не пропустите 🌳, если малышу срочно надо
      </p>
    </>
  );
}
