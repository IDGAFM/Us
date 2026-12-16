'use client';
import { useEffect, useRef, useState } from 'react';

type Props = { kind: 'timing' | 'tap' | 'rps'; title: string; hint: string; zone?: number; time?: number; onDone: (win: boolean) => void };

/** Две короткие мини-игры: «поймать момент» и «быстро жать». Исход меняет только пару реплик. */
export function Minigame({ kind, title, hint, zone = 0.16, time = 6, onDone }: Props) {
  const [pos, setPos] = useState(0);
  const [prog, setProg] = useState(0);
  const [left, setLeft] = useState(time);
  const [res, setRes] = useState<null | boolean>(null);
  const center = useRef(0.3 + Math.random() * 0.4);
  const st = useRef({ pos: 0, prog: 0, left: time, res: null as null | boolean });

  const finish = (win: boolean) => {
    if (st.current.res !== null) return;
    st.current.res = win;
    setRes(win);
    setTimeout(() => onDone(win), 1100);
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (st.current.res === null) {
        if (kind === 'timing') {
          st.current.pos = 0.5 + 0.5 * Math.sin(t / 380);
          setPos(st.current.pos);
        } else {
          st.current.prog = Math.max(0, st.current.prog - 0.22 * dt);
          st.current.left -= dt;
          setProg(st.current.prog);
          setLeft(Math.max(0, st.current.left));
          if (st.current.left <= 0) finish(false);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [duel, setDuel] = useState<{ me: number; foe: number; text: string } | null>(null);
  const HAND = ['✊', '✌️', '✋'];
  const throwHand = (me: number) => {
    if (st.current.res !== null || duel) return;
    const foe = Math.floor(Math.random() * 3);
    if (me === foe) {
      setDuel({ me, foe, text: 'Ничья! Ещё раз.' });
      setTimeout(() => setDuel(null), 900);
      return;
    }
    const win = (me - foe + 3) % 3 === 1;
    setDuel({ me, foe, text: win ? 'Ты выиграл!' : 'Проиграл...' });
    finish(win);
  };

  const press = () => {
    if (kind === 'rps') return;
    if (st.current.res !== null) return;
    if (kind === 'timing') finish(Math.abs(st.current.pos - center.current) <= zone / 2);
    else {
      st.current.prog = Math.min(1, st.current.prog + 0.1);
      setProg(st.current.prog);
      if (st.current.prog >= 1) finish(true);
    }
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rounded-3xl bg-[#120e1e] p-5 text-center ring-2 ring-[#6d5aa8]">
      <p className="font-hand text-3xl text-lilac">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs text-lilac/65">{hint}</p>
      {kind === 'rps' && (
        <div className="mx-auto mt-5 max-w-sm">
          <p className="mb-3 text-4xl">{duel ? `${HAND[duel.me]}  vs  ${HAND[duel.foe]}` : '❔  vs  ❔'}</p>
          <div className="grid grid-cols-3 gap-2">
            {HAND.map((h, i) => (
              <button key={h} type="button" onClick={() => throwHand(i)} className="rounded-2xl bg-white/10 py-4 text-3xl ring-1 ring-white/20 active:scale-90">
                {h}
              </button>
            ))}
          </div>
          {duel && <p className="mt-3 font-mono text-sm text-lilac">{duel.text}</p>}
        </div>
      )}
      <div className={`relative mx-auto mt-5 h-8 max-w-sm overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/20 ${kind === 'rps' ? 'hidden' : ''}`}>
        {kind === 'timing' ? (
          <>
            <div className="absolute inset-y-0 bg-emerald-400/50" style={{ left: `${(center.current - zone / 2) * 100}%`, width: `${zone * 100}%` }} />
            <div className="absolute inset-y-0 w-1.5 bg-coral" style={{ left: `calc(${pos * 100}% - 3px)` }} />
          </>
        ) : (
          <div className="h-full bg-coral transition-[width] duration-75" style={{ width: `${prog * 100}%` }} />
        )}
      </div>
      {kind === 'tap' && <p className="mt-2 font-mono text-xs text-lilac/60">осталось {left.toFixed(1)} c</p>}
      <button
        type="button"
        onClick={press}
        disabled={res !== null}
        className={`${kind === 'rps' ? 'hidden ' : ''}mx-auto mt-5 block w-full max-w-sm rounded-2xl bg-coral py-4 text-base font-bold text-ink active:scale-95 disabled:opacity-60`}
      >
        {kind === 'timing' ? 'Сейчас!' : 'Жми, жми, жми!'}
      </button>
      {res !== null && kind !== 'rps' && <p className="mt-3 font-mono text-sm text-lilac">{res ? 'Получилось!' : 'Не вышло...'}</p>}
    </div>
  );
}
