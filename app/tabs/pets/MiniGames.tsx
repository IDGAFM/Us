import { useEffect, useRef, useState } from 'react';

/* ───────────────────── МИНИ-ИГРЫ ───────────────────── */
export type GameKind = 'toy' | 'cups' | 'memory' | 'rain';
export const GAMES: { id: GameKind; emoji: string; title: string; hint: string }[] = [
  { id: 'toy', emoji: '🧶', title: 'Поймай игрушку', hint: 'Реакция и комбо' },
  { id: 'cups', emoji: '🥤', title: 'Где вкусняшка?', hint: 'Следи за стаканчиками' },
  { id: 'memory', emoji: '🃏', title: 'Мемори', hint: 'Найди все пары' },
  { id: 'rain', emoji: '🥷', title: 'Ниндзя-вкусняшки', hint: 'Режь свайпом, без бомб' },
];

export const gameArea =
  'relative h-[22rem] touch-manipulation overflow-hidden rounded-3xl ring-1 ring-white/20 select-none';
export const gameBg =
  'radial-gradient(120% 105% at 50% 0%, rgba(255, 196, 120, 0.22) 0%, rgba(44, 27, 68, 0.95) 64%, rgba(21, 14, 36, 1) 100%)';

export function CupsGame({ treat, onDone }: { treat: string; onDone: (s: number) => void }) {
  const [round, setRound] = useState(1);
  const [slots, setSlots] = useState([0, 1, 2]); // slots[cup] = позиция
  const [target, setTarget] = useState(1);
  const [phase, setPhase] = useState<'show' | 'shuffle' | 'pick' | 'reveal'>('show');
  const [picked, setPicked] = useState<number | null>(null);
  const score = useRef(0);
  const alive = useRef(true);

  useEffect(() => () => {
    alive.current = false;
  }, []);

  useEffect(() => {
    setPhase('show');
    setPicked(null);
    setTarget(Math.floor(Math.random() * 3));
    const swaps = 4 + round * 2;
    const ms = Math.max(240, 520 - round * 90);
    const timers: ReturnType<typeof setTimeout>[] = [setTimeout(() => setPhase('shuffle'), 1100)];
    for (let i = 0; i < swaps; i++) {
      timers.push(
        setTimeout(
          () =>
            setSlots((prev) => {
              const a = Math.floor(Math.random() * 3);
              const b = (a + 1 + Math.floor(Math.random() * 2)) % 3;
              const next = [...prev];
              [next[a], next[b]] = [next[b], next[a]];
              return next;
            }),
          1200 + i * ms
        )
      );
    }
    timers.push(setTimeout(() => setPhase('pick'), 1300 + swaps * ms));
    return () => timers.forEach(clearTimeout);
  }, [round]);

  const pick = (cup: number) => {
    if (phase !== 'pick') return;
    setPicked(cup);
    setPhase('reveal');
    if (cup === target) score.current += 6 + round * 2;
    setTimeout(() => {
      if (!alive.current) return;
      if (round >= 3) onDone(score.current);
      else setRound((r) => r + 1);
    }, 1000);
  };

  const title =
    phase === 'show' ? 'Запомни, где вкусняшка!' : phase === 'shuffle' ? 'Следи внимательно…' : phase === 'pick' ? 'Где она?' : picked === target ? 'Угадал! 🎉' : 'Не там 🙈';

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>{title}</span>
        <span>Раунд {round}/3</span>
      </div>
      <div className={gameArea} style={{ background: gameBg }}>
        {[0, 1, 2].map((cup) => {
          const lifted = (phase === 'show' && cup === target) || (phase === 'reveal' && (cup === target || cup === picked));
          return (
            <div
              key={cup}
              onPointerDown={() => pick(cup)}
              style={{ left: `${slots[cup] * 33.3 + 3}%` }}
              className="absolute top-[38%] h-28 w-[28%] transition-all duration-300"
            >
              {cup === target && <div className="absolute inset-x-0 bottom-0 text-center text-4xl">{treat}</div>}
              <div
                style={{ transform: lifted ? 'translateY(-40px)' : 'translateY(0)' }}
                className="absolute inset-x-0 bottom-0 h-24 rounded-t-lg rounded-b-[2rem] bg-gradient-to-b from-coral to-[#C4506A] shadow-lg ring-1 ring-white/20 transition-transform duration-300"
              />
            </div>
          );
        })}
      </div>
    </>
  );
}

