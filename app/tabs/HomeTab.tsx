import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Calendar,
  Check,
  Dices,
  Disc3,
  Headphones,
  Heart,
  ListChecks,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { fetchSettingsLight } from '../shared/settings';
import { asset, coverSrc, usePlayer } from '../extras';
import { DateField } from '../components/DateField';
import { roomSocket, useLive, useNow } from '../shared/hooks';
import { type SongRatingsMap, type VibeMap } from '../shared/types';
import { btn, card, inp, plural } from '../shared/ui';
import { ymd } from '../shared/utils';
import { signUrl } from '../../lib/mediaStorage';
import { FxLayer, FX_LIST, pickFx } from '../fx';
import { SCENARIO_BY_ID, setPendingSurprise, type FxKind } from '../../lib/surprise';
import { PageGuide } from './PageGuide';
import { DistanceWeather } from './DistanceWeather';
import { LettersCard } from './LettersCard';
import { SurprisePicker } from './SurprisePicker';
import { PetWidget } from './PetWidget';
import { notifyError } from '../components/Feedback';

type SongOfDay = { trackId: string; note?: string };
type WishCat = 'place' | 'games' | 'movies' | 'try';
type WishStatus = 'planned' | 'watching' | 'done';
type WishItem = {
  id: string;
  text: string;
  cat: WishCat;
  done: boolean;
  /** Для игр и фильмов/сериалов: planned → watching (смотрим/проходим) → done */
  status?: WishStatus;
  /** Всего серий/этапов (необязательно) */
  total?: number;
  /** На какой серии каждый из вас: userId → номер */
  progress?: Record<string, number>;
  /** Оценка после финала, 1–5 сердечек: userId → оценка */
  rating?: Record<string, number>;
};
type DoodleEntry = {
  img?: string;
  path?: string;
  author?: string;
  updatedAt?: string;
  kind?: 'free' | 'pixel';
};
type HomeView = 'main' | 'vinyl' | 'wishes';
type VinylDeckMode = 'sod' | 'live';

const WISH_CATS: Record<WishCat, { label: string; single: string; emoji: string }> = {
  place: { label: 'Сходить', single: 'Сходить', emoji: '📍' },
  games: { label: 'Игры', single: 'Игра', emoji: '🎮' },
  movies: { label: 'Фильмы', single: 'Фильм', emoji: '🎬' },
  try: { label: 'Попробовать', single: 'Попробовать', emoji: '✨' },
};

const SOD_TAGS = ['🔥 В топ', '😭 До мурашек', '💃 На повтор', '🌙 Вайб'] as const;

function parseDoodle(raw?: string): DoodleEntry | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    return o && (typeof o.path === 'string' || typeof o.img === 'string') ? o : null;
  } catch {
    return null;
  }
}

function useDoodleUrl(entry: DoodleEntry | null) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) {
      setUrl(null);
      return;
    }
    if (!entry.path) {
      setUrl(entry.img ?? null);
      return;
    }
    let alive = true;
    signUrl(entry.path, entry.updatedAt ?? '')
      .then((u) => {
        if (alive) setUrl(u ?? entry.img ?? null);
      })
      .catch(() => {
        if (alive) setUrl(entry.img ?? null);
      });
    return () => {
      alive = false;
    };
  }, [entry?.path, entry?.img, entry?.updatedAt]);

  return url;
}

/** Часы/минуты/секунды, которые сами тикают раз в секунду, не перерисовывая весь экран. */
function LiveTimeRow({ ts, dir }: { ts: number; dir: 'since' | 'until' }) {
  const now = useNow();
  const diff = Math.max(0, Math.floor((dir === 'since' ? now - ts : ts - now) / 1000));
  return <MiniTimeRow h={Math.floor((diff % 86400) / 3600)} m={Math.floor((diff % 3600) / 60)} s={diff % 60} />;
}

