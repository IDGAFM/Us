'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Heart, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import playlist from '../lib/playlist.json';
import { SURPRISE } from '../lib/surprise';

export const asset = (p: string) => `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/assets/${p}`;
type Track = { title: string; file: string; cover: string };
const TRACKS = playlist as Track[];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const spin = (on: boolean) => ({ animationPlayState: on ? 'running' : 'paused' } as const);

export function usePlayer() {
  const ref = useRef<HTMLAudioElement>(null);
  const [idx, setIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ cur: 0, dur: 0 });
  const load = (i: number) => {
    const a = ref.current; if (!a) return;
    const n = (i + TRACKS.length) % TRACKS.length;
    setIdx(n); a.src = asset(TRACKS[n].file); a.play().catch(() => {});
  };
  const toggle = () => { const a = ref.current; if (a && idx >= 0) { if (a.paused) a.play(); else a.pause(); } };
  const audio = (
    <audio ref={ref} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => load(idx + 1)}
      onTimeUpdate={(e) => setTime({ cur: e.currentTarget.currentTime, dur: e.currentTarget.duration || 0 })} />
  );
  return {
    audio, idx, playing, time, toggle,
    track: idx >= 0 ? TRACKS[idx] : null,
    play: (i: number) => (i === idx ? toggle() : load(i)),
    next: () => load(idx + 1), prev: () => load(idx - 1),
    seek: (v: number) => { if (ref.current) ref.current.currentTime = v; },
    find: (title: string) => TRACKS.findIndex((t) => t.title === title),
  };
}
export type Player = ReturnType<typeof usePlayer>;

