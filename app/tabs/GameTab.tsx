'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, Flashlight, Heart, Lock, Play, RotateCcw } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { roomSocket, useLive } from '../shared/hooks';
import { VW, VH } from './game/gfx';
import { makeWorld, loadScene, applyActs, applyFx, update, render, tapAt, nudge, setTalk } from './game/engine';
import { CHAPTERS } from './game/chapters';
import { NAMES } from './game/names';
import { Chat } from './game/Chat';
import { Minigame } from './game/Minigame';
import { FootballGame } from './game/FootballGame';
import { Portrait } from './game/Portrait';
import type { Beat, ChapterDef, Hotspot, World } from './game/types';
import { notifyError } from '../components/Feedback';

/* ───────────────────────── Прогресс (общий, в settings) ───────────────────────── */
// Ключ pixel_* не попадает в fetchSettingsLight, лишний egress главная не получает.
const KEY = 'pixel_story_progress';
type Progress = { done: number[] };

async function readProgress(): Promise<Progress> {
  try {
    const { data } = await sb.from('settings').select('value').eq('key', KEY).maybeSingle();
    const p = data?.value ? (JSON.parse(data.value) as Partial<Progress>) : null;
    const done = Array.isArray(p?.done) ? p.done.filter((n): n is number => typeof n === 'number') : [];
    return { done };
  } catch {
    return { done: [] };
  }
}

async function markDone(id: number) {
  const p = await readProgress();
  if (p.done.includes(id)) return;
  const next: Progress = { done: [...p.done, id].sort((a, b) => a - b) };
  const { error } = await sb.from('settings').upsert({ key: KEY, value: JSON.stringify(next) });
  if (!error) roomSocket.broadcastSync('settings');
}

const PANEL = { boxShadow: '0 0 0 2px #0b0820, 0 0 0 4px #6d5aa8' } as const;
const WHO_COLOR: Record<string, string> = { me: '#ff8aa6', him: '#9fb0ff', cam: '#8ad0c0', sis: '#f3d36b' };

type Note = { who?: string; text: string };