export function MemoryGame({ onDone }: { onDone: (s: number) => void }) {
  const [cards] = useState(() => {
    const pool = ['🐟', '🦴', '🥕', '🍓', '🧶', '🎾', '🍯', '🧀', '🦋'].sort(() => Math.random() - 0.5).slice(0, 6);
    return [...pool, ...pool].sort(() => Math.random() - 0.5);
  });
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);

  const flip = (i: number) => {
    if (open.length >= 2 || open.includes(i) || done.includes(i)) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length < 2) return;
    setMoves((m) => m + 1);
    const ok = cards[next[0]] === cards[next[1]];
    setTimeout(
      () => {
        if (ok) {
          const nd = [...done, ...next];
          setDone(nd);
          if (nd.length === cards.length) setTimeout(() => onDone(Math.max(6, 30 - Math.max(0, moves + 1 - 6) * 2)), 500);
        }
        setOpen([]);
      },
      ok ? 350 : 800
    );
  };

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>Найди все пары</span>
        <span>Ходов: {moves}</span>
      </div>
      <div className={`${gameArea} grid grid-cols-3 gap-2 p-3`} style={{ background: gameBg }}>
        {cards.map((e, i) => {
          const shown = open.includes(i) || done.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => flip(i)}
              className={`grid place-items-center rounded-2xl text-4xl ring-1 transition active:scale-95 ${
                done.includes(i) ? 'bg-emerald-400/20 ring-emerald-400/40' : shown ? 'bg-white/15 ring-white/30' : 'bg-coral/25 ring-coral/40'
              }`}
            >
              {shown ? e : '❔'}
            </button>
          );
        })}
      </div>
    </>
  );
}

export const NINJA_SECONDS = 25;

export interface NinjaItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  emoji: string;
  bomb: boolean;
  dead: boolean;
}
export interface NinjaHalf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  emoji: string;
  side: -1 | 0 | 1; // 0 — взрыв
  ttl: number;
}