export function PlayerCard({ pl }: { pl: Player }) {
  const t = pl.track;
  return (
    <div className="grid gap-5">
      <div className="rounded-[2rem] bg-plum/70 p-6 text-center ring-1 ring-white/10">
        <div className="mx-auto grid h-52 w-52 animate-[spin_14s_linear_infinite] place-items-center rounded-full shadow-2xl ring-8 ring-ink/80"
          style={{ ...spin(pl.playing), background: t ? `url(${asset(t.cover)}) center/cover` : 'radial-gradient(circle, #FF7A93 0 14%, #150E22 15% 60%, #2B1E40 61%)' }}>
          <div className="h-9 w-9 rounded-full bg-ink ring-4 ring-white/20" />
        </div>
        <p className="mt-5 truncate font-hand text-4xl">{t?.title || 'Выбери песню'}</p>
        <input type="range" min={0} max={pl.time.dur || 1} step={1} value={pl.time.cur} onChange={(e) => pl.seek(+e.target.value)} className="mt-3 w-full accent-coral" aria-label="Перемотка" />
        <div className="flex justify-between text-xs tabular-nums text-lilac/60"><span>{fmt(pl.time.cur)}</span><span>{fmt(pl.time.dur)}</span></div>
        <div className="mt-2 flex items-center justify-center gap-6">
          <button onClick={pl.prev} aria-label="Предыдущая" className="p-2"><SkipBack /></button>
          <button onClick={() => (t ? pl.toggle() : pl.play(0))} aria-label="Играть" className="grid h-16 w-16 place-items-center rounded-full bg-coral text-ink active:scale-95">
            {pl.playing ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
          </button>
          <button onClick={pl.next} aria-label="Следующая" className="p-2"><SkipForward /></button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {TRACKS.map((tr, i) => (
          <button key={tr.file} onClick={() => pl.play(i)} className="text-left">
            <img src={asset(tr.cover)} alt="" loading="lazy" className={`aspect-square w-full rounded-2xl bg-plum object-cover ${pl.idx === i ? 'ring-2 ring-coral' : 'ring-1 ring-white/10'}`} />
            <span className={`mt-1 block truncate text-xs ${pl.idx === i ? 'text-coral' : 'text-lilac/70'}`}>{tr.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function MiniPlayer({ pl }: { pl: Player }) {
  if (!pl.track) return null;
  return (
    <div className="fixed inset-x-0 bottom-[5.25rem] z-40 mx-auto flex w-[min(92vw,420px)] items-center gap-3 rounded-full bg-plum/95 p-2 pr-4 ring-1 ring-white/10 backdrop-blur">
      <img src={asset(pl.track.cover)} alt="" className="h-10 w-10 animate-[spin_14s_linear_infinite] rounded-full object-cover" style={spin(pl.playing)} />
      <span className="min-w-0 flex-1 truncate text-sm">{pl.track.title}</span>
      <button onClick={pl.prev} aria-label="Предыдущая"><SkipBack size={18} /></button>
      <button onClick={pl.toggle} aria-label="Играть">{pl.playing ? <Pause size={22} /> : <Play size={22} />}</button>
      <button onClick={pl.next} aria-label="Следующая"><SkipForward size={18} /></button>
    </div>
  );
}

export function HeartsRain({ onDone, n = 26 }: { onDone: () => void; n?: number }) {
  const rm = useReducedMotion();
  const hearts = useMemo(() => Array.from({ length: n }, (_, i) => ({ x: Math.random() * 100, s: 16 + Math.random() * 30, d: 5 + Math.random() * 4, w: Math.random() * 3, c: ['#FF7A93', '#FFD58A', '#EADCFF'][i % 3] })), [n]);
  useEffect(() => { const t = setTimeout(onDone, 10000); return () => clearTimeout(t); }, [onDone]);
  if (rm) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {hearts.map((h, i) => (
        <motion.span key={i} className="absolute bottom-[-40px]" style={{ left: `${h.x}%` }}
          initial={{ y: 0, opacity: 0 }} animate={{ y: '-115vh', opacity: [0, 1, 1, 0] }} transition={{ duration: h.d, delay: h.w, ease: 'easeOut' }}>
          <Heart size={h.s} fill={h.c} color={h.c} />
        </motion.span>
      ))}
    </div>
  );
}

function LoveWords() {
  const words = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ x: (i * 37) % 92, d: 16 + ((i * 3) % 10), w: -i * 1.7 })), []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {words.map((w, i) => (
        <span key={i} className="absolute bottom-0" style={{ left: `${w.x}%`, animation: `rise ${w.d}s linear ${w.w}s infinite` }}>
          <span className="inline-block whitespace-nowrap font-hand text-3xl text-coral" style={{ animation: 'sway 5s ease-in-out infinite alternate', textShadow: '0 0 12px #fff8' }}>I Love You</span>
        </span>
      ))}
    </div>
  );
}

export function Surprise({ pl, onClose }: { pl: Player; onClose: () => void }) {
  const [yes, setYes] = useState(false);
  const [rain, setRain] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => { const i = pl.find(SURPRISE.song); if (i >= 0 && pl.idx !== i) pl.play(i); }, []); // eslint-disable-line
  const dodge = () => setPos({ x: (Math.random() - 0.5) * 220, y: (Math.random() - 0.5) * 140 });
  return (
    <motion.div className="fixed inset-0 z-[60] overflow-hidden bg-ink" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <video src={asset('vid.mp4')} autoPlay loop muted playsInline className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/60 via-transparent to-ink/80" />
      <LoveWords />
      <button
        type="button"
        onClick={onClose}
        aria-label="Закрыть"
        className="absolute right-4 top-[max(1.25rem,env(safe-area-inset-top))] z-50 grid h-11 w-11 touch-manipulation place-items-center rounded-full border border-white/25 bg-white/10 text-white active:scale-90"
      >
        <X size={20} />
      </button>
      <div className="relative z-10 mx-auto grid h-full max-w-lg content-center justify-items-center gap-6 px-6 text-center">
        <Heart className="fill-coral text-coral" size={44} />
        <h1 className="whitespace-pre-line font-hand text-5xl leading-[3.2rem] text-lilac sm:text-6xl">{SURPRISE.title}</h1>
        <p className="text-lilac/70">{SURPRISE.sub}</p>
        <div className="mt-4 flex items-center gap-4">
          <button className="rounded-2xl bg-coral px-6 py-3 font-semibold text-ink active:scale-95" onClick={() => { setYes(true); setRain(true); }}>{SURPRISE.yes}</button>
          <motion.button animate={pos} onPointerEnter={dodge} onClick={dodge} className="rounded-2xl px-6 py-3 ring-1 ring-white/25">{SURPRISE.no}</motion.button>
        </div>
      </div>
      {rain && <HeartsRain onDone={() => setRain(false)} />}
      <AnimatePresence>
        {yes && (
          <motion.div className="absolute inset-0 z-20 grid place-items-center bg-black/60 px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setYes(false)}>
            <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()} className="max-h-[85vh] max-w-md overflow-auto rounded-[2rem] bg-plum p-7 text-center ring-1 ring-white/15">
              <h2 className="font-hand text-4xl text-coral">{SURPRISE.replyTitle}</h2>
              <div className="mt-4 grid gap-3 text-lilac/90">{SURPRISE.reply.map((r) => <p key={r}>{r}</p>)}</div>
              <button className="mt-6 rounded-2xl bg-coral px-6 py-3 font-semibold text-ink" onClick={() => setYes(false)}>Закрыть</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
