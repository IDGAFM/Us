'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Disc3, ExternalLink, Heart, ListMusic, Loader2, Pause, Play, SkipBack, SkipForward, Trash2, X } from 'lucide-react';
import playlist from '../lib/playlist.json';
import { SurpriseShow } from './surprise/SurpriseShow';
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

function guessImgMime(url: string): string {
  if (/\.png(\?|$)/i.test(url)) return 'image/png';
  if (/\.webp(\?|$)/i.test(url)) return 'image/webp';
  return 'image/jpeg';
}

export function usePlayer(extraTracks: ExtraTrack[] = [], isMusicTab = true) {
  const ref = useRef<HTMLAudioElement>(null);
  const ytRef = useRef<HTMLIFrameElement>(null);
  const ytReady = useRef(false);
  const ytConfirmed = useRef(false);
  const lastYtState = useRef(-2);
  const ytTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ytInit = useRef<string | null>(null);
  const ytAuto = useRef(true);
  // Пользователь САМ поставил YouTube на паузу? Если нет — значит паузу выставила система/браузер (фон, блокировка)
  const ytUserPaused = useRef(false);
  const ytResumeTries = useRef(0);
  const ytResumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ytWarm, setYtWarm] = useState(false);
  // Номер «поколения» YouTube-плеера: меняем его, чтобы полностью пересоздать iframe
  const [ytGen, setYtGen] = useState(0);
  const kindRef = useRef<UnifiedTrack['kind'] | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const retried = useRef<string | null>(null);
  const [time, setTime] = useState({ cur: 0, dur: 0 });
  const [queue, setQueueState] = useState<{ ids: string[]; name: string } | null>(null);
  const queueIds = queue?.ids ?? null;
  // Рефы обновляются СИНХРОННО, не дожидаясь ре-рендера React.
  // В фоне (заблокированный экран) рендер может задерживаться, и кнопки «далее/назад»
  // на локскрине брали устаревший activeId/очередь — из-за этого трек не переключался.
  const queueRef = useRef<{ ids: string[]; name: string } | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const setQueue = (q: { ids: string[]; name: string } | null) => {
    queueRef.current = q;
    setQueueState(q);
  };

  const [urlsVer, bumpUrls] = useState(0);
  useEffect(() => {
    const keys = extraTracks
      .filter((t) => isStoredRef(t.src))
      .map((t) => storedKey(t.src))
      .filter((k) => !urlCache.has(k));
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
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;

  // Актуальный список для переключения: очередь плейлиста, если она есть, иначе все треки
  const getList = (): UnifiedTrack[] => {
    const all = tracksRef.current;
    const ids = queueRef.current?.ids;
    if (!ids) return all;
    const byId = new Map(all.map((t) => [t.id, t]));
    const q = ids.map((id) => byId.get(id)).filter((t): t is UnifiedTrack => !!t);
    return q.length ? q : all;
  };

  const updateMediaMeta = (t: UnifiedTrack) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const img = coverSrc(t.cover);
    const absImg = img ? new URL(img, location.href).href : '';
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.note || 'Наш плейлист ♥',
        album: queueRef.current?.name || 'Мы',
        artwork: absImg
          ? [
              { src: absImg, sizes: '256x256', type: guessImgMime(absImg) },
              { src: absImg, sizes: '512x512', type: guessImgMime(absImg) },
            ]
          : [],
      });
    } catch {}
  };

  const warmYtId = useMemo(() => tracks.find((t) => t.kind === 'youtube')?.embedId ?? null, [tracks]);
  useEffect(() => {
    if (isMusicTab && warmYtId && !ytWarm) setYtWarm(true);
  }, [isMusicTab, warmYtId, ytWarm]);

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
    }
  };

  const sendYt = (func: string, args: unknown[] = []) => {
    ytRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  const armYtWatchdog = () => {
    if (ytTimer.current) clearTimeout(ytTimer.current);
    ytConfirmed.current = false;
    ytTimer.current = setTimeout(() => {
      if (!ytConfirmed.current) {
        setPlaying(false);
        setBuffering(false);
      }
    }, 4000);
  };

  // На iOS YouTube-iframe держит свою «Сейчас играет» в панели управления даже на паузе,
  // и наш <audio> не может её перехватить. Поэтому при уходе с YouTube iframe
  // полностью уничтожаем: при следующем рендере он создастся заново «холодным» (без автозапуска).
  const killYt = () => {
    if (ytTimer.current) clearTimeout(ytTimer.current);
    if (!ytInit.current) return;
    if (ytReady.current) sendYt('stopVideo');
    ytReady.current = false;
    ytInit.current = null;
    lastYtState.current = -2;
    setYtGen((n) => n + 1);
  };

  const loadTrack = (target: UnifiedTrack) => {
    if (target.kind === 'external') {
      if (target.src) window.open(target.src, '_blank', 'noopener,noreferrer');
      return;
    }

    const prevKind = kindRef.current;
    kindRef.current = target.kind;
    activeIdRef.current = target.id;
    ytUserPaused.current = false;
    ytResumeTries.current = 0;
    setActiveId(target.id);
    setTime({ cur: 0, dur: 0 });
    // Сразу обновляем локскрин, не дожидаясь рендера
    updateMediaMeta(target);

    if (target.kind === 'audio') {
      if (ytTimer.current) clearTimeout(ytTimer.current);
      const a = ref.current;
      if (!a) return;
      retried.current = null;
      if (prevKind === 'youtube') killYt();
      else if (ytReady.current) sendYt('pauseVideo');
      setBuffering(true);

      // Берём самую свежую подписанную ссылку из кэша, если она успела обновиться заранее
      const freshSrc =
        target.raw && isStoredRef(target.raw) ? urlCache.get(storedKey(target.raw)) || target.src : target.src;

      // ВАЖНО для iOS: не вызываем a.load() перед a.play(), иначе в фоне теряется разрешение на автозапуск
      a.src = freshSrc;
      const playPromise = a.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          setBuffering(false);
          setPlaying(false);
        });
      }
    } else {
      setBuffering(false);
      stopAudio();
      setPlaying(true);
      if (target.kind === 'youtube') {
        lastYtState.current = -2;
        setBuffering(true);
        armYtWatchdog();
        if (ytReady.current && target.embedId) sendYt('loadVideoById', [target.embedId]);
      } else if (prevKind === 'youtube') {
        killYt();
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
    const queueList = getList();
    if (!queueList.length) return;
    const curId = activeIdRef.current;
    const cur = curId ? queueList.findIndex((t) => t.id === curId) : -1;
    const start = cur >= 0 ? cur : dir === 1 ? -1 : 0;
    // В фоне YouTube/Spotify не запустятся, а переход на них выключает <audio>
    // и iOS убирает управление с локскрина. Поэтому в фоне берём только аудио.
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    for (let k = 1; k <= queueList.length; k++) {
      const cand = (((start + dir * k) % queueList.length) + queueList.length) % queueList.length;
      const t = queueList[cand];
      if (t.kind === 'external') continue;
      if (hidden && t.kind !== 'audio') continue;
      loadTrack(t);
      return;
    }
  };

  const stepRef = useRef(step);
  stepRef.current = step;

  // Заранее обновляем подписанную ссылку для СЛЕДУЮЩЕГО и ПРЕДЫДУЩЕГО трека,
  // чтобы при переходе в фоне в iOS не тратить время на сетевой запрос signUrl()
  useEffect(() => {
    if (!activeId || list.length < 2) return;
    const cur = list.findIndex((t) => t.id === activeId);
    if (cur < 0) return;
    const nextItem = list[(cur + 1) % list.length];
    const prevItem = list[(cur - 1 + list.length) % list.length];
    [nextItem, prevItem].forEach((item) => {
      if (item?.raw && isStoredRef(item.raw)) {
        const key = storedKey(item.raw);
        void signUrl(key)
          .then((u) => {
            if (u) urlCache.set(key, u);
          })
          .catch(() => {});
      }
    });
  }, [activeId, list]);

  // Сообщения от YouTube iframe
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== ytRef.current?.contentWindow) return;
      if (kindRef.current !== 'youtube') return;
      if (typeof e.data !== 'string' || !e.data.startsWith('{')) return;
      try {
        const msg = JSON.parse(e.data);
        const state = typeof msg?.info === 'number' ? msg.info : msg?.info?.playerState;
        if (typeof state !== 'number' || state === lastYtState.current) return;
        lastYtState.current = state;
        if (state === 1) {
          ytConfirmed.current = true;
          ytResumeTries.current = 0;
          if (ytResumeTimer.current) clearTimeout(ytResumeTimer.current);
          setBuffering(false);
          setPlaying(true);
        } else if (state === 2) {
          setBuffering(false);
          if (ytUserPaused.current) {
            setPlaying(false);
          } else {
            // Пауза не от пользователя (фон/блокировка/перехват системой) — пробуем продолжить.
            // Интерфейс пока оставляем в «играет», чтобы не мигало; если не вышло — честно показываем паузу.
            if (ytResumeTimer.current) clearTimeout(ytResumeTimer.current);
            if (ytResumeTries.current < 4) {
              ytResumeTries.current += 1;
              ytResumeTimer.current = setTimeout(() => {
                if (kindRef.current === 'youtube' && !ytUserPaused.current) sendYt('playVideo');
              }, 250 * ytResumeTries.current);
            } else {
              setPlaying(false);
            }
          }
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
        ytUserPaused.current = true;
        sendYt('pauseVideo');
        setPlaying(false);
      } else {
        ytUserPaused.current = false;
        ytResumeTries.current = 0;
        sendYt('playVideo');
        setPlaying(true);
        armYtWatchdog();
      }
    } else {
      setPlaying((p) => !p);
    }
  };

  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;

  // Media Session: полный набор play/pause/prev/next + принудительное отключение seek ±10s для iOS
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {}
    };

    const bindHandlers = () => {
      set('play', () => {
        const a = ref.current;
        if (kindRef.current === 'audio' && a) {
          a.play().catch(() => {});
        } else {
          toggleRef.current();
        }
      });
      set('pause', () => {
        const a = ref.current;
        if (kindRef.current === 'audio' && a) {
          a.pause();
        } else {
          toggleRef.current();
        }
      });
      set('previoustrack', () => stepRef.current(-1));
      set('nexttrack', () => stepRef.current(1));
      set('seekbackward', null);
      set('seekforward', null);
      set('seekto', null);
    };

    bindHandlers();

    // iOS иногда сбрасывает actionHandler при выходе из фона
    const onVis = () => {
      if (document.visibilityState === 'visible') bindHandlers();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      document.removeEventListener('visibilitychange', onVis);
      set('play', null);
      set('pause', null);
      set('previoustrack', null);
      set('nexttrack', null);
    };
  }, []);

  // Возврат в приложение: если YouTube играл и его не ставили на паузу вручную — продолжаем
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState !== 'visible') return;
      if (kindRef.current !== 'youtube' || ytUserPaused.current || !ytReady.current) return;
      ytResumeTries.current = 0;
      sendYt('playVideo');
      setTimeout(() => {
        if (kindRef.current === 'youtube' && !ytUserPaused.current) sendYt('playVideo');
      }, 600);
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Обновляем метаданные и playbackState при смене трека или паузе/плее
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !track) return;
    updateMediaMeta(track);
    try {
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    } catch {}
  }, [track?.id, playing, queue?.name]); // eslint-disable-line

  useEffect(
    () => () => {
      if (ytTimer.current) clearTimeout(ytTimer.current);
      if (ytResumeTimer.current) clearTimeout(ytResumeTimer.current);
    },
    []
  );

  const playById = (id: string, queueArg?: string[], name = '') => {
    const found = tracks.find((t) => t.id === id);
    if (!found) return;
    setQueue(queueArg && queueArg.length ? { ids: queueArg, name } : null);
    if (found.id === activeId && found.kind !== 'external') toggle();
    else loadTrack(found);
  };

  const clear = () => {
    if (ytTimer.current) clearTimeout(ytTimer.current);
    const wasYt = kindRef.current === 'youtube';
    kindRef.current = null;
    activeIdRef.current = null;
    if (wasYt) killYt();
    else if (ytReady.current) sendYt('pauseVideo');
    stopAudio();
    setActiveId(null);
    setPlaying(false);
    setBuffering(false);
    setTime({ cur: 0, dur: 0 });
    setQueue(null);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none';
      } catch {}
    }
  };

  const audio = (
    <>
      <audio
        ref={ref}
        preload="auto"
        playsInline
        x-webkit-airplay="allow"
        onWaiting={() => kindRef.current === 'audio' && setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => {
          setBuffering(false);
          // Когда аудио реально пошло — ещё раз «заявляем» себя в панели управления iOS
          const cur = tracksRef.current.find((x) => x.id === activeIdRef.current);
          if (cur) updateMediaMeta(cur);
          if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            try {
              navigator.mediaSession.playbackState = 'playing';
            } catch {}
          }
        }}
        onPlay={() => {
          if (kindRef.current === 'audio') {
            setPlaying(true);
            if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
              try {
                navigator.mediaSession.playbackState = 'playing';
              } catch {}
            }
          }
        }}
        onPause={() => {
          if (kindRef.current === 'audio') {
            setPlaying(false);
            if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
              try {
                navigator.mediaSession.playbackState = 'paused';
              } catch {}
            }
          }
        }}
        onEnded={() => {
          if (kindRef.current === 'audio') stepRef.current(1);
        }}
        onError={async () => {
          const t = trackRef.current;
          if (kindRef.current !== 'audio' || !t) return;
          if (t.raw && isStoredRef(t.raw) && retried.current !== t.id) {
            retried.current = t.id;
            const url = await signUrl(storedKey(t.raw)).catch(() => undefined);
            if (url && ref.current && trackRef.current?.id === t.id) {
              urlCache.set(storedKey(t.raw), url);
              ref.current.src = url;
              ref.current.play().catch(() => {});
              return;
            }
          }
          setBuffering(false);
          setPlaying(false);
        }}
        onTimeUpdate={(e) => {
          if (kindRef.current !== 'audio') return;
          const el = e.currentTarget;
          setTime({ cur: el.currentTime, dur: el.duration || 0 });
          if (
            typeof navigator !== 'undefined' &&
            'mediaSession' in navigator &&
            Number.isFinite(el.duration) &&
            el.duration > 0
          ) {
            try {
              navigator.mediaSession.setPositionState({
                duration: el.duration,
                playbackRate: el.playbackRate || 1,
                position: Math.min(el.currentTime, el.duration),
              });
            } catch {}
          }
        }}
      />
      {ytInit.current && (
        <iframe
          ref={ytRef}
          key={`yt-player-${ytGen}`}
          title="YouTube player"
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
              sendYt('loadVideoById', [cur.embedId]);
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
    play: (i: number) => {
      setQueue(null);
      if (i === idx) toggle();
      else loadByIndex(i);
    },
    playById,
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

/** «Сюрприз»: сценарии, акты и фон лежат в ./surprise/* и lib/surprise.ts. Сигнатура прежняя, родителя менять не надо. */
export function Surprise({ pl, onClose }: { pl: Player; onClose: () => void }) {
  return <SurpriseShow pl={pl} onClose={onClose} />;
}