export function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Fruit Ninja: фрукты летят вверх, режь их свайпом; бомбы нельзя, 3 пропуска — конец */
export function RainGame({ good, onDone }: { good: string[]; onDone: (s: number) => void }) {
  const cvs = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const [hud, setHud] = useState({ score: 0, lives: 3, left: NINJA_SECONDS });
  const [note, setNote] = useState('');

  useEffect(() => {
    const canvas = cvs.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const pool = [...good, '🍎', '🍉', '🍓', '🍊', '🍋'];
    const R = 26;
    const G = H * 2.6;
    let items: NinjaItem[] = [];
    let halves: NinjaHalf[] = [];
    let trail: { x: number; y: number; t: number }[] = [];
    let score = 0;
    let lives = 3;
    let stroke = 0;
    let down = false;
    let ended = false;
    let flashT = 0;
    let lastPt = { x: 0, y: 0 };
    const t0 = performance.now();
    let last = t0;
    let lastHud = 0;
    let nextSpawn = t0 + 500;
    let raf = 0;
    let noteTimer: ReturnType<typeof setTimeout> | undefined;

    const syncHud = (now: number) =>
      setHud({
        score: Math.max(0, score),
        lives: Math.max(0, lives),
        left: Math.max(0, Math.ceil(NINJA_SECONDS - (now - t0) / 1000)),
      });

    const finish = () => {
      if (ended) return;
      ended = true;
      setTimeout(() => doneRef.current(Math.max(0, Math.min(30, score))), 350);
    };

    const spawn = () => {
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const bomb = Math.random() < 0.16;
        const x = R * 2 + Math.random() * (W - R * 4);
        const vy = -Math.sqrt(2 * G * H * (0.55 + Math.random() * 0.3));
        const flight = (-2 * vy) / G;
        const vx = (W / 2 + (Math.random() - 0.5) * W * 0.5 - x) / flight;
        items.push({
          x,
          y: H + R,
          vx,
          vy,
          rot: 0,
          vr: (Math.random() - 0.5) * 6,
          emoji: bomb ? '💣' : pool[Math.floor(Math.random() * pool.length)],
          bomb,
          dead: false,
        });
      }
    };

    const say = (text: string) => {
      setNote(text);
      if (noteTimer) clearTimeout(noteTimer);
      noteTimer = setTimeout(() => setNote(''), 700);
    };

    const slice = (it: NinjaItem) => {
      it.dead = true;
      if (it.bomb) {
        score = Math.max(0, score - 3);
        stroke = 0;
        flashT = 1;
        halves.push({ x: it.x, y: it.y, vx: 0, vy: 0, rot: 0, vr: 0, emoji: '💥', side: 0, ttl: 0.45 });
        say('Бум! −3');
        try {
          navigator.vibrate?.(60);
        } catch {
          /* ignore */
        }
      } else {
        stroke++;
        score += stroke >= 3 ? 2 : 1;
        for (const side of [-1, 1] as const) {
          halves.push({
            x: it.x,
            y: it.y,
            vx: it.vx + side * 90,
            vy: it.vy * 0.4 - 60,
            rot: it.rot,
            vr: side * 5,
            emoji: it.emoji,
            side,
            ttl: 2,
          });
        }
        if (stroke >= 3) say(`Комбо ×${stroke}!`);
        try {
          navigator.vibrate?.(8);
        } catch {
          /* ignore */
        }
      }
      syncHud(performance.now());
    };

    const cut = (ax: number, ay: number, bx: number, by: number) => {
      for (const it of items) if (!it.dead && distSeg(it.x, it.y, ax, ay, bx, by) < R + 6) slice(it);
    };

    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      down = true;
      stroke = 0;
      const p = pos(e);
      lastPt = p;
      trail.push({ ...p, t: performance.now() });
      cut(p.x, p.y, p.x, p.y);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const p = pos(e);
      trail.push({ ...p, t: performance.now() });
      cut(lastPt.x, lastPt.y, p.x, p.y);
      lastPt = p;
    };
    const onUp = () => {
      down = false;
      stroke = 0;
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      if (!ended) {
        if (now >= nextSpawn) {
          spawn();
          nextSpawn = now + 650 + Math.random() * 450;
        }
        if ((now - t0) / 1000 >= NINJA_SECONDS || lives <= 0) finish();
      }

      for (const it of items) {
        it.vy += G * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.rot += it.vr * dt;
        if (!it.dead && it.vy > 0 && it.y > H + R + 4) {
          it.dead = true;
          if (!it.bomb && !ended) {
            lives--;
            syncHud(now);
          }
        }
      }
      items = items.filter((i) => !i.dead);
      for (const h of halves) {
        h.vy += G * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.rot += h.vr * dt;
        h.ttl -= dt;
      }
      halves = halves.filter((h) => h.ttl > 0 && h.y < H + 60);
      trail = trail.filter((p) => now - p.t < 200);
      flashT = Math.max(0, flashT - dt * 2.5);
      if (now - lastHud > 250) {
        lastHud = now;
        syncHud(now);
      }

      ctx.clearRect(0, 0, W, H);
      ctx.font = `${R * 1.8}px serif`;
      for (const it of items) {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.rot);
        if (it.bomb) {
          ctx.shadowColor = 'rgba(255,80,80,0.9)';
          ctx.shadowBlur = 14;
        }
        ctx.fillText(it.emoji, 0, 0);
        ctx.restore();
      }
      for (const h of halves) {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rot);
        if (h.side !== 0) {
          ctx.beginPath();
          ctx.rect(h.side < 0 ? -R * 1.1 : 0, -R * 1.1, R * 1.1, R * 2.2);
          ctx.clip();
        } else {
          ctx.scale(1.6, 1.6);
        }
        ctx.globalAlpha = Math.min(1, h.ttl * 2);
        ctx.fillText(h.emoji, 0, 0);
        ctx.restore();
      }
      if (trail.length > 1) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < trail.length; i++) {
          const age = (now - trail[i].t) / 200;
          ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.9 - age)})`;
          ctx.lineWidth = 5 * (1 - age) + 1;
          ctx.beginPath();
          ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
          ctx.lineTo(trail[i].x, trail[i].y);
          ctx.stroke();
        }
      }
      if (flashT > 0) {
        ctx.fillStyle = `rgba(255,60,60,${flashT * 0.35})`;
        ctx.fillRect(0, 0, W, H);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      if (noteTimer) clearTimeout(noteTimer);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, []);

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>🍉 Очки: {hud.score}</span>
        <span>
          {'❤️'.repeat(hud.lives)}
          {'🖤'.repeat(3 - hud.lives)}
        </span>
        <span>{hud.left}с</span>
      </div>
      <div className={gameArea} style={{ background: gameBg }}>
        <canvas ref={cvs} className="absolute inset-0 h-full w-full touch-none" />
        {note && (
          <div className="pointer-events-none absolute inset-x-0 top-3 text-center font-hand text-3xl text-coral">
            {note}
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">
        Режь свайпом, 3 фрукта подряд — комбо. 💣 не трогай, пропустишь 3 — конец
      </p>
    </>
  );
}
