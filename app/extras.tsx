'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Disc3, ExternalLink, Heart, ListMusic, Loader2, Pause, Play, SkipBack, SkipForward, Trash2, X } from 'lucide-react';
import playlist from '../lib/playlist.json';
import { SURPRISE } from '../lib/surprise';
import { isStoredRef, resolveUrls, signUrl, storedKey } from '../lib/mediaStorage';
import { urlCache } from './shared/utils';

export const asset = (p: string) => `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/assets/${p}`;
export const coverSrc = (c?: string) => (!c ? '' : /^(https?:\/\/|blob:|data:)/i.test(c) ? c : asset(c));
type RawTrack = { title: string; file: string; cover: string };
export type ExtraTrack = {
  id: string;
  title: string;
  src: string;
  cover?: string;
  note?: string | null;
  badge?: string;
  removable?: boolean;
  /** исходная ссылка из БД (`b2:...` / `storage:...`) — нужна, чтобы заново подписать протухший URL */
  raw?: string;
};

export type UnifiedTrack = {
  id: string;
  title: string;
  src: string;
  cover: string;
  note?: string | null;
  badge?: string;
  removable?: boolean;
  raw?: string;
  kind: 'audio' | 'youtube' | 'spotify' | 'external';
  embedId?: string;
};

export type TrackHeartInfo = {
  mine: boolean;
  partner: boolean;
  total: number;
};

const BUILT_IN = (playlist as RawTrack[]).map((t, i) => ({
  id: `built:${i}`,
  title: t.title,
  src: asset(t.file),
  cover: t.cover,
  kind: 'audio' as const,
}));

const ytId = (u: string) => u.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];
const spotifyTrackId = (u: string) => u.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?track\/([a-zA-Z0-9]+)/)?.[1];
const isDirectAudio = (u: string) =>
  u.startsWith('blob:') ||
  u.includes('/storage/v1/object/') ||
  /\.backblazeb2\.com\//i.test(u) ||
  /\.(mp3|m4a|aac|ogg|wav|flac|opus)(\?|$)/i.test(u);

function classifyTrack(t: ExtraTrack): UnifiedTrack {
  const y = ytId(t.src);
  if (y) {
    return {
      ...t,
      cover: t.cover || `https://i.ytimg.com/vi/${y}/hqdefault.jpg`,
      kind: 'youtube',
      embedId: y,
    };
  }
  const sp = spotifyTrackId(t.src);
  if (sp) {
    return {
      ...t,
      cover: t.cover || '',
      kind: 'spotify',
      embedId: sp,
    };
  }
  if (isDirectAudio(t.src)) {
    return {
      ...t,
      cover: t.cover || '',
      kind: 'audio',
    };
  }
  return {
    ...t,
    cover: t.cover || '',
    kind: 'external',
  };
}

const fmt = (s: number) =>
  !Number.isFinite(s) || s < 0 ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const spin = (on: boolean) => ({ animationPlayState: on ? 'running' : 'paused' } as const);