export function GameTab({ me }: { me: string }) {
  void me;
  const [prog, reload] = useLive<Progress>('settings', readProgress, { done: [] });
  const [chapter, setChapter] = useState<ChapterDef | null>(null);
  const [cur, setCur] = useState<Beat | null>(null);
  const [typed, setTyped] = useState(0);
  const [finished, setFinished] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [tick, setTick] = useState(0);
  const [caption, setCaption] = useState<{ title: string; sub: string } | null>(null);
  const [items, setItems] = useState<Array<{ icon: string; name: string }>>([]);

  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<World>(makeWorld());
  const beatsRef = useRef<Beat[]>([]);
  const idxRef = useRef(0);
  const chapterRef = useRef<ChapterDef | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const capTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countRef = useRef<Record<string, number>>({});
  const useHsRef = useRef<(h: Hotspot) => void>(() => undefined);
  const pauseRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  const bump = () => setTick((n) => n + 1);

  /* ── Цикл отрисовки ── */
  useEffect(() => {
    if (!chapter) return undefined;
    const cv = cvRef.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return undefined;
    g.imageSmoothingEnabled = false;
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const w = worldRef.current;
      const arrived = update(w, dt);
      if (arrived) useHsRef.current(arrived);
      if (!pauseRef.current) render(g, w, t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [chapter]);

  useEffect(() => () => { clearTimer(); if (capTimer.current) clearTimeout(capTimer.current); }, []);

  /* ── Печатная машинка ── */
  const text = cur && (cur.t === 'say' || cur.t === 'choice') ? cur.text : '';
  useEffect(() => {
    if (!text || typed >= text.length) return undefined;
    const t = setTimeout(() => setTyped((n) => n + 1), 20);
    return () => clearTimeout(t);
  }, [text, typed]);

  /* ── Бегунок по сценарию ── */
  const finish = async () => {
    setFinished(true);
    const ch = chapterRef.current;
    if (!ch) return;
    try {
      await markDone(ch.id);
      await reload();
    } catch {
      notifyError('Не получилось сохранить прогресс. Проверьте интернет и попробуйте ещё раз');
    }
  };

  const enter = (i: number) => {
    clearTimer();
    const b = beatsRef.current[i];
    idxRef.current = i;
    const w = worldRef.current;
    const now = performance.now();
    if (!b) { void finish(); return; }
    setTyped(0);
    setCur(b);
    setNote(null);
    pauseRef.current = b.t === 'chat' || b.t === 'game';
    switch (b.t) {
      case 'scene': {
        loadScene(w, b.id, b.acts, now, b.focus);
        setTalk(w);
        if (capTimer.current) clearTimeout(capTimer.current);
        if (b.caption) {
          setCaption({ title: b.caption, sub: w.scene.name });
          capTimer.current = setTimeout(() => setCaption(null), 2600);
        }
        enter(i + 1);
        break;
      }
      case 'say':
        applyActs(w, b.acts, now);
        if (b.focus) w.focus = b.focus;
        applyFx(w, b.fx, now);
        setTalk(w, b.who);
        break;
      case 'choice':
        setTalk(w, b.who);
        break;
      case 'act':
        applyActs(w, b.acts, now);
        if (b.focus) w.focus = b.focus;
        applyFx(w, b.fx, now);
        setTalk(w);
        timerRef.current = setTimeout(() => enter(i + 1), b.wait ?? 900);
        break;
      case 'explore': {
        setTalk(w);
        const a = w.actors[b.as];
        if (!a.show) { a.show = true; a.x = w.scene.spawn.x; a.y = w.scene.spawn.y; a.tx = a.x; a.ty = a.y; }
        w.ctl = b.as; w.focus = b.as; w.explore = true; w.pending = null;
        countRef.current = {};
        setNote({ text: b.intro ?? 'Касайся земли, чтобы ходить. Нажимай на предметы, чтобы рассмотреть.' });
        break;
      }
      case 'game':
      case 'chat':
        setTalk(w);
        w.ctl = null; w.explore = false;
        break;
      case 'end':
        void finish();
        break;
    }
  };

  const start = (ch: ChapterDef) => {
    clearTimer();
    worldRef.current = makeWorld();
    beatsRef.current = [...ch.beats];
    chapterRef.current = ch;
    setChapter(ch);
    setFinished(false);
    setItems([]);
    setCaption(null);
    enter(0);
  };

  const closeChapter = () => {
    clearTimer();
    setChapter(null);
    setCur(null);
    setFinished(false);
  };

  const advance = () => {
    const b = cur;
    if (!b || finished) return;
    if (b.t === 'say') {
      if (typed < b.text.length) { setTyped(b.text.length); return; }
      enter(idxRef.current + 1);
    } else if (b.t === 'act') {
      enter(idxRef.current + 1);
    }
  };

  const insertAndGo = (then: Beat[]) => {
    beatsRef.current.splice(idxRef.current + 1, 0, ...then);
    enter(idxRef.current + 1);
  };

  /* ── Исследование: нажатия на предметы ── */
  const useHotspot = (hs: Hotspot) => {
    const w = worldRef.current;
    const b = beatsRef.current[idxRef.current];
    if (!w.ctl || !b || b.t !== 'explore') return;
    const now = performance.now();
    const a = w.actors[w.ctl];
    const unmet = (hs.needs ?? []).filter((n) => !w.used.has(n));
    if (unmet.length) { setNote({ text: hs.locked ?? 'Пока рано.' }); return; }
    if (hs.light && !w.light) { setNote({ text: hs.locked ?? 'Слишком темно.' }); return; }
    const lines = w.ctl === 'him' && hs.him ? hs.him : hs.text;
    const k = countRef.current[hs.id] ?? 0;
    countRef.current[hs.id] = k + 1;
    w.used.add(hs.id);
    if (hs.emote) { a.emote = hs.emote; a.emoteUntil = now + 2200; }
    applyFx(w, hs.fx, now, { x: hs.x + hs.w / 2, y: hs.y + 4 });
    if (hs.hold !== undefined) a.hold = hs.hold;
    const g = hs.give;
    if (g) setItems((it) => (it.some((x) => x.name === g.name) ? it : [...it, g]));
    setNote({ who: hs.who, text: lines[k % lines.length] ?? '' });
    bump();
  };
  useHsRef.current = useHotspot;

  const exploreBeat = cur && cur.t === 'explore' ? cur : null;
  const needLeft = exploreBeat ? exploreBeat.need.filter((n) => !worldRef.current.used.has(n)) : [];
  const exploreReady = !!exploreBeat && needLeft.length === 0;

  const onCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const w = worldRef.current;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * VW + Math.round(w.camX);
    const y = ((e.clientY - r.top) / r.height) * VH;
    if (w.explore) tapAt(w, x, y);
    else advance();
  };

  /* ── Клавиатура ── */
  useEffect(() => {
    if (!chapter) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const w = worldRef.current;
      const k = e.key.toLowerCase();
      if (w.explore) {
        if (k === 'arrowleft' || k === 'a') nudge(w, -40, 0);
        else if (k === 'arrowright' || k === 'd') nudge(w, 40, 0);
        else if (k === 'arrowup' || k === 'w') nudge(w, 0, -14);
        else if (k === 'arrowdown' || k === 's') nudge(w, 0, 14);
        else return;
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chapter]);

  void tick;

  /* ───────── Меню глав ───────── */
  if (!chapter) {
    return (
      <div className="space-y-3">
        <div className="px-1">
          <p className="font-hand text-4xl leading-none text-lilac">Наша история</p>
          <p className="mt-1.5 text-xs text-lilac/60">Пиксельная игра по вашей истории: ходи по сценам, трогай предметы, отвечай в чатах.</p>
        </div>
        <div className="space-y-2">
          {CHAPTERS.map((ch) => {
            const done = prog.done.includes(ch.id);
            const open = ch.id === 1 || prog.done.includes(ch.id - 1);
            return (
              <button
                key={ch.id}
                type="button"
                disabled={!open}
                onClick={() => start(ch)}
                className={`flex w-full items-center gap-3 rounded-3xl p-3.5 text-left ring-1 transition active:scale-[0.98] ${
                  open ? 'bg-white/5 ring-white/10 hover:bg-white/10' : 'bg-white/[0.02] opacity-50 ring-white/5'
                }`}
              >
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl font-mono text-sm font-bold ${
                    done ? 'bg-emerald-400/15 text-emerald-300' : open ? 'bg-coral/15 text-coral' : 'bg-white/5 text-lilac/60'
                  }`}
                >
                  {done ? <Check size={18} /> : open ? <Play size={16} /> : <Lock size={15} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-lilac">
                    {ch.id}. {ch.title}
                  </span>
                  <span className="block text-xs text-lilac/55">{ch.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ───────── Игра ───────── */
  const w = worldRef.current;
  const inChat = cur?.t === 'chat';
  const inGame = cur?.t === 'game';
  const say = cur && cur.t === 'say' ? cur : null;
  const choice = cur && cur.t === 'choice' ? cur : null;
  const talking = say ?? choice;
  const full = talking ? talking.text.slice(0, typed) : '';
  const ready = !!talking && typed >= talking.text.length;
  const who = talking?.who;
  const whoName = who ? (NAMES[who] ?? who) : '';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={closeChapter}
          className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs text-lilac/70 ring-1 ring-white/10 active:scale-95"
        >
          <ArrowLeft size={14} /> Главы
        </button>
        <span className="font-mono text-xs text-lilac/55">
          {chapter.id}. {chapter.title}
        </span>
      </div>

      {inChat && cur.t === 'chat' && (
        <Chat key={idxRef.current} title={cur.title} sub={cur.sub} avatar={cur.avatar} msgs={cur.msgs} onDone={() => enter(idxRef.current + 1)} />
      )}
      {inGame && cur.t === 'game' && cur.kind === 'football' && (
        <FootballGame key={idxRef.current} onDone={(win) => insertAndGo(win ? cur.win : cur.lose)} />
      )}
      {inGame && cur.t === 'game' && cur.kind !== 'football' && (
        <Minigame
          key={idxRef.current}
          kind={cur.kind}
          title={cur.title}
          hint={cur.hint}
          zone={cur.zone}
          time={cur.time}
          onDone={(win) => insertAndGo(win ? cur.win : cur.lose)}
        />
      )}

      <div className={`relative overflow-hidden rounded-3xl ${inChat || inGame ? 'hidden' : ''}`} style={PANEL}>
        <canvas
          ref={cvRef}
          width={VW}
          height={VH}
          onPointerDown={onCanvasDown}
          className="block aspect-[16/9] w-full touch-none bg-ink"
          style={{ imageRendering: 'pixelated' }}
        />
        <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-black/55 px-2 py-0.5 font-mono text-xs text-lilac/80">{w.scene.name}</span>
          {items.map((it) => (
            <span key={it.name} className="rounded-md bg-black/55 px-2 py-0.5 text-xs text-lilac">
              {it.icon} {it.name}
            </span>
          ))}
        </div>
        {exploreBeat?.torch && (
          <button
            type="button"
            onClick={() => { applyFx(worldRef.current, 'light', performance.now()); bump(); }}
            className={`absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-xl ring-1 transition active:scale-90 ${
              w.light ? 'bg-amber-300 text-ink ring-amber-100' : 'bg-black/60 text-lilac ring-white/30'
            }`}
            aria-label="Фонарик"
          >
            <Flashlight size={16} />
          </button>
        )}
        <AnimatePresence>
          {caption && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-0 grid place-items-center bg-black/55"
            >
              <div className="text-center">
                <p className="font-hand text-3xl text-lilac">{caption.title}</p>
                <p className="mt-1 font-mono text-xs uppercase tracking-widest text-lilac/55">{caption.sub}</p>
              </div>
            </motion.div>
          )}
          {finished && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 grid place-items-center bg-ink/85 backdrop-blur-sm"
            >
              <div className="text-center">
                <Heart className="mx-auto mb-2 text-coral" size={28} fill="currentColor" />
                <p className="font-hand text-3xl text-lilac">Глава {chapter.id} пройдена</p>
                <div className="mt-3 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => start(chapter)}
                    className="flex items-center gap-1.5 rounded-2xl bg-white/10 px-4 py-2 text-xs text-lilac ring-1 ring-white/15 active:scale-95"
                  >
                    <RotateCcw size={13} /> Заново
                  </button>
                  <button
                    type="button"
                    onClick={closeChapter}
                    className="rounded-2xl bg-coral px-4 py-2 text-xs font-semibold text-ink active:scale-95"
                  >
                    К главам
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Реплика / рассказчик */}
      {talking && !inChat && !inGame && (
        <div
          role="button"
          tabIndex={0}
          onClick={advance}
          onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && advance()}
          className="flex min-h-[7.5rem] cursor-pointer select-none items-start gap-3 rounded-2xl bg-[#120e1e] p-3.5 font-mono text-sm leading-relaxed"
          style={PANEL}
        >
          {who && <Portrait id={who} />}
          <div className="min-w-0 flex-1">
            {who && (
              <p className="mb-1 text-xs font-bold" style={{ color: WHO_COLOR[who] ?? '#ffd27a' }}>
                {whoName}
              </p>
            )}
            <p className={who ? 'text-lilac' : 'italic text-lilac/80'}>
              {full}
              {ready && !choice && !finished && <span className="ml-1 animate-pulse text-coral">▼</span>}
            </p>
          </div>
        </div>
      )}

      {choice && ready && !finished && (
        <div className="space-y-2">
          {choice.options.map((o) => (
            <button
              key={o.text}
              type="button"
              onClick={() => insertAndGo(o.then)}
              className="w-full rounded-2xl bg-coral/15 px-4 py-3 text-left font-mono text-sm text-lilac ring-1 ring-coral/50 transition active:scale-[0.98]"
            >
              ▸ {o.text}
            </button>
          ))}
        </div>
      )}

      {/* Исследование: цель, заметка, кнопка дальше */}
      {exploreBeat && !finished && (
        <div className="space-y-2">
          <div className="rounded-2xl bg-[#120e1e] p-3.5 font-mono text-sm leading-relaxed" style={PANEL}>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-coral">Цель: {exploreBeat.goal}</p>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {exploreBeat.need.map((id) => {
                const h = w.scene.hotspots.find((x) => x.id === id);
                const ok = w.used.has(id);
                return (
                  <span
                    key={id}
                    className={`rounded-lg px-2 py-0.5 text-xs ring-1 ${ok ? 'bg-emerald-400/15 text-emerald-300 ring-emerald-300/30' : 'bg-white/5 text-lilac/70 ring-white/15'}`}
                  >
                    {ok ? '✓' : '○'} {h?.label ?? id}
                  </span>
                );
              })}
            </div>
            {note && <p className="text-lilac">{note.text}</p>}
          </div>
          {exploreReady && (
            <motion.button
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              type="button"
              onClick={() => enter(idxRef.current + 1)}
              className="w-full rounded-2xl bg-coral py-3 text-sm font-bold text-ink active:scale-[0.98]"
            >
              {exploreBeat.done ?? 'Дальше'} ▶
            </motion.button>
          )}
        </div>
      )}
    </div>
  );
}