function MiniTimeRow({ h, m, s }: { h: number; m: number; s: number }) {
  const items = [
    { v: h, short: 'час', full: 'часов' },
    { v: m, short: 'мин', full: 'минут' },
    { v: s, short: 'сек', full: 'секунд' },
  ];
  return (
    <div className="mt-3.5 grid grid-cols-3 gap-1.5 sm:gap-2">
      {items.map((it) => (
        <div
          key={it.short}
          className="rounded-xl bg-black/30 px-1 py-1.5 ring-1 ring-white/10 sm:rounded-2xl sm:py-2"
        >
          <p className="tabular-nums text-base font-bold leading-tight text-lilac sm:text-xl">
            {String(it.v).padStart(2, '0')}
          </p>
          <p className="mt-0.5 text-xs text-lilac/55 sm:text-xs">
            <span className="sm:hidden">{it.short}</span>
            <span className="hidden sm:inline">{it.full}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

const TUNNEL_RAYS = Array.from({ length: 22 }, (_, i) => ({
  angle: (360 / 22) * i + (i % 2 ? 6 : 0),
  delay: (i % 5) * 0.07,
  len: 55 + (i % 4) * 12,
}));

const TUNNEL_SPARKS = Array.from({ length: 16 }, (_, i) => {
  const a = (Math.PI * 2 * i) / 16 + (i % 3) * 0.2;
  const r = 150 + ((i * 53) % 230);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, delay: 0.2 + (i % 6) * 0.1, size: 8 + (i % 3) * 3 };
});

function NeonHeartPulseOverlay({ mine = false }: { mine?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="pointer-events-none fixed inset-0 z-[80] grid place-items-center overflow-hidden bg-black/70 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: [0.6, 1.4, 1.1], opacity: [0, 0.9, 0.6] }}
        transition={{ duration: 2.2, ease: 'easeOut' }}
        className="absolute h-[28rem] w-[28rem] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(255,120,230,0.7) 0%, rgba(190,60,255,0.35) 50%, transparent 75%)',
        }}
      />

      {TUNNEL_RAYS.map((r, i) => (
        <div
          key={i}
          className="absolute left-1/2 top-1/2 h-px w-[70vmax] origin-left"
          style={{ transform: `rotate(${r.angle}deg)` }}
        >
          <motion.div
            initial={{ x: '0%', opacity: 0 }}
            animate={{ x: '120%', opacity: [0, 0.9, 0] }}
            transition={{ duration: 1.1, delay: r.delay, repeat: 1, ease: 'easeIn' }}
            className="h-px bg-gradient-to-r from-transparent via-pink-200/80 to-transparent"
            style={{ width: `${r.len}%` }}
          />
        </div>
      ))}

      {Array.from({ length: 8 }, (_, i) => (
        <motion.div
          key={i}
          initial={{ scale: 0.1, opacity: 0 }}
          animate={{ scale: [0.1, 1, 5.5], opacity: [0, 1, 0] }}
          transition={{ duration: 2, delay: i * 0.17, ease: 'easeIn', times: [0, 0.25, 1] }}
          className="absolute grid place-items-center"
        >
          <Heart
            size={120}
            strokeWidth={1.6}
            className="fill-fuchsia-400/10 text-pink-200"
            style={{
              filter:
                'drop-shadow(0 0 6px #ff7be6) drop-shadow(0 0 16px #e036ff) drop-shadow(0 0 32px #b01bff)',
            }}
          />
        </motion.div>
      ))}

      <motion.div
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: [0.5, 1.15, 0.95, 1.1, 0.9], opacity: [0, 1, 1, 0.9, 0] }}
        transition={{ duration: 2.2, ease: 'easeInOut' }}
        className="absolute"
      >
        <Heart
          size={96}
          strokeWidth={2.2}
          className="fill-pink-300/40 text-white"
          style={{
            filter: 'drop-shadow(0 0 10px #ff85e0) drop-shadow(0 0 28px #e036ff)',
          }}
        />
      </motion.div>

      {TUNNEL_SPARKS.map((sp, i) => (
        <motion.div
          key={i}
          initial={{ x: 0, y: 0, scale: 0.2, opacity: 0 }}
          animate={{ x: sp.x, y: sp.y, scale: [0.2, 1, 0.7], opacity: [0, 1, 0] }}
          transition={{ duration: 1.6, delay: sp.delay, ease: 'easeOut' }}
          className="absolute"
        >
          <Heart
            size={sp.size}
            className="fill-pink-200 text-pink-100"
            style={{ filter: 'drop-shadow(0 0 8px #ff66d9)' }}
          />
        </motion.div>
      ))}

      <motion.div
        initial={{ scale: 0.8, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.9, y: -10, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
        className="absolute bottom-[18%] flex items-center gap-2 rounded-full bg-[#1A1128]/90 px-4 py-2 text-xs font-semibold text-lilac shadow-2xl ring-1 ring-fuchsia-400/60 backdrop-blur-md"
      >
        <span className="text-base">💓</span>
        <span>{mine ? 'Тык улетел второй половинке!' : 'Вторая половинка тыкнула сердечко!'}</span>
      </motion.div>
    </motion.div>
  );
}

/* ───── Виниловый проигрыватель для «Песни дня» и «Сейчас играет» ───── */
function VinylTurntableCard({
  pl,
  sodTrack,
  songOfDay,
  clearSongOfDay,
  mySodRating,
  partnerSodRating,
  rateSod,
  nowPlayingInfo,
  clearNowPlaying,
  rm,
}: {
  pl: ReturnType<typeof usePlayer>;
  sodTrack: ReturnType<typeof usePlayer>['tracks'][number] | undefined;
  songOfDay: SongOfDay | null;
  clearSongOfDay: () => Promise<void>;
  mySodRating?: { hearts?: number; tag?: string };
  partnerSodRating?: { hearts?: number; tag?: string };
  rateSod: (trackId: string, patch: { hearts?: number; tag?: string }) => Promise<void>;
  nowPlayingInfo: {
    track: ReturnType<typeof usePlayer>['tracks'][number];
    isMine: boolean;
    updatedAt: string;
  } | null;
  clearNowPlaying: () => Promise<void>;
  rm: boolean | null;
}) {
  const [deckMode, setDeckMode] = useState<VinylDeckMode>('sod');

  const effectiveMode: VinylDeckMode =
    deckMode === 'live' && nowPlayingInfo
      ? 'live'
      : sodTrack
        ? 'sod'
        : nowPlayingInfo
          ? 'live'
          : 'sod';

  const activeTrack =
    effectiveMode === 'live' && nowPlayingInfo
      ? nowPlayingInfo.track
      : sodTrack ?? pl.track ?? undefined;

  const isPlaying = !!(activeTrack && pl.track?.id === activeTrack.id && pl.playing);
  const cover = activeTrack ? coverSrc(activeTrack.cover) : undefined;

  const handleTogglePlay = () => {
    if (!activeTrack) return;
    if (pl.track?.id === activeTrack.id) {
      pl.toggle();
    } else {
      pl.playById(activeTrack.id);
    }
  };

  return (
    <section
      className="relative overflow-hidden rounded-[2rem] p-4 shadow-xl shadow-black/35 ring-1 ring-gold/30 sm:p-5"
      style={{
        background:
          'radial-gradient(120% 100% at 15% 0%, rgba(124, 52, 118, 0.48) 0%, rgba(33, 20, 48, 0.96) 55%, #160E23 100%)',
      }}
    >
      <div
        aria-hidden
        className={`pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full blur-3xl transition-opacity duration-700 ${
          isPlaying ? 'opacity-85' : 'opacity-25'
        }`}
        style={{ background: 'radial-gradient(circle, rgba(255,115,150,0.45), rgba(255,209,102,0.2), transparent 70%)' }}
      />

      {/* Шапка деки */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        {sodTrack && nowPlayingInfo ? (
          <div className="flex items-center gap-1 rounded-full bg-black/35 p-1 ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => setDeckMode('sod')}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold outline-none transition ${
                effectiveMode === 'sod' ? 'bg-gold text-ink shadow-xs' : 'text-lilac/65 hover:text-lilac'
              }`}
            >
              <Sparkles size={11} />
              <span>Песня дня</span>
            </button>
            <button
              type="button"
              onClick={() => setDeckMode('live')}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold outline-none transition ${
                effectiveMode === 'live' ? 'bg-coral text-ink shadow-xs' : 'text-lilac/65 hover:text-lilac'
              }`}
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              <span>Сейчас играет</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
            {effectiveMode === 'live' && nowPlayingInfo ? (
              <>
                <Headphones size={14} className="text-coral" />
                <span className="text-coral">
                  {nowPlayingInfo.isMine ? 'Твой эфир для партнёра' : 'Играет у второй половинки ♥'}
                </span>
              </>
            ) : (
              <>
                <Sparkles size={14} />
                <span>Наш винил · Песня дня</span>
              </>
            )}
          </div>
        )}

        {effectiveMode === 'sod' && sodTrack && (
          <button
            type="button"
            onClick={clearSongOfDay}
            aria-label="Открепить песню дня"
            className="rounded-full bg-white/5 p-1.5 text-lilac/60 ring-1 ring-white/10 transition hover:text-coral"
          >
            <X size={13} />
          </button>
        )}
        {effectiveMode === 'live' && nowPlayingInfo?.isMine && (
          <button
            type="button"
            onClick={clearNowPlaying}
            className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-lilac/70 ring-1 ring-white/10 transition hover:text-coral"
          >
            Снять
          </button>
        )}
      </div>

      {/* Сцена: Пластинка с тонармом + Инфо о треке */}
      <div className="relative z-10 mt-4 flex items-center gap-4 sm:gap-5">
        <div className="relative h-32 w-32 shrink-0 select-none sm:h-36 sm:w-36">
          <div className="absolute -inset-1.5 rounded-full bg-black/45 ring-1 ring-white/10" />

          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={!activeTrack}
            aria-label={isPlaying ? 'Пауза' : 'Включить пластинку'}
            style={{
              animationPlayState: isPlaying && !rm ? 'running' : 'paused',
              background: `
                conic-gradient(
                  from 35deg,
                  transparent 0deg,
                  rgba(255,255,255,0.16) 22deg,
                  transparent 48deg,
                  transparent 180deg,
                  rgba(255,255,255,0.13) 202deg,
                  transparent 228deg
                ),
                repeating-radial-gradient(
                  circle at center,
                  #100F14 0px,
                  #100F14 2px,
                  #24202E 3px,
                  #14121B 4px
                )
              `,
            }}
            className="group relative grid h-full w-full animate-[spin_7s_linear_infinite] place-items-center rounded-full shadow-[0_10px_28px_rgba(0,0,0,0.65)] ring-1 ring-white/15 outline-none transition-transform active:scale-95 disabled:cursor-default"
          >
            <div className="relative grid h-14 w-14 place-items-center overflow-hidden rounded-full bg-plum ring-2 ring-gold/75 shadow-inner sm:h-16 sm:w-16">
              {cover ? (
                <img src={cover} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center bg-gradient-to-br from-coral/40 to-plum">
                  <Disc3 size={22} className="text-gold" />
                </div>
              )}
              <span className="absolute h-3 w-3 rounded-full bg-[#160E23] ring-2 ring-gold/80" />
            </div>
          </button>

          {/* Тонарм */}
          <div aria-hidden className="pointer-events-none absolute -right-1 -top-1 z-20">
            <div className="relative grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-amber-200 via-gold to-amber-700 shadow-md ring-2 ring-black/60">
              <div className="h-2 w-2 rounded-full bg-[#160E23]" />
            </div>
            <motion.div
              animate={{ rotate: isPlaying ? 26 : 3 }}
              transition={{ type: 'spring', stiffness: 180, damping: 20 }}
              style={{ transformOrigin: '50% 0px' }}
              className="mx-auto -mt-1 flex flex-col items-center"
            >
              <div className="h-14 w-1 rounded-full bg-gradient-to-b from-zinc-200 via-zinc-400 to-zinc-600 shadow" />
              <div className="-mt-0.5 h-3 w-2 rotate-12 rounded-xs bg-coral shadow-[0_0_8px_rgba(255,115,150,0.9)]" />
            </motion.div>
          </div>

          {isPlaying && !rm && (
            <>
              <motion.span
                aria-hidden
                initial={{ opacity: 0, y: 0, x: 0 }}
                animate={{ opacity: [0, 1, 0], y: -26, x: -10 }}
                transition={{ repeat: Infinity, duration: 2.2, ease: 'easeOut' }}
                className="pointer-events-none absolute -top-1 left-2 text-xs text-gold"
              >
                ♪
              </motion.span>
              <motion.span
                aria-hidden
                initial={{ opacity: 0, y: 0, x: 0 }}
                animate={{ opacity: [0, 1, 0], y: -30, x: 8 }}
                transition={{ repeat: Infinity, duration: 2.6, delay: 0.9, ease: 'easeOut' }}
                className="pointer-events-none absolute bottom-3 -left-2 text-sm text-coral"
              >
                ♫
              </motion.span>
            </>
          )}
        </div>

        {/* Название и управление */}
        <div className="min-w-0 flex-1">
          {activeTrack ? (
            <>
              <p className="line-clamp-2 text-base font-bold leading-snug text-lilac sm:text-lg">
                {activeTrack.title}
              </p>

              {effectiveMode === 'sod' && songOfDay?.note ? (
                <p className="mt-1 line-clamp-2 font-hand text-2xl leading-6 text-coral">
                  «{songOfDay.note}»
                </p>
              ) : (
                <p className="mt-1 truncate text-xs text-lilac/60">
                  {activeTrack.note || activeTrack.badge || 'Наш трек на виниле'}
                </p>
              )}

              <div className="mt-3 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-coral to-[#FF8EA8] px-4 py-2 text-xs font-bold text-ink shadow-md shadow-coral/20 outline-none transition active:scale-95"
                >
                  {isPlaying ? (
                    <>
                      <Pause size={14} className="fill-ink" />
                      <span>Пауза</span>
                    </>
                  ) : (
                    <>
                      <Play size={14} className="fill-ink" />
                      <span>Слушать</span>
                    </>
                  )}
                </button>

                <div className="flex h-5 items-end gap-0.5 px-1" aria-hidden>
                  {[0.55, 1, 0.7, 0.9].map((k, idx) => (
                    <motion.span
                      key={idx}
                      animate={
                        isPlaying && !rm
                          ? { scaleY: [0.3, k, 0.4, k * 0.85, 0.3] }
                          : { scaleY: 0.25 }
                      }
                      transition={
                        isPlaying && !rm
                          ? { repeat: Infinity, duration: 0.7 + idx * 0.12, ease: 'easeInOut' }
                          : { duration: 0.2 }
                      }
                      style={{ transformOrigin: 'bottom' }}
                      className={`h-4 w-1 rounded-full ${isPlaying ? 'bg-gold' : 'bg-white/20'}`}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="grid gap-1">
              <p className="font-hand text-2xl leading-none text-gold">Пластинка ждёт трек</p>
              <p className="text-xs leading-relaxed text-lilac/60">
                Закрепи любую песню во вкладке «Музыка», и она закрутится здесь ✨
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Оценки и теги для «Песни дня» */}
      {effectiveMode === 'sod' && sodTrack && (
        <div className="relative z-10 mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => {
              const active = (mySodRating?.hearts || 0) >= n;
              return (
                <button aria-label={`Оценить на ${n} из 5`}
                  key={n}
                  type="button"
                  onClick={() => rateSod(sodTrack.id, { hearts: n })}
                  className="p-1.5 outline-none transition active:scale-125"
                >
                  <Heart size={16} className={active ? 'fill-coral text-coral' : 'text-lilac/35'} />
                </button>
              );
            })}
            {partnerSodRating && (
              <span className="ml-1.5 rounded-full bg-black/40 px-2.5 py-0.5 text-xs text-coral ring-1 ring-white/10">
                ♥ {partnerSodRating.hearts}/5 {partnerSodRating.tag || ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {SOD_TAGS.map((tg) => (
              <button
                key={tg}
                type="button"
                onClick={() => rateSod(sodTrack.id, { tag: tg })}
                className={`rounded-full px-2.5 py-0.5 text-xs outline-none transition ${
                  mySodRating?.tag === tg
                    ? 'bg-coral font-semibold text-ink'
                    : 'bg-black/35 text-lilac/70 ring-1 ring-white/10 hover:text-lilac'
                }`}
              >
                {tg}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function HomeTab({
  me = 'me',
  onSurprise,
  pl,
  onOpenPets,
  onOpenDraw,
}: {
  me?: string;
  onSurprise: () => void;
  pl: ReturnType<typeof usePlayer>;
  /** Открыть вкладку питомца (по тапу на виджет). Не обязательно. */
  onOpenPets?: () => void;
  /** Открыть вкладку «Холст» (по тапу на карточку каракуль). */
  onOpenDraw?: () => void;
}) {
  // Экран обновляется раз в минуту; секунды тикают только в маленьком <LiveTimeRow>
  const now = useNow(60_000);
  const [view, setView] = useState<HomeView>('main');
  const [datesOpen, setDatesOpen] = useState(false);
  const [fx, setFx] = useState<{ kind: FxKind; key: number } | null>(null);
  const [fxPref, setFxPref] = useState<FxKind | 'random'>('random');
  const [pickerOpen, setPickerOpen] = useState(false);
  const rm = useReducedMotion();

  // Живой «Пульс / Тык»
  const [incomingPulses, setIncomingPulses] = useState<{ id: number; mine: boolean }[]>([]);
  const [sentPulseAnim, setSentPulseAnim] = useState(0);
  const lastTapRef = useRef(0);

  const showPulse = (mine: boolean) => {
    const id = Date.now() + Math.random();
    setIncomingPulses((prev) => [...prev.slice(-1), { id, mine }]);
    setTimeout(() => {
      setIncomingPulses((prev) => prev.filter((x) => x.id !== id));
    }, 2600);
  };

  useEffect(() => {
    return roomSocket.onPulse((payload) => {
      if (payload.from === me) return;
      try {
        navigator.vibrate?.([80, 50, 120]);
      } catch {}
      showPulse(false);
    });
  }, [me]);

  const triggerLivePulse = () => {
    try {
      navigator.vibrate?.([35]);
    } catch {}
    setSentPulseAnim((k) => k + 1);
    showPulse(true);
    roomSocket.sendPulse(me);
  };

  const handleHeroTap = () => {
    const tNow = Date.now();
    if (tNow - lastTapRef.current < 340) {
      lastTapRef.current = 0;
      triggerLivePulse();
    } else {
      lastTapRef.current = tNow;
    }
  };

  const [cfg, reload] = useLive('settings', fetchSettingsLight, {} as Record<string, string>);

  const save = async (key: string, value: string) => {
    if (!value) return false;
    const { error } = await sb.from('settings').upsert({ key, value });
    if (error) {
      notifyError('Не сохранилось: ' + error.message);
      return false;
    }
    await reload();
    roomSocket.broadcastSync('settings');
    if (key === 'since' || key === 'meet') {
      const label = key === 'since' ? 'дату начала отношений' : 'дату встречи';
      notifyPartner(me, `📅 <b>Обновили ${label}:</b> ${esc(value)}`);
    }
    return true;
  };

  const partnerVibe = useMemo(() => {
    try {
      const o = JSON.parse(cfg.vibe_check || '{}') as VibeMap;
      const entry = Object.entries(o).find(([uid]) => uid !== me);
      return entry ? entry[1] : null;
    } catch {
      return null;
    }
  }, [cfg.vibe_check, me]);

  const nowPlayingInfo = useMemo(() => {
    try {
      const o = JSON.parse(cfg.now_playing || '');
      if (!o || typeof o.trackId !== 'string' || typeof o.by !== 'string') return null;
      if (o.updatedAt && Date.now() - new Date(o.updatedAt).getTime() > 6 * 3600 * 1000) return null;
      const track = pl.tracks.find((t) => t.id === o.trackId);
      return track ? { track, isMine: o.by === me, updatedAt: o.updatedAt as string } : null;
    } catch {
      return null;
    }
  }, [cfg.now_playing, me, pl.tracks]);

  const myDoodle = useMemo(() => parseDoodle(cfg[`doodle_user:${me}`]), [cfg, me]);

  const partnerDoodle = useMemo(() => {
    const entry = Object.entries(cfg).find(
      ([k]) => k.startsWith('doodle_user:') && k !== `doodle_user:${me}`
    );
    return entry ? parseDoodle(entry[1]) : null;
  }, [cfg, me]);

  const sharedDoodle = useMemo(
    () => parseDoodle(cfg.doodle_shared || cfg.doodle_card),
    [cfg.doodle_shared, cfg.doodle_card]
  );

  const partnerDoodleUrl = useDoodleUrl(partnerDoodle);
  const myDoodleUrl = useDoodleUrl(myDoodle);
  const sharedDoodleUrl = useDoodleUrl(sharedDoodle);

  const [zoomDoodle, setZoomDoodle] = useState<{ title: string; url: string; pixel: boolean } | null>(null);

  const ratings = useMemo<SongRatingsMap>(() => {
    try {
      const o = JSON.parse(cfg.song_ratings || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch {
      return {};
    }
  }, [cfg.song_ratings]);

  const rateSod = async (trackId: string, patch: { hearts?: number; tag?: string }) => {
    const curTrack = ratings[trackId] || {};
    const curMine = curTrack[me] || { hearts: 5 };
    const nextMine = {
      hearts: patch.hearts ?? curMine.hearts,
      tag: patch.tag !== undefined ? (curMine.tag === patch.tag ? undefined : patch.tag) : curMine.tag,
    };
    const next: SongRatingsMap = {
      ...ratings,
      [trackId]: { ...curTrack, [me]: nextMine },
    };
    const { error } = await sb.from('settings').upsert({ key: 'song_ratings', value: JSON.stringify(next) });
    if (!error) {
      await reload();
      roomSocket.broadcastSync('settings');

      const tr = pl.tracks.find((x) => x.id === trackId);
      const trackTitle = esc(tr?.title || 'песню дня');
      if (patch.hearts !== undefined && patch.hearts > 0) {
        notifyPartner(me, `💗 <b>Оценил(а) песню дня:</b> ${trackTitle} (${patch.hearts}/5)`);
      } else if (patch.tag && nextMine.tag) {
        notifyPartner(me, `🏷️ <b>Тег к песне дня «${trackTitle}»:</b> ${esc(nextMine.tag)}`);
      }
    }
  };

  const songOfDay = useMemo<SongOfDay | null>(() => {
    try {
      const o = JSON.parse(cfg.song_of_day || '');
      return o && typeof o.trackId === 'string' ? o : null;
    } catch {
      return null;
    }
  }, [cfg.song_of_day]);

  const sodTrack = songOfDay ? pl.tracks.find((t) => t.id === songOfDay.trackId) : undefined;
  const sodRatings = sodTrack ? ratings[sodTrack.id] || {} : {};
  const mySodRating = sodRatings[me];
  const partnerSodRating = Object.entries(sodRatings).find(([uid]) => uid !== me)?.[1];

  const clearSongOfDay = async () => {
    await sb.from('settings').delete().eq('key', 'song_of_day');
    await reload();
    roomSocket.broadcastSync('settings');
  };

  const clearNowPlaying = async () => {
    await sb.from('settings').delete().eq('key', 'now_playing');
    await reload();
    roomSocket.broadcastSync('settings');
  };

  const wishlist = useMemo<WishItem[]>(() => {
    try {
      const arr = JSON.parse(cfg.wishlist || '[]');
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((x: any) => x && typeof x.id === 'string' && typeof x.text === 'string')
        .map((x: any) => {
          const cat: WishCat =
            x.cat === 'watch'
              ? 'movies'
              : x.cat === 'place' || x.cat === 'games' || x.cat === 'movies' || x.cat === 'try'
                ? x.cat
                : 'place';
          const numMap = (o: unknown, min: number, max: number): Record<string, number> | undefined => {
            if (!o || typeof o !== 'object') return undefined;
            const out: Record<string, number> = {};
            for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
              const n = Number(v);
              if (Number.isFinite(n) && n >= min) out[k] = Math.min(max, Math.round(n));
            }
            return Object.keys(out).length ? out : undefined;
          };
          const done = Boolean(x.done);
          const status: WishStatus | undefined =
            done ? 'done' : x.status === 'watching' || x.status === 'planned' ? x.status : undefined;
          const total = Number.isFinite(Number(x.total)) && Number(x.total) > 0 ? Math.min(999, Math.round(Number(x.total))) : undefined;
          return {
            id: x.id,
            text: x.text,
            cat,
            done,
            ...(status ? { status } : {}),
            ...(total ? { total } : {}),
            ...(numMap(x.progress, 0, 999) ? { progress: numMap(x.progress, 0, 999) } : {}),
            ...(numMap(x.rating, 1, 5) ? { rating: numMap(x.rating, 1, 5) } : {}),
          };
        });
    } catch {
      return [];
    }
  }, [cfg.wishlist]);

  const [wishText, setWishText] = useState('');
  const [wishCat, setWishCat] = useState<WishCat>('place');
  const [wishFilter, setWishFilter] = useState<'all' | WishCat>('all');

  const [spinning, setSpinning] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const spinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimer.current) clearTimeout(spinTimer.current);
    };
  }, []);

  const saveWishlist = async (next: WishItem[]) => {
    const { error } = await sb.from('settings').upsert({ key: 'wishlist', value: JSON.stringify(next) });
    if (error) {
      notifyError('Не сохранилось: ' + error.message);
      return;
    }
    await reload();
    roomSocket.broadcastSync('settings');
  };

  const addWish = async () => {
    const text = wishText.trim();
    if (!text) return;
    setWishText('');
    await saveWishlist([{ id: crypto.randomUUID(), text, cat: wishCat, done: false }, ...wishlist]);
    notifyPartner(me, `${WISH_CATS[wishCat].emoji} <b>Новая хотелка (${WISH_CATS[wishCat].label}):</b> ${esc(text)}`);
  };

  const toggleWish = (id: string) => {
    const target = wishlist.find((w) => w.id === id);
    void saveWishlist(
      wishlist.map((w) => {
        if (w.id !== id) return w;
        const done = !w.done;
        return { ...w, done, status: done ? 'done' : w.progress && Object.values(w.progress).some((n) => n > 0) ? 'watching' : undefined };
      }),
    );
    if (target && !target.done) {
      notifyPartner(me, `✅ <b>Выполнено из списка желаний:</b> ${esc(target.text)}`);
    }
  };

  const removeWish = (id: string) => saveWishlist(wishlist.filter((w) => w.id !== id));

  /* ───── трекер «Сейчас смотрим / проходим» ───── */
  const partnerId = useMemo(() => {
    const ids = new Set<string>();
    try {
      Object.keys(JSON.parse(cfg.vibe_check || '{}')).forEach((k) => ids.add(k));
    } catch {
      /* нет vibe_check */
    }
    for (const k of Object.keys(cfg)) if (k.startsWith('city:')) ids.add(k.slice(5));
    for (const w of wishlist) {
      Object.keys(w.progress ?? {}).forEach((k) => ids.add(k));
      Object.keys(w.rating ?? {}).forEach((k) => ids.add(k));
    }
    ids.delete(me);
    return Array.from(ids)[0] ?? 'partner';
  }, [cfg, wishlist, me]);

  const unitOf = (cat: WishCat) => (cat === 'games' ? 'эт.' : 'сер.');
  const trackable = (w: WishItem) => w.cat === 'movies' || w.cat === 'games';
  const myPos = (w: WishItem) => w.progress?.[me] ?? 0;
  const herPos = (w: WishItem) => w.progress?.[partnerId] ?? 0;
  const clampPos = (w: WishItem, n: number) => Math.max(0, w.total ? Math.min(w.total, n) : n);

  const patchWish = (id: string, fn: (w: WishItem) => WishItem) =>
    saveWishlist(wishlist.map((w) => (w.id === id ? fn(w) : w)));

  const startWish = (id: string) => {
    const t = wishlist.find((w) => w.id === id);
    if (!t) return;
    void patchWish(id, (w) => ({ ...w, status: 'watching', progress: { [me]: myPos(w), [partnerId]: herPos(w) } }));
    notifyPartner(me, `▶️ <b>Начали ${t.cat === 'games' ? 'проходить' : 'смотреть'}:</b> ${WISH_CATS[t.cat].emoji} ${esc(t.text)}`);
  };

  const stepWish = (id: string, together: boolean) => {
    const t = wishlist.find((w) => w.id === id);
    if (!t) return;
    const nextMe = clampPos(t, myPos(t) + 1);
    const nextHer = together ? clampPos(t, herPos(t) + 1) : herPos(t);
    if (nextMe === myPos(t) && nextHer === herPos(t)) return;
    void patchWish(id, (w) => ({ ...w, progress: { ...(w.progress ?? {}), [me]: nextMe, [partnerId]: nextHer } }));
    const u = unitOf(t.cat);
    notifyPartner(
      me,
      together
        ? `📺 <b>Посмотрели вместе:</b> ${esc(t.text)} — ${nextMe}${t.total ? ` из ${t.total}` : ''} ${u}`
        : `📺 <b>Я на ${nextMe}${t.total ? ` из ${t.total}` : ''} ${u}:</b> ${esc(t.text)}`,
    );
  };

  const undoStep = (id: string) => {
    void patchWish(id, (w) => ({ ...w, progress: { ...(w.progress ?? {}), [me]: Math.max(0, myPos(w) - 1) } }));
  };

  const setTotal = (id: string, raw: string) => {
    const n = Math.round(Number(raw));
    void patchWish(id, (w) => {
      const { total: _t, ...rest } = w;
      return n > 0 ? { ...rest, total: Math.min(999, n) } : rest;
    });
  };

  const finishWish = (id: string) => {
    const t = wishlist.find((w) => w.id === id);
    if (!t) return;
    void patchWish(id, (w) => ({
      ...w,
      done: true,
      status: 'done',
      progress: w.total ? { ...(w.progress ?? {}), [me]: w.total, [partnerId]: w.total } : w.progress,
    }));
    notifyPartner(me, `🏁 <b>Финал!</b> ${WISH_CATS[t.cat].emoji} ${esc(t.text)} — поставь оценку ♥`);
  };

  const rateWish = (id: string, n: number) => {
    const t = wishlist.find((w) => w.id === id);
    if (!t) return;
    void patchWish(id, (w) => ({ ...w, rating: { ...(w.rating ?? {}), [me]: n } }));
    notifyPartner(me, `♥ <b>Оценил(а) «${esc(t.text)}»:</b> ${n}/5`);
  };

  const avgRating = (w: WishItem) => {
    const v = Object.values(w.rating ?? {});
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  };

  const visibleWishes = useMemo(() => {
    const list = wishFilter === 'all' ? wishlist : wishlist.filter((w) => w.cat === wishFilter);
    // то, что сейчас смотрим/проходим, живёт в отдельном блоке сверху
    return [...list].filter((w) => w.done || w.status !== 'watching').sort((a, b) => Number(a.done) - Number(b.done));
  }, [wishlist, wishFilter]);

  const watchingWishes = useMemo(
    () => wishlist.filter((w) => !w.done && w.status === 'watching' && (wishFilter === 'all' || w.cat === wishFilter)),
    [wishlist, wishFilter],
  );

  const activeWishCount = useMemo(() => wishlist.filter((w) => !w.done).length, [wishlist]);
  const doneWishCount = wishlist.length - activeWishCount;

  const roulettePool = useMemo(() => {
    const eligible = wishlist.filter((w) => !w.done && w.status !== 'watching' && (w.cat === 'games' || w.cat === 'movies'));
    if (wishFilter === 'games' || wishFilter === 'movies') {
      return eligible.filter((w) => w.cat === wishFilter);
    }
    return eligible;
  }, [wishlist, wishFilter]);

  const previewItem = previewId ? roulettePool.find((w) => w.id === previewId) ?? null : null;
  const activeWinner = winnerId ? wishlist.find((w) => w.id === winnerId && !w.done) ?? null : null;

  const spinRoulette = () => {
    if (spinning || roulettePool.length === 0) return;
    if (spinTimer.current) clearTimeout(spinTimer.current);

    if (roulettePool.length === 1) {
      const solo = roulettePool[0];
      setPreviewId(null);
      setWinnerId(solo.id);
      notifyPartner(me, `🎲 <b>Рулетка выбрала:</b> ${WISH_CATS[solo.cat].emoji} <b>${esc(solo.text)}</b>`);
      return;
    }

    setSpinning(true);
    setWinnerId(null);

    const candidates = winnerId ? roulettePool.filter((w) => w.id !== winnerId) : roulettePool;
    const finalWinner = candidates[Math.floor(Math.random() * candidates.length)];
    const ring = [...roulettePool].sort(() => Math.random() - 0.5);
    const delays = [65, 75, 90, 110, 135, 165, 205, 255, 320];
    let step = 0;

    const tick = () => {
      if (step < delays.length) {
        setPreviewId(ring[step % ring.length].id);
        const delay = delays[step];
        step++;
        spinTimer.current = setTimeout(tick, delay);
      } else {
        setPreviewId(null);
        setWinnerId(finalWinner.id);
        setSpinning(false);
        notifyPartner(
          me,
          `🎲 <b>Рулетка выбрала:</b> ${WISH_CATS[finalWinner.cat].emoji} <b>${esc(finalWinner.text)}</b>`
        );
      }
    };

    tick();
  };

  const since = cfg.since ? new Date(cfg.since) : null;
  const sec = since ? Math.max(0, Math.floor((now - since.getTime()) / 1000)) : 0;
  const t = since ? ymd(since, new Date(now)) : null;
  const meetDate = cfg.meet ? new Date(cfg.meet) : null;
  const left = meetDate ? Math.floor((meetDate.getTime() - now) / 1000) : null;
  const parts = (s: number) => ({
    d: Math.floor(s / 86400),
    h: Math.floor((s % 86400) / 3600),
    m: Math.floor((s % 3600) / 60),
    s: s % 60,
  });
  const c = left !== null && left > 0 ? parts(left) : null;
  const total = Math.floor(sec / 86400);

  const meetLabel =
    meetDate && !isNaN(meetDate.getTime())
      ? meetDate.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
      : 'скоро обнимемся';

  const hasLiveMusic = Boolean(pl.playing || nowPlayingInfo);

  return (
    <div className="grid gap-4">
      {/* Неоновый туннель сердец при живом тыке */}
      <AnimatePresence>
        {incomingPulses.map((p) => (
          <NeonHeartPulseOverlay key={p.id} mine={p.mine} />
        ))}
      </AnimatePresence>

      {/* Верхняя полоска: быстрый тык и настройка дат */}
      <div className="-mt-1 flex items-center justify-between gap-2 px-0.5 text-xs text-lilac/55">
        <button
          type="button"
          onClick={triggerLivePulse}
          className="flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 ring-1 ring-white/10 outline-none transition hover:text-coral active:scale-95"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-coral" />
          <span>{sentPulseAnim > 0 ? 'Пульс отправлен ♥' : 'Отправить тык ♥'}</span>
        </button>

        <PageGuide page="home" inline />

        <button
          type="button"
          onClick={() => setDatesOpen(true)}
          className="flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 ring-1 ring-white/10 outline-none transition hover:text-gold active:scale-95"
        >
          <Calendar size={12} className="text-gold" />
          <span>Даты</span>
        </button>
      </div>

      {/* Два отсчёта рядом */}
      <div className="grid grid-cols-2 gap-3">
        <section
          onPointerUp={handleHeroTap}
          title="Двойной тап — отправить живой пульс ♥"
          className="relative isolate flex cursor-pointer touch-manipulation select-none flex-col justify-between overflow-hidden rounded-[1.85rem] p-3.5 text-center shadow-lg shadow-black/25 ring-1 ring-white/12 transition active:scale-[0.985] sm:rounded-[2rem] sm:p-6"
          style={{ background: 'radial-gradient(125% 105% at 50% 0%, #642E69 0%, #271B3B 72%)' }}
        >
          <video
            src={asset('vid.mp4')}
            poster={asset('vid-poster.jpg')}
            preload="auto"
            autoPlay
            loop
            muted
            playsInline
            onError={(e) => (e.currentTarget.style.display = 'none')}
            className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30"
          />

          <AnimatePresence>
            {sentPulseAnim > 0 && (
              <motion.span
                key={sentPulseAnim}
                initial={{ scale: 0.2, opacity: 0.85 }}
                animate={{ scale: 2.5, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.85, ease: 'easeOut' }}
                className="pointer-events-none absolute left-1/2 top-8 -z-10 h-24 w-24 -translate-x-1/2 rounded-full border-2 border-fuchsia-400 bg-fuchsia-500/25 shadow-[0_0_24px_rgba(232,121,249,0.65)]"
              />
            )}
          </AnimatePresence>

          <div>
            <motion.div
              key={sentPulseAnim}
              className="mx-auto w-fit"
              animate={
                rm
                  ? undefined
                  : sentPulseAnim > 0
                    ? { scale: [1, 1.55, 0.95, 1.25, 1] }
                    : { scale: [1, 1.16, 1] }
              }
              transition={sentPulseAnim > 0 ? { duration: 0.55 } : { repeat: Infinity, duration: 1.7 }}
            >
              <Heart className="fill-coral text-coral drop-shadow-[0_0_10px_rgba(255,115,150,0.45)]" size={24} />
            </motion.div>
            <p className="mt-1.5 font-hand text-2xl leading-none text-lilac/90 sm:text-3xl">мы вместе</p>
            <p className="mt-1 text-xs text-coral/80">
              {sentPulseAnim > 0 ? '💓 улетело!' : 'двойной тап — тык ♥'}
            </p>
          </div>

          {t ? (
            <div className="mt-1.5">
              <p className="tabular-nums text-5xl font-extrabold leading-none tracking-tight text-gold sm:text-6xl">
                {total}
              </p>
              <p className="mt-1 text-xs text-lilac/70">{plural(total, ['день', 'дня', 'дней'])}</p>
              <p className="mt-1.5 truncate text-xs text-lilac/80 sm:text-xs">
                {[
                  t.y && `${t.y} ${plural(t.y, ['год', 'года', 'лет'])}`,
                  t.m && `${t.m} ${plural(t.m, ['месяц', 'месяца', 'месяцев'])}`,
                  `${t.d} ${plural(t.d, ['день', 'дня', 'дней'])}`,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
              <LiveTimeRow ts={since!.getTime()} dir="since" />
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDatesOpen(true);
              }}
              className="my-auto rounded-2xl border border-dashed border-white/15 bg-black/20 px-2 py-4 text-xs text-lilac/70 transition hover:border-gold/50 hover:text-gold"
            >
              + Указать дату начала
            </button>
          )}
        </section>

        <section
          className="relative isolate flex flex-col justify-between overflow-hidden rounded-[1.85rem] p-3.5 text-center shadow-lg shadow-black/25 ring-1 ring-white/12 sm:rounded-[2rem] sm:p-6"
          style={{ background: 'radial-gradient(125% 105% at 50% 0%, #4E2A61 0%, #271B3B 72%)' }}
        >
          <div>
            <Sparkles className="mx-auto text-gold drop-shadow-[0_0_10px_rgba(255,209,102,0.4)]" size={24} />
            <p className="mt-1.5 font-hand text-2xl leading-none text-coral sm:text-3xl">до встречи</p>
            <p className="mt-1 text-xs text-gold/75">
              {c ? meetLabel : left !== null ? 'сегодня наш день' : 'обратный отсчёт'}
            </p>
          </div>

          {left === null ? (
            <button
              type="button"
              onClick={() => setDatesOpen(true)}
              className="my-auto rounded-2xl border border-dashed border-white/15 bg-black/20 px-2 py-4 text-xs text-lilac/70 transition hover:border-coral/50 hover:text-coral"
            >
              + Указать дату встречи
            </button>
          ) : c ? (
            <div className="mt-1.5">
              <p className="tabular-nums text-5xl font-extrabold leading-none tracking-tight text-coral sm:text-6xl">
                {c.d}
              </p>
              <p className="mt-1 text-xs text-lilac/70">{plural(c.d, ['день', 'дня', 'дней'])}</p>
              <p className="mt-1.5 truncate text-xs text-gold/85 sm:text-xs">{meetLabel}</p>
              <LiveTimeRow ts={meetDate!.getTime()} dir="until" />
            </div>
          ) : (
            <div className="my-auto py-4">
              <p className="font-hand text-3xl leading-tight text-gold sm:text-4xl">Мы вместе! 🤍</p>
            </div>
          )}
        </section>
      </div>

      {/* Быстрые действия + стеклянная капсула эффектов */}
      <div className="grid gap-2">
        <div className="flex gap-2.5">
          <button
            className={btn + ' flex-1 shadow-md shadow-coral/15'}
            onClick={() => {
              const kind = fxPref === 'random' ? pickFx() : fxPref;
              setFx({ kind, key: Date.now() });
            }}
          >
            💗 Сердечки
          </button>
          <button
            className={btn + ' flex-1 shadow-md shadow-coral/15'}
            onClick={() => setPickerOpen(true)}
          >
            💌 Сюрприз
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-plum/55 px-3 py-1.5 ring-1 ring-white/10">
          <span className="shrink-0 text-xs text-lilac/55">Анимация:</span>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {(
              [
                { id: 'random', emoji: '🎲', label: 'Случайный' },
                ...FX_LIST,
              ] as { id: FxKind | 'random'; emoji: string; label: string }[]
            ).map((f) => {
              const active = fxPref === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFxPref(f.id)}
                  title={f.label}
                  className={`grid h-7 w-7 place-items-center rounded-full text-sm outline-none transition active:scale-90 ${
                    active
                      ? 'bg-gold/25 ring-1 ring-gold shadow-xs'
                      : 'opacity-70 ring-1 ring-white/10 hover:opacity-100'
                  }`}
                >
                  {f.emoji}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {fx && <FxLayer key={fx.key} kind={fx.kind} onDone={() => setFx(null)} />}
      <SurprisePicker
        open={pickerOpen}
        tracks={pl.tracks}
        onClose={() => setPickerOpen(false)}
        onPick={(id, opts) => {
          const sc = SCENARIO_BY_ID.get(id);
          if (!sc) return;
          setPendingSurprise({ id, trackId: opts.trackId, photos: opts.photos });
          setPickerOpen(false);
          notifyPartner(me, `💌 <b>Открыли сюрприз:</b> ${esc(sc.label)}`);
          onSurprise();
        }}
      />

      {/* Верхняя панель переключения: Наш уголок / Пластинка / Хотелки */}
      <div
        role="tablist"
        aria-label="Разделы главной"
        className="grid grid-cols-3 gap-1 rounded-2xl bg-ink/75 p-1 ring-1 ring-white/10"
      >
        <button
          type="button"
          role="tab"
          aria-selected={view === 'main'}
          onClick={() => setView('main')}
          className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-gold/60 ${
            view === 'main' ? 'text-ink' : 'text-lilac/65 hover:text-lilac'
          }`}
        >
          {view === 'main' && (
            <motion.span
              layoutId="homeViewPill"
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-0 rounded-xl bg-gradient-to-r from-coral to-[#FF8EA8] shadow-sm"
            />
          )}
          <Heart size={13} className="relative z-10 shrink-0" />
          <span className="relative z-10 truncate">Наш уголок</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={view === 'vinyl'}
          onClick={() => setView('vinyl')}
          className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-gold/60 ${
            view === 'vinyl' ? 'text-ink' : 'text-lilac/65 hover:text-lilac'
          }`}
        >
          {view === 'vinyl' && (
            <motion.span
              layoutId="homeViewPill"
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-0 rounded-xl bg-gradient-to-r from-coral to-[#FF8EA8] shadow-sm"
            />
          )}
          <Disc3
            size={13}
            className={`relative z-10 shrink-0 ${pl.playing && !rm ? 'animate-[spin_4s_linear_infinite]' : ''}`}
          />
          <span className="relative z-10 truncate">Пластинка</span>
          {hasLiveMusic && (
            <span
              className={`relative z-10 h-1.5 w-1.5 shrink-0 rounded-full ${
                view === 'vinyl' ? 'bg-ink' : 'animate-pulse bg-emerald-400'
              }`}
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={view === 'wishes'}
          onClick={() => setView('wishes')}
          className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-gold/60 ${
            view === 'wishes' ? 'text-ink' : 'text-lilac/65 hover:text-lilac'
          }`}
        >
          {view === 'wishes' && (
            <motion.span
              layoutId="homeViewPill"
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-0 rounded-xl bg-gradient-to-r from-coral to-[#FF8EA8] shadow-sm"
            />
          )}
          <ListChecks size={13} className="relative z-10 shrink-0" />
          <span className="relative z-10 truncate">Хотелки</span>
          {activeWishCount > 0 && (
            <span
              className={`relative z-10 rounded-full px-1.5 py-0.2 text-xs font-bold ${
                view === 'wishes' ? 'bg-ink/20 text-ink' : 'bg-white/10 text-gold'
              }`}
            >
              {activeWishCount}
            </span>
          )}
        </button>
      </div>

      <AnimatePresence mode="wait">
        {view === 'main' && (
          <motion.div
            key="view-main"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="grid gap-4"
          >
            {/* 1. Город и погода */}
            <DistanceWeather me={me} cfg={cfg} reload={reload} />

            {/* 2. Её статус */}
            {partnerVibe && (
              <section id="us-vibe" className="flex scroll-mt-4 items-center justify-between gap-3 rounded-3xl bg-plum/75 px-4 py-3 ring-1 ring-coral/40">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-lilac/60">Сейчас у второй половинки ♥</p>
                    <p className="truncate text-sm font-semibold text-lilac">{partnerVibe.mode}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-ink/75 px-3 py-1 text-xs font-bold text-gold ring-1 ring-white/10">
                  🔋 {partnerVibe.battery}%
                </span>
              </section>
            )}

            {/* 2.5 Питомец — двигай этот блок куда нравится */}
            <PetWidget cfg={cfg} music={pl.playing} onOpen={onOpenPets} />

            {/* 3. Письма */}
            <div id="us-letters" className="scroll-mt-4">
              <LettersCard me={me} cfg={cfg} reload={reload} pl={pl} />
            </div>

            {/* 4. Наши каракули */}
            <section className={card + ' grid gap-3.5'}>
              <div className="flex items-center justify-between">
                <p className="font-hand text-3xl text-coral">🎨 Наши каракули</p>
                {onOpenDraw ? (
                  <button
                    type="button"
                    onClick={onOpenDraw}
                    className="rounded-full bg-white/5 px-3 py-1.5 text-xs text-lilac/80 ring-1 ring-white/10 transition hover:text-gold active:scale-95"
                  >
                    Открыть «Холст» →
                  </button>
                ) : (
                  <span className="text-xs text-lilac/60">вкладка «Холст»</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5 rounded-2xl bg-ink/55 p-2.5 ring-1 ring-coral/25">
                  <span className="truncate text-center text-xs font-semibold text-coral">
                    От партнёра ♥
                  </span>
                  {partnerDoodleUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomDoodle({
                          title: 'Рисунок от партнёра ♥',
                          url: partnerDoodleUrl,
                          pixel: partnerDoodle?.kind === 'pixel',
                        })
                      }
                      className="group relative aspect-square w-full overflow-hidden rounded-xl bg-[#1A1128] ring-1 ring-white/10"
                    >
                      <img
                        src={partnerDoodleUrl}
                        alt="Каракуля от партнёра"
                        style={{ imageRendering: partnerDoodle?.kind === 'pixel' ? 'pixelated' : 'auto' }}
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    </button>
                  ) : (
                    <div className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-white/15 bg-[#1A1128]/60 p-2 text-center text-xs text-lilac/60">
                      Ждём рисунок ♥
                    </div>
                  )}
                </div>

                <div className="grid gap-1.5 rounded-2xl bg-ink/55 p-2.5 ring-1 ring-gold/25">
                  <span className="truncate text-center text-xs font-semibold text-gold">
                    От меня
                  </span>
                  {myDoodleUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomDoodle({
                          title: 'Мой рисунок',
                          url: myDoodleUrl,
                          pixel: myDoodle?.kind === 'pixel',
                        })
                      }
                      className="group relative aspect-square w-full overflow-hidden rounded-xl bg-[#1A1128] ring-1 ring-white/10"
                    >
                      <img
                        src={myDoodleUrl}
                        alt="Моя каракуля"
                        style={{ imageRendering: myDoodle?.kind === 'pixel' ? 'pixelated' : 'auto' }}
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    </button>
                  ) : (
                    <div className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-white/15 bg-[#1A1128]/60 p-2 text-center text-xs text-lilac/60">
                      Пока пусто ✨
                    </div>
                  )}
                </div>
              </div>

              <div className="grid gap-2 rounded-2xl bg-gradient-to-r from-coral/10 via-ink/70 to-gold/10 p-3 ring-1 ring-white/15">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-lilac">
                    <Users size={14} className="text-gold" />
                    <span>Наша общая каракуля</span>
                  </span>
                  {sharedDoodle?.author && (
                    <span className="text-xs text-lilac/55">
                      {sharedDoodle.author === me ? 'обновил(а) ты' : 'обновил(а) партнёр ♥'}
                    </span>
                  )}
                </div>

                {sharedDoodleUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setZoomDoodle({
                        title: 'Наша общая каракуля 🎨',
                        url: sharedDoodleUrl,
                        pixel: sharedDoodle?.kind === 'pixel',
                      })
                    }
                    className="group flex items-center gap-3.5 text-left"
                  >
                    <img
                      src={sharedDoodleUrl}
                      alt="Общая каракуля"
                      style={{ imageRendering: sharedDoodle?.kind === 'pixel' ? 'pixelated' : 'auto' }}
                      className="h-28 w-28 shrink-0 rounded-2xl bg-[#1A1128] object-cover shadow-lg ring-1 ring-white/15 transition group-hover:scale-[1.03] sm:h-32 sm:w-32"
                    />
                    <div className="grid min-w-0 flex-1 gap-1">
                      <p className="font-hand text-2xl leading-6 text-gold sm:text-3xl">Рисуем вдвоём</p>
                      <p className="text-xs leading-relaxed text-lilac/65">
                        Открой «Холст» → «Каракуля на главную», чтобы дорисовать общую картинку поверх
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="grid place-items-center rounded-xl border border-dashed border-white/15 bg-[#1A1128]/50 py-6 text-center text-xs text-lilac/60">
                    Общий холст пока пуст — начните рисовать вдвоём во вкладке «Холст» 🎨
                  </div>
                )}
              </div>
            </section>
          </motion.div>
        )}

        {view === 'vinyl' && (
          <motion.div
            key="view-vinyl"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <VinylTurntableCard
              pl={pl}
              sodTrack={sodTrack}
              songOfDay={songOfDay}
              clearSongOfDay={clearSongOfDay}
              mySodRating={mySodRating}
              partnerSodRating={partnerSodRating}
              rateSod={rateSod}
              nowPlayingInfo={nowPlayingInfo}
              clearNowPlaying={clearNowPlaying}
              rm={rm}
            />
          </motion.div>
        )}

        {view === 'wishes' && (
          <motion.section
            key="view-wishes"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className={card + ' grid gap-3.5'}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-hand text-4xl leading-none text-gold">Хотелки и планы</p>
                {wishlist.length > 0 && (
                  <p className="mt-1 text-xs text-lilac/55">
                    выполнено {doneWishCount} из {wishlist.length}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden text-xs text-lilac/60 sm:inline">игры и фильмы</span>
                <button
                  type="button"
                  onClick={spinRoulette}
                  disabled={spinning || roulettePool.length === 0}
                  title="Выбирает случайную невыполненную игру или фильм"
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-xs font-semibold text-ink shadow-md shadow-gold/15 transition active:scale-95 disabled:opacity-40"
                >
                  <Dices size={15} className={spinning ? 'animate-spin' : ''} />
                  <span>{spinning ? 'Крутим…' : 'Рулетка'}</span>
                </button>
              </div>
            </div>

            {wishlist.length > 0 && (
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-all duration-500"
                  style={{ width: `${Math.round((doneWishCount / wishlist.length) * 100)}%` }}
                />
              </div>
            )}

            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setWishFilter('all')}
                className={`rounded-full px-3 py-1 ring-1 ring-white/15 transition ${
                  wishFilter === 'all' ? 'bg-lilac font-semibold text-ink' : 'text-lilac/70 hover:text-lilac'
                }`}
              >
                Все ({wishlist.length})
              </button>
              {(Object.keys(WISH_CATS) as WishCat[]).map((k) => {
                const cnt = wishlist.filter((w) => w.cat === k).length;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setWishFilter(k);
                      setWishCat(k);
                    }}
                    className={`rounded-full px-3 py-1 ring-1 ring-white/15 transition ${
                      wishFilter === k ? 'bg-lilac font-semibold text-ink' : 'text-lilac/70 hover:text-lilac'
                    }`}
                  >
                    {WISH_CATS[k].emoji} {WISH_CATS[k].label}
                    {cnt > 0 ? ` (${cnt})` : ''}
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              {spinning && previewItem ? (
                <motion.div
                  key="roulette-spinning"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-3 rounded-2xl bg-ink/75 px-4 py-3 ring-1 ring-gold/40"
                >
                  <span className="text-xl">{WISH_CATS[previewItem.cat].emoji}</span>
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-gold">{previewItem.text}</p>
                </motion.div>
              ) : activeWinner ? (
                <motion.div
                  key={activeWinner.id}
                  initial={{ opacity: 0, scale: 0.96, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className="grid gap-2.5 rounded-2xl bg-gradient-to-r from-coral/20 via-ink/80 to-gold/20 p-3.5 ring-1 ring-gold/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-gold">
                        🎉 Выпало · {WISH_CATS[activeWinner.cat].emoji} {WISH_CATS[activeWinner.cat].single}
                      </span>
                      <p className="mt-0.5 text-base font-semibold text-lilac">{activeWinner.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWinnerId(null)}
                      aria-label="Закрыть результат"
                      className="rounded-full p-1 text-lilac/60 hover:text-lilac"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {roulettePool.length > 1 && (
                      <button
                        type="button"
                        onClick={spinRoulette}
                        className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-lilac transition hover:bg-white/15 active:scale-95"
                      >
                        <RotateCcw size={12} />
                        <span>Ещё раз</span>
                      </button>
                    )}
                    {trackable(activeWinner) && activeWinner.status !== 'watching' && (
                      <button
                        type="button"
                        onClick={() => {
                          startWish(activeWinner.id);
                          setWinnerId(null);
                        }}
                        className="flex items-center gap-1 rounded-full bg-coral px-3 py-1 text-xs font-semibold text-ink transition active:scale-95"
                      >
                        <Play size={12} />
                        <span>Начать</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleWish(activeWinner.id)}
                      className="flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-xs font-semibold text-ink transition active:scale-95"
                    >
                      <Check size={12} />
                      <span>Выполнено</span>
                    </button>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {watchingWishes.length > 0 && (
              <div className="grid gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-coral">▶ Сейчас смотрим / проходим</p>
                {watchingWishes.map((w) => {
                  const u = unitOf(w.cat);
                  const mine = myPos(w);
                  const her = herPos(w);
                  const lead = mine - her;
                  const pct = (n: number) => (w.total ? Math.min(100, Math.round((n / w.total) * 100)) : 0);
                  return (
                    <div key={w.id} className="grid gap-2.5 rounded-2xl bg-gradient-to-br from-coral/15 via-ink/70 to-ink/70 p-3 ring-1 ring-coral/35">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-semibold text-lilac">
                          {WISH_CATS[w.cat].emoji} {w.text}
                        </p>
                        <label className="flex shrink-0 items-center gap-1 text-xs text-lilac/60">
                          всего
                          <input
                            key={`${w.id}:${w.total ?? 0}`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={999}
                            defaultValue={w.total ?? ''}
                            placeholder="?"
                            onBlur={(e) => {
                              if (String(w.total ?? '') !== e.target.value) setTotal(w.id, e.target.value);
                            }}
                            className="w-11 rounded-lg bg-ink/70 px-1.5 py-0.5 text-center text-xs text-lilac ring-1 ring-white/10 outline-none focus:ring-gold/60"
                          />
                        </label>
                      </div>

                      {[
                        { label: 'Я', n: mine, color: 'bg-gold' },
                        { label: 'Половинка', n: her, color: 'bg-coral' },
                      ].map((r) => (
                        <div key={r.label} className="grid gap-1">
                          <div className="flex items-center justify-between text-xs text-lilac/75">
                            <span>{r.label}</span>
                            <span className="font-semibold text-lilac">
                              {r.n}
                              {w.total ? ` / ${w.total}` : ''} {u}
                            </span>
                          </div>
                          {w.total ? (
                            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                              <div className={`h-full rounded-full transition-all ${r.color}`} style={{ width: `${pct(r.n)}%` }} />
                            </div>
                          ) : null}
                        </div>
                      ))}

                      {lead !== 0 && (
                        <p className="text-xs text-lilac/60">
                          {lead > 0
                            ? `Ты убежал(а) вперёд на ${lead} ${u} — не спойлери 🤫`
                            : `Половинка впереди на ${-lead} ${u} — догоняй 🏃`}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => stepWish(w.id, true)}
                          className="flex items-center gap-1 rounded-full bg-coral px-3 py-1.5 text-xs font-semibold text-ink transition active:scale-95"
                        >
                          <Heart size={12} />
                          <span>+1 вместе</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => stepWish(w.id, false)}
                          className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-lilac transition hover:bg-white/15 active:scale-95"
                        >
                          Я +1
                        </button>
                        {mine > 0 && (
                          <button
                            type="button"
                            onClick={() => undoStep(w.id)}
                            aria-label="Отменить мою серию"
                            className="rounded-full bg-white/5 px-2.5 py-1.5 text-xs text-lilac/60 transition hover:text-lilac active:scale-95"
                          >
                            −1
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => finishWish(w.id)}
                          className="ml-auto flex items-center gap-1 rounded-full bg-gold px-3 py-1.5 text-xs font-semibold text-ink transition active:scale-95"
                        >
                          <Check size={12} />
                          <span>Завершить</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid gap-2">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(Object.keys(WISH_CATS) as WishCat[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setWishCat(k)}
                    className={`rounded-xl py-1.5 text-xs ring-1 transition ${
                      wishCat === k ? 'bg-coral/25 font-semibold text-lilac ring-coral' : 'bg-ink/40 text-lilac/65 ring-white/10'
                    }`}
                  >
                    {WISH_CATS[k].emoji} {WISH_CATS[k].label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  className={inp + ' min-w-0 !py-2.5 text-sm'}
                  placeholder="Куда сходим, во что поиграем или что посмотрим?"
                  value={wishText}
                  onChange={(e) => setWishText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addWish()}
                />
                <button
                  type="button"
                  onClick={addWish}
                  disabled={!wishText.trim()}
                  className={btn + ' shrink-0 !px-4 !py-2.5'}
                  aria-label="Добавить идею"
                >
                  <Plus size={18} />
                </button>
              </div>
            </div>

            {visibleWishes.length === 0 ? (
              <p className="py-3 text-center text-xs text-lilac/60">Пока пусто — добавьте первую идею ✨</p>
            ) : (
              <div className="grid gap-1.5">
                {visibleWishes.map((w) => {
                  const isWinner = activeWinner?.id === w.id;
                  const avg = avgRating(w);
                  const myRate = w.rating?.[me] ?? 0;
                  return (
                    <div
                      key={w.id}
                      className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-2xl px-3 py-2.5 transition ${
                        w.done
                          ? 'bg-ink/30 opacity-60'
                          : isWinner
                            ? 'bg-gold/15 ring-1 ring-gold'
                            : 'bg-ink/55'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleWish(w.id)}
                        aria-label="Отметить выполненным"
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full transition ${
                          w.done ? 'bg-gold text-ink' : 'ring-1 ring-white/30 hover:ring-coral'
                        }`}
                      >
                        {w.done && <Check size={14} />}
                      </button>
                      <span className="text-sm">{WISH_CATS[w.cat].emoji}</span>
                      <span className={`min-w-0 flex-1 text-sm ${w.done ? 'line-through text-lilac/60' : 'text-lilac'}`}>
                        {w.text}
                      </span>
                      {w.done && avg !== null && (
                        <span className="shrink-0 rounded-full bg-coral/20 px-2 py-0.5 text-xs font-semibold text-coral">♥ {avg}</span>
                      )}
                      {!w.done && trackable(w) && (
                        <button
                          type="button"
                          onClick={() => startWish(w.id)}
                          aria-label="Начать"
                          title="Начать смотреть/проходить"
                          className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2 py-1 text-xs text-lilac transition hover:bg-coral/30 active:scale-95"
                        >
                          <Play size={10} />
                          Начать
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeWish(w.id)}
                        aria-label="Удалить"
                        className="p-1 text-lilac/35 hover:text-coral"
                      >
                        <Trash2 size={14} />
                      </button>
                      {w.done && trackable(w) && (
                        <div className="flex w-full items-center gap-1 pl-[34px]">
                          <span className="mr-1 text-xs text-lilac/60">твоя оценка</span>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => rateWish(w.id, n)}
                              aria-label={`Оценка ${n} из 5`}
                              className="p-0.5 transition active:scale-90"
                            >
                              <Heart size={15} className={n <= myRate ? 'fill-coral text-coral' : 'text-lilac/30'} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Модалка увеличенной каракули */}
      {zoomDoodle && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setZoomDoodle(null)}
        >
          <div
            className="grid w-full max-w-[420px] gap-3 rounded-3xl bg-plum p-4 ring-1 ring-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="font-hand text-3xl text-gold">{zoomDoodle.title}</p>
              <button aria-label="Закрыть"
                type="button"
                onClick={() => setZoomDoodle(null)}
                className="rounded-full p-2 text-lilac/70 ring-1 ring-white/15 hover:text-lilac"
              >
                <X size={16} />
              </button>
            </div>
            <img
              src={zoomDoodle.url}
              alt={zoomDoodle.title}
              style={{ imageRendering: zoomDoodle.pixel ? 'pixelated' : 'auto' }}
              className="aspect-square w-full rounded-2xl bg-[#1A1128] object-contain ring-1 ring-white/15"
            />
          </div>
        </div>
      )}

      {/* Шторка настройки дат */}
      <AnimatePresence>
        {datesOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDatesOpen(false)}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-3 sm:items-center"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="grid w-full max-w-md gap-4 rounded-3xl bg-[#1E1430] p-5 ring-1 ring-white/15"
            >
              <div className="flex items-center justify-between">
                <p className="font-hand text-3xl leading-none text-gold">Наши даты</p>
                <button
                  type="button"
                  onClick={() => setDatesOpen(false)}
                  aria-label="Закрыть"
                  className="rounded-full p-1.5 text-lilac/65 ring-1 ring-white/15 hover:text-lilac"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="grid gap-3">
                <DateField label="Мы вместе с" value={cfg.since} onSave={(v) => save('since', v)} />
                <DateField label="Встреча" value={cfg.meet} onSave={(v) => save('meet', v)} />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}