export function usePlayer(extraTracks: ExtraTrack[] = [], isMusicTab = true) {
  const ref = useRef<HTMLAudioElement>(null);
  const ytRef = useRef<HTMLIFrameElement>(null);
  const ytReady = useRef(false);
  const ytConfirmed = useRef(false);
  const lastYtState = useRef(-2);
  const ytTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ytInit = useRef<string | null>(null);
  const ytAuto = useRef(true); // iframe создан тапом по YouTube-треку (autoplay) или заранее (прогрев)
  const [ytWarm, setYtWarm] = useState(false);
  const kindRef = useRef<UnifiedTrack['kind'] | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const retried = useRef<string | null>(null);
  const [time, setTime] = useState({ cur: 0, dur: 0 });
  // Очередь воспроизведения (id треков + название плейлиста). null — играем по общему списку.
  const [queue, setQueue] = useState<{ ids: string[]; name: string } | null>(null);
  const queueIds = queue?.ids ?? null;

  // треки `b2:` и `storage:` подписываем сами: играют и новые (B2), и старые (Supabase)
  const [urlsVer, bumpUrls] = useState(0);
  useEffect(() => {
    const keys = extraTracks.filter((t) => isStoredRef(t.src)).map((t) => storedKey(t.src)).filter((k) => !urlCache.has(k));
    if (!keys.length) return;
    let alive = true;
    resolveUrls(keys)
      .catch(() => {})
      .then(() => {
        if (alive) bumpUrls((n) => n + 1);
      });
    return () => {
      alive = false;
    };
  }, [extraTracks]);

  const tracks = useMemo<UnifiedTrack[]>(
    () => [
      ...BUILT_IN,
      ...extraTracks.map((t) =>
        classifyTrack(isStoredRef(t.src) ? { ...t, src: urlCache.get(storedKey(t.src)) || t.src } : t)
      ),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [extraTracks, urlsVer]
  );

  // Список, по которому ходят next/prev/автопереход: очередь (если есть) или все треки
  const list = useMemo<UnifiedTrack[]>(() => {
    if (!queueIds) return tracks;
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const q = queueIds.map((id) => byId.get(id)).filter((t): t is UnifiedTrack => !!t);
    return q.length ? q : tracks;
  }, [queueIds, tracks]);

  const idx = useMemo(
    () => (activeId ? tracks.findIndex((t) => t.id === activeId) : -1),
    [tracks, activeId]
  );
  const track = idx >= 0 ? tracks[idx] : null;

  const trackRef = useRef(track);
  trackRef.current = track;

  // Прогреваем YouTube-плеер заранее (когда открыта вкладка «Музыка» и в списке есть YouTube-треки):
  // тап по треку тогда сразу шлёт команду в готовый iframe, а не создаёт его после тапа —
  // иначе iOS теряет «жест пользователя» и ставит видео на паузу.
  const warmYtId = useMemo(() => tracks.find((t) => t.kind === 'youtube')?.embedId ?? null, [tracks]);
  useEffect(() => {
    if (isMusicTab && warmYtId && !ytWarm) setYtWarm(true);
  }, [isMusicTab, warmYtId, ytWarm]);

  // Один iframe на всё время: src не меняется, треки меняем командой loadVideoById
  if (!ytInit.current) {
    if (track?.kind === 'youtube' && track.embedId) {
      ytInit.current = track.embedId;
      ytAuto.current = true;
    } else if (ytWarm && warmYtId) {
      ytInit.current = warmYtId;
      ytAuto.current = false;
    }
  }

  const stopAudio = () => {
    const a = ref.current;
    if (a) {
      a.pause();
      a.removeAttribute('src');
      a.load();
    }
  };

  const sendYt = (func: string, args: unknown[] = []) => {
    ytRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  const armYtWatchdog = () => {
    if (ytTimer.current) clearTimeout(ytTimer.current);
    ytConfirmed.current = false;
    // Если браузер заблокировал автоплей — не врём в UI, следующий тап запустит видео
    ytTimer.current = setTimeout(() => {
      if (!ytConfirmed.current) {
        setPlaying(false);
        setBuffering(false);
      }
    }, 4000);
  };

  const loadTrack = (target: UnifiedTrack) => {
    if (target.kind === 'external') {
      if (target.src) window.open(target.src, '_blank', 'noopener,noreferrer');
      return;
    }

    kindRef.current = target.kind;
    setActiveId(target.id);
    setTime({ cur: 0, dur: 0 });

    if (target.kind === 'audio') {
      if (ytTimer.current) clearTimeout(ytTimer.current);
      const a = ref.current;
      if (!a) return;
      retried.current = null;
      if (ytReady.current) sendYt('pauseVideo');
      setBuffering(true);
      a.src = target.src;
      a.load();
      a.play().catch(() => {});
    } else {
      setBuffering(false);
      stopAudio();
      setPlaying(true);
      if (target.kind === 'youtube') {
        lastYtState.current = -2;
        setBuffering(true);
        armYtWatchdog();
        // iframe уже прогрет → команда уходит прямо внутри тапа
        if (ytReady.current && target.embedId) sendYt('loadVideoById', [target.embedId]);
      } else if (ytReady.current) {
        sendYt('pauseVideo');
      }
    }
  };

  const loadByIndex = (i: number) => {
    if (!tracks.length) return;
    const n = ((i % tracks.length) + tracks.length) % tracks.length;
    loadTrack(tracks[n]);
  };

  const step = (dir: 1 | -1) => {
    if (!list.length) return;
    const cur = activeId ? list.findIndex((t) => t.id === activeId) : -1;
    const start = cur >= 0 ? cur : dir === 1 ? -1 : 0;
    for (let k = 1; k <= list.length; k++) {
      const cand = (((start + dir * k) % list.length) + list.length) % list.length;
      if (list[cand].kind !== 'external') {
        loadTrack(list[cand]);
        return;
      }
    }
  };

  const stepRef = useRef(step);
  stepRef.current = step;

  // Сообщения от YouTube iframe
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== ytRef.current?.contentWindow) return;
      if (kindRef.current !== 'youtube') return; // события прогретого плеера, пока играет не YouTube
      if (typeof e.data !== 'string' || !e.data.startsWith('{')) return;
      try {
        const msg = JSON.parse(e.data);
        const state = typeof msg?.info === 'number' ? msg.info : msg?.info?.playerState;
        if (typeof state !== 'number' || state === lastYtState.current) return; // дедуп
        lastYtState.current = state;
        if (state === 1) {
          ytConfirmed.current = true;
          setBuffering(false);
          setPlaying(true);
        } else if (state === 2) {
          setBuffering(false);
          setPlaying(false);
        } else if (state === 3) {
          setBuffering(true);
        } else if (state === 0) {
          stepRef.current(1);
        }
      } catch {}
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Media Session: системные кнопки prev/next (шторка, экран блокировки, наушники, клавиатура)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {}
    };
    set('previoustrack', () => stepRef.current(-1));
    set('nexttrack', () => stepRef.current(1));
    set('seekbackward', null); // иначе мобилка показывает ±10 сек вместо prev/next
    set('seekforward', null);
    return () => {
      set('previoustrack', null);
      set('nexttrack', null);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !track) return;
    const img = coverSrc(track.cover);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artwork: img ? [{ src: new URL(img, location.href).href }] : [],
    });
  }, [track?.id]); // eslint-disable-line

  useEffect(
    () => () => {
      if (ytTimer.current) clearTimeout(ytTimer.current);
    },
    []
  );

  const toggle = () => {
    if (!track) {
      if (list[0]) loadTrack(list[0]);
      return;
    }
    if (track.kind === 'audio') {
      const a = ref.current;
      if (!a) return;
      if (a.paused) a.play().catch(() => {});
      else a.pause();
    } else if (track.kind === 'youtube') {
      if (playing) {
        sendYt('pauseVideo');
        setPlaying(false);
      } else {
        sendYt('playVideo');
        setPlaying(true);
        armYtWatchdog();
      }
    } else {
      setPlaying((p) => !p);
    }
  };

  // playById(id) — играть по общему списку;
  // playById(id, queue, name) — играть внутри очереди (плейлиста) с отображаемым названием
  const playById = (id: string, queueArg?: string[], name = '') => {
    const found = tracks.find((t) => t.id === id);
    if (!found) return;
    setQueue(queueArg && queueArg.length ? { ids: queueArg, name } : null);
    if (found.id === activeId && found.kind !== 'external') toggle();
    else loadTrack(found);
  };

  const clear = () => {
    if (ytTimer.current) clearTimeout(ytTimer.current);
    kindRef.current = null;
    if (ytReady.current) sendYt('pauseVideo');
    stopAudio();
    setActiveId(null);
    setPlaying(false);
    setBuffering(false);
    setTime({ cur: 0, dur: 0 });
    setQueue(null);
  };

  const audio = (
    <>
      <audio
        ref={ref}
        preload="auto"
        // события <audio> считаем только когда активен именно аудио-трек
        onWaiting={() => kindRef.current === 'audio' && setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onPlay={() => kindRef.current === 'audio' && setPlaying(true)}
        onPause={() => kindRef.current === 'audio' && setPlaying(false)}
        onEnded={() => kindRef.current === 'audio' && stepRef.current(1)}
        onError={async () => {
          const t = trackRef.current;
          if (kindRef.current !== 'audio' || !t) return;
          // подписанная ссылка могла протухнуть — подписываем заново, один раз
          if (t.raw && isStoredRef(t.raw) && retried.current !== t.id) {
            retried.current = t.id;
            const url = await signUrl(storedKey(t.raw)).catch(() => undefined);
            if (url && ref.current && trackRef.current?.id === t.id) {
              ref.current.src = url;
              ref.current.load();
              ref.current.play().catch(() => {});
              return;
            }
          }
          setBuffering(false);
          setPlaying(false);
        }}
        onTimeUpdate={(e) => {
          if (kindRef.current !== 'audio') return;
          setTime({ cur: e.currentTarget.currentTime, dur: e.currentTarget.duration || 0 });
        }}
      />
      {ytInit.current && (
        <iframe
          ref={ytRef}
          key="yt-player"
          title="YouTube player"
          // ≥200×200 и в пределах экрана — иначе YouTube может не запустить автоплей
          className="pointer-events-none fixed bottom-0 right-0 h-[200px] w-[200px] opacity-[0.01]"
          src={`https://www.youtube-nocookie.com/embed/${ytInit.current}?autoplay=${ytAuto.current ? 1 : 0}&enablejsapi=1&playsinline=1&origin=${encodeURIComponent(
            typeof window !== 'undefined' ? window.location.origin : ''
          )}`}
          allow="autoplay; encrypted-media"
          onLoad={() => {
            ytReady.current = true;
            ytRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening' }), '*');
            const cur = trackRef.current;
            if (cur?.kind === 'youtube' && cur.embedId && cur.embedId !== ytInit.current) {
              sendYt('loadVideoById', [cur.embedId]); // пока грузился iframe, успели выбрать другой трек
            } else if (cur?.kind === 'youtube') {
              setTimeout(() => sendYt('playVideo'), 400);
            }
          }}
        />
      )}
      {track && track.kind === 'spotify' && track.embedId && (
        <div
          className={
            isMusicTab
              ? 'mx-auto mb-4 w-full max-w-2xl px-3 sm:px-6'
              : 'pointer-events-none fixed -left-[9999px] top-0 h-[180px] w-[320px] opacity-0'
          }
        >
          <div className="overflow-hidden rounded-[1.75rem] bg-plum/70 p-3 ring-1 ring-white/10 backdrop-blur">
            <iframe
              key={track.embedId}
              title={track.title}
              className="h-[152px] w-full rounded-2xl"
              src={`https://open.spotify.com/embed/track/${track.embedId}?theme=0`}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            />
          </div>
        </div>
      )}
    </>
  );

  return {
    audio,
    tracks,
    idx,
    playing,
    buffering,
    time,
    toggle,
    track,
    // Клик по плитке в общем списке — выходим из режима очереди
    play: (i: number) => {
      setQueue(null);
      if (i === idx) toggle();
      else loadByIndex(i);
    },
    playById,
    // Активная очередь (плейлист): название и список треков, по которым ходят next/prev
    queue: queue ? { name: queue.name, tracks: list } : null,
    exitQueue: () => setQueue(null),
    next: () => step(1),
    prev: () => step(-1),
    seek: (v: number) => {
      if (ref.current && track?.kind === 'audio') ref.current.currentTime = v;
    },
    find: (title: string) => tracks.findIndex((t) => t.title === title),
    clear,
  };
}
export type Player = ReturnType<typeof usePlayer>;

