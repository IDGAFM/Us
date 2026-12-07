'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronUp, Music2, Play, Settings2, Shuffle, X } from 'lucide-react';
import {
  SCENARIOS,
  SCENARIO_BY_ID,
  THEMES,
  randomFreshScenario,
  rememberSurprise,
  surpriseHistory,
  type Act,
} from '../../lib/surprise';
import { Portal, useScrollLock } from '../Portal';

const ACT_META: Record<Act['type'], { icon: string; label: string }> = {
  taps: { icon: '👆', label: 'Тапы' },
  heart: { icon: '🫶', label: 'Сердце' },
  envelopes: { icon: '💌', label: 'Конверты' },
  ask: { icon: '💗', label: 'Финал' },
  coupons: { icon: '🎟️', label: 'Купоны' },
};

export interface PickOptions {
  /** undefined — музыка по сценарию, 'none' — без музыки, иначе id трека */
  trackId?: string;
  photos: boolean;
}

interface Props {
  open: boolean;
  tracks: { id: string; title: string; kind: string }[];
  onClose: () => void;
  onPick: (scenarioId: string, opts: PickOptions) => void;
}

/** Уникальная живая мини-анимация внутри иконки каждого сценария (без повторов). */
function ScenarioGlyph({ id, emoji, active }: { id: string; emoji: string; active: boolean }) {
  const rm = useReducedMotion();

  if (rm) {
    return <span className="relative z-10 text-2xl leading-none">{emoji}</span>;
  }

  switch (id) {
    case 'show':
      return (
        <>
          <motion.span
            className="pointer-events-none absolute inset-1 rounded-xl border border-dashed border-amber-200/45"
            animate={{ rotate: 360 }}
            transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
          />
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={active ? { scale: [1, 1.18, 1], rotate: [0, 8, -8, 0] } : { scale: [1, 1.07, 1] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'love':
      return (
        <>
          <motion.span
            className="pointer-events-none absolute h-7 w-7 rounded-full bg-rose-300/35"
            animate={{ scale: [0.8, 1.75], opacity: [0.7, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
          />
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ scale: [1, 1.22, 0.96, 1.14, 1] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'tap':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-cyan-300"
              style={{ top: `${22 + i * 24}%`, left: i % 2 === 0 ? '20%' : '72%' }}
              animate={{ scale: [0, 1.5, 0], opacity: [0, 1, 0] }}
              transition={{ duration: 1.4, delay: i * 0.45, repeat: Infinity }}
            />
          ))}
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ y: [0, -3, 1, 0], scale: [1, 0.9, 1.1, 1] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'heart':
      return (
        <>
          <motion.span
            className="pointer-events-none absolute bottom-1.5 left-2.5 text-[9px] text-pink-200/80"
            animate={{ y: [0, -18], opacity: [0, 0.9, 0] }}
            transition={{ duration: 2.1, repeat: Infinity, ease: 'easeOut' }}
          >
            ♥
          </motion.span>
          <motion.span
            className="pointer-events-none absolute bottom-2 right-2.5 text-[8px] text-amber-200/80"
            animate={{ y: [0, -16], opacity: [0, 0.9, 0] }}
            transition={{ duration: 2.1, delay: 0.9, repeat: Infinity, ease: 'easeOut' }}
          >
            ♥
          </motion.span>
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ scale: [1, 1.12, 1] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'birthday':
      return (
        <>
          {[
            { x: -12, y: -12, c: '#FFD58A', d: 0 },
            { x: 13, y: -10, c: '#FF7A93', d: 0.35 },
            { x: -10, y: 12, c: '#8EC5FF', d: 0.7 },
            { x: 12, y: 11, c: '#FFF1C9', d: 1.05 },
          ].map((p, i) => (
            <motion.span
              key={i}
              className="pointer-events-none absolute h-1 w-1 rounded-full"
              style={{ background: p.c }}
              animate={{ x: [0, p.x], y: [0, p.y], opacity: [0, 1, 0], scale: [0.5, 1.3, 0.4] }}
              transition={{ duration: 1.8, delay: p.d, repeat: Infinity, ease: 'easeOut' }}
            />
          ))}
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ rotate: [-4, 4, -4] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'miss':
      return (
        <>
          <motion.span
            className="pointer-events-none absolute -left-3 top-2.5 h-[1.5px] w-4 -rotate-25 bg-gradient-to-r from-transparent via-indigo-200 to-white"
            animate={{ x: [0, 44], y: [0, 18], opacity: [0, 1, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 1.2, ease: 'easeIn' }}
          />
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ y: [0, -2.5, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'night':
      return (
        <>
          <motion.span
            className="pointer-events-none absolute right-2 top-2 text-[9px] text-indigo-200"
            animate={{ opacity: [0.2, 1, 0.2], scale: [0.8, 1.25, 0.8] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          >
            ✦
          </motion.span>
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ rotate: [-8, 6, -8] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'morning':
      return (
        <>
          <motion.span
            className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-amber-200/30 to-transparent"
            animate={{ x: ['-100%', '100%'] }}
            transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 1, ease: 'easeInOut' }}
          />
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ y: [1, -2, 1] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'envelopes':
      return (
        <motion.span
          className="relative z-10 text-2xl leading-none"
          animate={{ rotateY: [0, 18, 0, -18, 0], y: [0, -2, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          {emoji}
        </motion.span>
      );

    case 'hug':
      return (
        <>
          <motion.span
            className="pointer-events-none absolute inset-1.5 rounded-xl border border-amber-200/45"
            animate={{ scale: [0.88, 1.06, 0.88], opacity: [0.35, 0.85, 0.35] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.span
            className="relative z-10 text-2xl leading-none"
            animate={{ scale: [1, 1.09, 1] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            {emoji}
          </motion.span>
        </>
      );

    case 'meet':
    default:
      return (
        <>
          <motion.span
            className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rounded-full bg-pink-400"
            animate={{ x: [-11, -2, -11] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.span
            className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rounded-full bg-cyan-300"
            animate={{ x: [11, 2, 11] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          />
          <span className="relative z-10 text-2xl leading-none">{emoji}</span>
        </>
      );
  }
}

/** Выбор сценария «Сюрприза» + музыка и фото из приложения (адаптировано под телефон). */
export function SurprisePicker({ open, tracks, onClose, onPick }: Props) {
  const [sel, setSel] = useState(SCENARIOS[0].id);
  const [music, setMusic] = useState(''); // '' по сценарию | 'none' | trackId
  const [photos, setPhotos] = useState(true);
  const [optsOpen, setOptsOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const touchStartY = useRef<number | null>(null);
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const hist = surpriseHistory();
    setRecent(hist);
    // Если текущий выбранный сценарий запускался самым последним, предлагаем следующий свежий
    if (hist[0] === sel) {
      const fresh = SCENARIOS.find((s) => !hist.slice(0, 3).includes(s.id));
      if (fresh) setSel(fresh.id);
    }
  }, [open]);

  const activeScenario = SCENARIO_BY_ID.get(sel) ?? SCENARIOS[0];
  const activeTheme = THEMES[activeScenario.theme];

  const go = (id: string) => {
    rememberSurprise(id);
    onPick(id, { trackId: music || undefined, photos });
  };

  const pickRandomFresh = () => {
    const fresh = randomFreshScenario();
    setSel(fresh.id);
    go(fresh.id);
  };

  const selectedTrackTitle =
    music === ''
      ? 'Музыка по сценарию'
      : music === 'none'
        ? 'Без музыки'
        : tracks.find((t) => t.id === music)?.title || 'Выбранный трек';

  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[90] flex items-end justify-center overflow-hidden bg-black/70 backdrop-blur-[2px] sm:items-center sm:p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          >
            <motion.div
              className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-[2rem] bg-[#1d1330] text-lilac shadow-2xl ring-1 ring-white/15 sm:max-h-[86dvh] sm:rounded-[2rem]"
              initial={{ y: '100%', opacity: 0.6 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Зона свайпа вниз для удобного закрытия одной рукой на телефоне */}
              <div
                onTouchStart={(e) => {
                  touchStartY.current = e.touches[0]?.clientY ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartY.current === null) return;
                  const dy = (e.changedTouches[0]?.clientY ?? 0) - touchStartY.current;
                  touchStartY.current = null;
                  if (dy > 65) onClose();
                }}
                className="shrink-0 px-4 pb-2.5 pt-2 sm:pt-4"
              >
                <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-hand text-3xl leading-none text-coral">Какой сюрприз?</p>
                    <p className="mt-1 text-[11px] text-lilac/55">
                      {SCENARIOS.length} разных историй · выбери или жми случайный
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/5 ring-1 ring-white/15 transition active:scale-90"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Список сценариев */}
              <div className="grid min-h-0 flex-1 gap-2 overflow-y-auto overscroll-contain px-3.5 pb-3 sm:px-4">
                {SCENARIOS.map((s) => {
                  const th = THEMES[s.theme];
                  const isSelected = sel === s.id;
                  const wasRecent = recent.slice(0, 3).includes(s.id);

                  return (
                    <div
                      key={s.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSel(s.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSel(s.id);
                        }
                      }}
                      className={`flex cursor-pointer touch-manipulation items-center gap-3 rounded-2xl p-3 text-left transition active:scale-[0.99] ${
                        isSelected
                          ? 'bg-plum ring-2 ring-gold shadow-lg shadow-black/25'
                          : 'bg-plum/45 ring-1 ring-white/10 hover:bg-plum/65'
                      }`}
                    >
                      <span
                        className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl shadow-inner ring-1 ring-white/15"
                        style={{ background: th.bg }}
                      >
                        <ScenarioGlyph id={s.id} emoji={s.emoji} active={isSelected} />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[15px] font-semibold text-lilac">{s.label}</span>
                          {wasRecent && (
                            <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-lilac/60">
                              недавно
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-lilac/65">
                          {s.desc}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1">
                          {s.acts.map((a, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-0.5 rounded-full bg-black/25 px-2 py-0.5 text-[10px] text-lilac/75 ring-1 ring-white/10"
                            >
                              <span>{ACT_META[a.type].icon}</span>
                              <span>{ACT_META[a.type].label}</span>
                            </span>
                          ))}
                        </span>
                      </span>

                      {isSelected && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            go(s.id);
                          }}
                          aria-label={`Запустить «${s.label}»`}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink shadow-md transition active:scale-90"
                          style={{ background: `linear-gradient(135deg, ${th.accent}, ${th.accent2})` }}
                        >
                          <Play size={16} className="ml-0.5 fill-ink" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Нижняя панель: компактные настройки + кнопки запуска */}
              <div
                className="grid shrink-0 gap-2.5 border-t border-white/10 bg-[#180f29]/95 px-4 pt-3 backdrop-blur"
                style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 14px)' }}
              >
                <button
                  type="button"
                  onClick={() => setOptsOpen((v) => !v)}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 text-left text-xs text-lilac/75 ring-1 ring-white/10 transition active:scale-[0.99]"
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <Settings2 size={13} className="shrink-0 text-gold" />
                    <span className="truncate">{selectedTrackTitle}</span>
                    <span className="shrink-0 text-lilac/40">·</span>
                    <span className="shrink-0">{photos ? '🖼 с фото' : 'без фото'}</span>
                  </span>
                  {optsOpen ? (
                    <ChevronDown size={15} className="shrink-0 text-lilac/50" />
                  ) : (
                    <ChevronUp size={15} className="shrink-0 text-lilac/50" />
                  )}
                </button>

                <AnimatePresence initial={false}>
                  {optsOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="grid gap-2.5 pb-1">
                        <label className="grid gap-1 text-xs text-lilac/70">
                          <span className="flex items-center gap-1">
                            <Music2 size={12} className="text-coral" /> Музыка (из твоего плейлиста)
                          </span>
                          <select
                            value={music}
                            onChange={(e) => setMusic(e.target.value)}
                            className="w-full rounded-xl bg-black/35 px-3 py-2.5 text-base text-lilac outline-none ring-1 ring-white/15 focus:ring-gold"
                          >
                            <option value="">По сценарию</option>
                            <option value="none">Без музыки</option>
                            {tracks
                              .filter((t) => t.kind !== 'external')
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.title}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-black/20 px-3 py-2 text-sm text-lilac/85 ring-1 ring-white/10">
                          <input
                            type="checkbox"
                            checked={photos}
                            onChange={(e) => setPhotos(e.target.checked)}
                            className="h-4 w-4 accent-[#FF7A93]"
                          />
                          <span>Фото из альбома всплывают в сюрпризе</span>
                        </label>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={pickRandomFresh}
                    title="Выбирает сценарий, которого давно не было"
                    className="flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/5 px-4 py-3 text-sm font-medium text-lilac ring-1 ring-white/20 transition active:scale-95"
                  >
                    <Shuffle size={15} className="text-gold" />
                    <span>Случайный</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => go(sel)}
                    className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold text-ink shadow-lg transition active:scale-95"
                    style={{
                      background: `linear-gradient(135deg, ${activeTheme.accent}, ${activeTheme.accent2})`,
                    }}
                  >
                    <Play size={16} className="shrink-0 fill-ink" />
                    <span className="truncate">Запустить</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}