export function PlayerCard({
  pl,
  onRemove,
  heartsMap,
  onToggleHeart,
}: {
  pl: Player;
  onRemove?: (id: string) => void;
  heartsMap?: Record<string, TrackHeartInfo>;
  onToggleHeart?: (id: string) => void;
}) {
  const t = pl.track;
  const img = coverSrc(t?.cover);
  const isAudio = !t || t.kind === 'audio';
  // Пока играет плейлист — показываем только его треки
  const shown = pl.queue ? pl.queue.tracks : pl.tracks;

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      <div className="rounded-[2rem] bg-plum/70 p-6 text-center ring-1 ring-white/10">
        {pl.queue && (
          <div className="mb-4 inline-flex max-w-full items-center gap-2 rounded-full bg-gold/15 px-3 py-1 text-xs text-gold ring-1 ring-gold/40">
            <ListMusic size={13} className="shrink-0" />
            <span className="truncate">Из плейлиста: {pl.queue.name || 'очередь'}</span>
            <button
              type="button"
              onClick={pl.exitQueue}
              aria-label="Выйти из плейлиста"
              className="shrink-0 p-0.5 hover:text-lilac"
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div
          className="mx-auto grid h-52 w-52 animate-[spin_14s_linear_infinite] place-items-center rounded-full shadow-2xl ring-8 ring-ink/80"
          style={{
            ...spin(pl.playing),
            background: img
              ? `url(${img}) center/cover`
              : 'radial-gradient(circle, #FF7A93 0 14%, #150E22 15% 60%, #2B1E40 61%)',
          }}
        >
          <div className="h-9 w-9 rounded-full bg-ink ring-4 ring-white/20" />
        </div>

        <p className="mt-5 truncate font-hand text-4xl">{t?.title || 'Выбери песню'}</p>
        {t?.note && <p className="mt-1 truncate text-xs text-lilac/65">{t.note}</p>}

        {isAudio ? (
          <>
            <input
              type="range"
              min={0}
              max={pl.time.dur || 1}
              step={1}
              value={pl.time.cur}
              onChange={(e) => pl.seek(+e.target.value)}
              className="mt-3 w-full accent-coral"
              aria-label="Перемотка"
            />
            <div className="flex justify-between text-xs tabular-nums text-lilac/60">
              <span>{fmt(pl.time.cur)}</span>
              <span>{fmt(pl.time.dur)}</span>
            </div>
          </>
        ) : (
          <div className="mt-3 flex items-center justify-center gap-2 text-xs text-lilac/65">
            <span>{t.badge || (t.kind === 'youtube' ? 'YouTube' : 'Spotify')}</span>
            {t.src && (
              <a href={t.src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-gold hover:underline">
                <ExternalLink size={12} />Открыть
              </a>
            )}
          </div>
        )}

        <div className="mt-2 flex items-center justify-center gap-6">
          <button onClick={pl.prev} aria-label="Предыдущая" className="p-2">
            <SkipBack />
          </button>
          <button
            onClick={() => (t ? pl.toggle() : pl.play(0))}
            aria-label="Играть"
            className="grid h-16 w-16 place-items-center rounded-full bg-coral text-ink active:scale-95"
          >
            {pl.buffering ? (
              <Loader2 size={28} className="animate-spin" />
            ) : pl.playing ? (
              <Pause size={28} />
            ) : (
              <Play size={28} className="ml-1" />
            )}
          </button>
          <button onClick={pl.next} aria-label="Следующая" className="p-2">
            <SkipForward />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {shown.map((tr) => {
          const thumb = coverSrc(tr.cover);
          const active = pl.track?.id === tr.id;
          const hInfo = heartsMap?.[tr.id];
          return (
            <div key={tr.id} className="group relative min-w-0">
              <button
                onClick={() =>
                  pl.queue
                    ? pl.playById(tr.id, pl.queue.tracks.map((x) => x.id), pl.queue.name)
                    : pl.playById(tr.id)
                }
                className="w-full text-left"
              >
                <div
                  className={`relative aspect-square w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#5E2B62] via-[#3A2252] to-[#1D122C] ${
                    active ? 'ring-2 ring-coral' : 'ring-1 ring-white/10'
                  }`}
                >
                  {thumb ? (
                    <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-gold">
                      <Disc3 size={30} />
                    </div>
                  )}
                  {tr.badge && (
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-lilac/90 backdrop-blur-sm">
                      {tr.badge}
                    </span>
                  )}
                </div>
                <span className={`mt-1 block truncate text-xs ${active ? 'font-semibold text-coral' : 'text-lilac/70'}`}>
                  {tr.title}
                </span>
              </button>

              {onToggleHeart && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleHeart(tr.id);
                  }}
                  aria-label="Оценить сердечком"
                  title={hInfo?.partner ? 'Нравится партнёру ♥' : 'Поставить сердечко'}
                  className={`absolute bottom-6 right-1.5 flex items-center gap-0.5 rounded-full px-1.5 py-1 text-[10px] backdrop-blur-sm transition active:scale-125 ${
                    hInfo?.mine || hInfo?.partner
                      ? 'bg-black/75 text-coral ring-1 ring-coral/45'
                      : 'bg-black/55 text-lilac/70 opacity-80 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                  }`}
                >
                  <Heart size={12} className={hInfo?.mine ? 'fill-coral text-coral' : ''} />
                  {hInfo && hInfo.total > 0 && <span className="font-semibold tabular-nums">{hInfo.total}</span>}
                </button>
              )}

              {tr.removable && onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(tr.id)}
                  aria-label="Удалить трек"
                  title="Удалить трек"
                  className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-coral opacity-85 transition hover:bg-black sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MiniPlayer({ pl }: { pl: Player }) {
  if (!pl.track) return null;
  const img = coverSrc(pl.track.cover);
  return (
    <div className="fixed inset-x-0 bottom-[5.25rem] z-40 mx-auto flex w-[min(92vw,420px)] items-center gap-3 rounded-full bg-plum/95 p-2 pr-4 ring-1 ring-white/10 backdrop-blur">
      {img ? (
        <img
          src={img}
          alt=""
          className="h-10 w-10 animate-[spin_14s_linear_infinite] rounded-full object-cover"
          style={spin(pl.playing)}
        />
      ) : (
        <span
          className="grid h-10 w-10 shrink-0 animate-[spin_14s_linear_infinite] place-items-center rounded-full bg-coral/20 text-coral"
          style={spin(pl.playing)}
        >
          <Disc3 size={20} />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate text-sm">{pl.track.title}</span>
      <button onClick={pl.prev} aria-label="Предыдущая">
        <SkipBack size={18} />
      </button>
      <button onClick={pl.toggle} aria-label="Играть">
        {pl.buffering ? <Loader2 size={22} className="animate-spin" /> : pl.playing ? <Pause size={22} /> : <Play size={22} />}
      </button>
      <button onClick={pl.next} aria-label="Следующая">
        <SkipForward size={18} />
      </button>
    </div>
  );
}

export function HeartsRain({ onDone, n = 26 }: { onDone: () => void; n?: number }) {
  const rm = useReducedMotion();
  const hearts = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        x: Math.random() * 100,
        s: 16 + Math.random() * 30,
        d: 5 + Math.random() * 4,
        w: Math.random() * 3,
        c: ['#FF7A93', '#FFD58A', '#EADCFF'][i % 3],
      })),
    [n]
  );
  useEffect(() => {
    const t = setTimeout(onDone, 10000);
    return () => clearTimeout(t);
  }, [onDone]);
  if (rm) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {hearts.map((h, i) => (
        <motion.span
          key={i}
          className="absolute bottom-[-40px]"
          style={{ left: `${h.x}%` }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: '-115vh', opacity: [0, 1, 1, 0] }}
          transition={{ duration: h.d, delay: h.w, ease: 'easeOut' }}
        >
          <Heart size={h.s} fill={h.c} color={h.c} />
        </motion.span>
      ))}
    </div>
  );
}

function LoveWords() {
  const words = useMemo(
    () => Array.from({ length: 16 }, (_, i) => ({ x: (i * 37) % 92, d: 16 + ((i * 3) % 10), w: -i * 1.7 })),
    []
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {words.map((w, i) => (
        <span key={i} className="absolute bottom-0" style={{ left: `${w.x}%`, animation: `rise ${w.d}s linear ${w.w}s infinite` }}>
          <span
            className="inline-block whitespace-nowrap font-hand text-3xl text-coral"
            style={{ animation: 'sway 5s ease-in-out infinite alternate', textShadow: '0 0 12px #fff8' }}
          >
            I Love You
          </span>
        </span>
      ))}
    </div>
  );
}

export function Surprise({ pl, onClose }: { pl: Player; onClose: () => void }) {
  const [yes, setYes] = useState(false);
  const [rain, setRain] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const i = pl.find(SURPRISE.song);
    if (i >= 0 && pl.idx !== i) pl.play(i);
  }, []); // eslint-disable-line
  const dodge = () => setPos({ x: (Math.random() - 0.5) * 220, y: (Math.random() - 0.5) * 140 });
  return (
    <motion.div className="fixed inset-0 z-[60] overflow-hidden bg-ink" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <video
        src={asset('vid.mp4')}
        poster={asset('vid-poster.jpg')}
        preload="auto"
        autoPlay
        loop
        muted
        playsInline
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
      />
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
          <button
            className="rounded-2xl bg-coral px-6 py-3 font-semibold text-ink active:scale-95"
            onClick={() => {
              setYes(true);
              setRain(true);
            }}
          >
            {SURPRISE.yes}
          </button>
          <motion.button animate={pos} onPointerEnter={dodge} onClick={dodge} className="rounded-2xl px-6 py-3 ring-1 ring-white/25">
            {SURPRISE.no}
          </motion.button>
        </div>
      </div>
      {rain && <HeartsRain onDone={() => setRain(false)} />}
      <AnimatePresence>
        {yes && (
          <motion.div
            className="absolute inset-0 z-20 grid place-items-center bg-black/60 px-5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setYes(false)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] max-w-md overflow-auto rounded-[2rem] bg-plum p-7 text-center ring-1 ring-white/15"
            >
              <h2 className="font-hand text-4xl text-coral">{SURPRISE.replyTitle}</h2>
              <div className="mt-4 grid gap-3 text-lilac/90">
                {SURPRISE.reply.map((r) => (
                  <p key={r}>{r}</p>
                ))}
              </div>
              <button className="mt-6 rounded-2xl bg-coral px-6 py-3 font-semibold text-ink" onClick={() => setYes(false)}>
                Закрыть
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}