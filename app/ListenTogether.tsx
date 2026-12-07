'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Headphones, RefreshCw, X } from 'lucide-react';
import { esc, notifyPartner } from '../lib/notify';
import { sb } from '../lib/supabase';
import type { Player } from './extras';
import { roomSocket, useLive } from './shared/hooks';
import { fetchSettingsLight } from './shared/settings';

/* «Слушаем вместе».
   Состояние сессии лежит в settings: key = "listen", value = JSON {trackId, by, playing, pos, at, v}:
     pos — позиция в секундах на момент at (Date.now() автора), playing — идёт ли воспроизведение.
   Ожидаемая позиция у партнёра = pos + (сейчас − at) / 1000, так что задержка доставки компенсируется сама.
   Позиция синхронизируется только у треков-файлов (kind 'audio'). У YouTube/Spotify синхронизируется трек и пауза/play.
   Компонент монтируется ОДИН раз рядом с pl.audio (на любой вкладке), он же рисует плавающую плашку. */

interface Session {
  trackId: string;
  by: string;
  playing: boolean;
  pos: number;
  at: number;
  v: number;
}

const TTL = 6 * 3600 * 1000;

function parseSession(raw?: string): Session | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o.trackId !== 'string' || typeof o.by !== 'string') return null;
    const s: Session = { trackId: o.trackId, by: o.by, playing: !!o.playing, pos: Number(o.pos) || 0, at: Number(o.at) || 0, v: Number(o.v) || 0 };
    if (Date.now() - s.v > TTL) return null;
    return s;
  } catch {
    return null;
  }
}

const expected = (s: Session) => (s.playing ? s.pos + Math.max(0, Date.now() - s.at) / 1000 : s.pos);

export function ListenTogether({ me, pl }: { me: string; pl: Player }) {
  const [cfg, reload] = useLive('settings', fetchSettingsLight, {} as Record<string, string>);
  const session = useMemo(() => parseSession(cfg.listen), [cfg.listen]);
  const [joined, setJoined] = useState(false);
  const [note, setNote] = useState('');

  const plRef = useRef(pl);
  plRef.current = pl;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const joinedRef = useRef(joined);
  joinedRef.current = joined;

  const applyingUntil = useRef(0); // пока идёт применение чужой команды, свои изменения не публикуем
  const lastLocalChange = useRef(0);
  const lastApplied = useRef(0);
  const hadSession = useRef(false);
  const pubTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pollTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const say = (t: string) => {
    setNote(t);
    setTimeout(() => setNote(''), 2800);
  };
  const suppress = (ms: number) => {
    applyingUntil.current = Math.max(applyingUntil.current, Date.now() + ms);
  };

  /* ───── публикация своего состояния ───── */
  const publish = async () => {
    const p = plRef.current;
    if (!p.track) return;
    const now = Date.now();
    const s: Session = { trackId: p.track.id, by: me, playing: p.playing, pos: p.track.kind === 'audio' ? p.time.cur : 0, at: now, v: now };
    const { error } = await sb.from('settings').upsert({ key: 'listen', value: JSON.stringify(s) });
    if (error) {
      say('Не получилось синхронизировать');
      return;
    }
    await reload();
    roomSocket.broadcastSync('settings');
  };
  const schedulePublish = () => {
    clearTimeout(pubTimer.current);
    pubTimer.current = setTimeout(() => void publish(), 350);
  };

  /* ───── применение чужого состояния ───── */
  const applyRemote = (s: Session) => {
    const p = plRef.current;
    const target = p.tracks.find((t) => t.id === s.trackId);
    if (!target || target.kind === 'external') {
      say('У тебя нет этого трека');
      return;
    }
    suppress(8000);
    clearInterval(pollTimer.current);
    if (p.track?.id !== s.trackId) p.playById(s.trackId);
    else if (s.playing !== p.playing) p.toggle();

    // дожидаемся загрузки трека и доводим позицию и play/pause до нужных
    let tries = 0;
    pollTimer.current = setInterval(() => {
      tries++;
      const q = plRef.current;
      const cur = sessionRef.current && sessionRef.current.v >= s.v ? sessionRef.current : s;
      const ready = q.track?.id === s.trackId && (target.kind !== 'audio' || q.time.dur > 0);
      if (ready || tries > 24) {
        clearInterval(pollTimer.current);
        if (ready) {
          if (target.kind === 'audio') {
            const pos = expected(cur);
            if (Number.isFinite(pos) && pos > 0 && pos < q.time.dur - 1) q.seek(pos);
          }
          if (cur.playing !== q.playing) q.toggle();
        }
        applyingUntil.current = Date.now() + 1500; // хвост после применения
      }
    }, 250);
  };

  /* ───── реакция на новое состояние от партнёра ───── */
  useEffect(() => {
    if (session) hadSession.current = true;
    else if (hadSession.current && joinedRef.current) {
      hadSession.current = false;
      setJoined(false);
      say('Совместное прослушивание закончилось');
    }
    if (!session || !joined || session.by === me || session.v <= lastApplied.current) return;
    lastApplied.current = session.v;
    applyRemote(session);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.listen, joined]);

  /* ───── свои действия → публикуем (смена трека, play/pause) ───── */
  const trackId = pl.track?.id;
  useEffect(() => {
    if (!joinedRef.current || Date.now() < applyingUntil.current || !trackId) return;
    const s = sessionRef.current;
    if (s && s.trackId === trackId) return;
    lastLocalChange.current = Date.now();
    schedulePublish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId]);

  useEffect(() => {
    if (!joinedRef.current || Date.now() < applyingUntil.current || !plRef.current.track) return;
    const s = sessionRef.current;
    if (!s || s.trackId !== plRef.current.track.id || s.playing === pl.playing) return;
    lastLocalChange.current = Date.now();
    schedulePublish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pl.playing]);

  /* ───── перемотка вручную + коррекция дрейфа ───── */
  useEffect(() => {
    if (!joined) return;
    let lastCur = plRef.current.time.cur;
    let lastT = Date.now();
    let driftAt = 0;
    const t = setInterval(() => {
      const p = plRef.current;
      const now = Date.now();
      const audio = p.track?.kind === 'audio';
      const cur = p.time.cur;
      const elapsed = (now - lastT) / 1000;
      const delta = cur - lastCur;
      lastCur = cur;
      lastT = now;
      if (!audio || p.buffering) return;
      const free = now >= applyingUntil.current;

      // пользователь сам перемотал → шлём партнёру
      const jump = Math.abs(delta - (p.playing ? elapsed : 0));
      if (free && jump > 1.8) {
        lastLocalChange.current = now;
        schedulePublish();
        return;
      }

      // раз в 4 с подтягиваем себя к автору сессии, если разъехались
      const s = sessionRef.current;
      if (!s || s.by === me || !free || now - driftAt < 4000 || now - lastLocalChange.current < 3000) return;
      if (s.trackId !== p.track?.id) return;
      driftAt = now;
      if (s.playing !== p.playing) {
        suppress(1500);
        p.toggle();
        return;
      }
      if (s.playing && p.playing) {
        const diff = cur - expected(s);
        if (Math.abs(diff) > 1.2) {
          suppress(1500);
          p.seek(Math.max(0, expected(s)));
        }
      }
    }, 500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined]);

  useEffect(
    () => () => {
      clearTimeout(pubTimer.current);
      clearInterval(pollTimer.current);
    },
    [],
  );

  /* ───── кнопки ───── */
  const start = () => {
    const p = plRef.current;
    if (!p.track || p.track.kind === 'external') {
      say('Сначала включи трек в «Музыке»');
      return;
    }
    setJoined(true);
    void publish();
    notifyPartner(me, `🎧 <b>Хочет слушать вместе:</b> ${esc(p.track.title)}. Открой приложение и нажми «Присоединиться» 💞`);
  };
  const join = () => {
    const s = sessionRef.current;
    if (!s) return;
    lastApplied.current = s.v;
    setJoined(true);
    applyRemote(s); // прямо внутри тапа, иначе iOS не даст запустить звук
  };
  const resync = () => {
    const s = sessionRef.current;
    if (s && s.by !== me) {
      lastApplied.current = s.v;
      applyRemote(s);
    } else void publish();
  };
  const leave = () => {
    setJoined(false);
    hadSession.current = false;
  };
  const endForBoth = async () => {
    setJoined(false);
    hadSession.current = false;
    await sb.from('settings').delete().eq('key', 'listen');
    await reload();
    roomSocket.broadcastSync('settings');
  };

  const pill = 'pointer-events-auto flex items-center gap-2 rounded-full bg-[#1d1330]/95 px-3 py-1.5 text-xs text-lilac shadow-lg ring-1 ring-white/20 backdrop-blur';
  const btn = 'rounded-full px-3 py-1 text-xs font-semibold active:scale-95';
  const sTrack = session ? pl.tracks.find((t) => t.id === session.trackId) : undefined;

  let body: ReactNode = null;
  if (joined) {
    body = (
      <div className={pill}>
        <Headphones size={14} className="shrink-0 text-gold" />
        <span className="max-w-[150px] truncate">Слушаем вместе{sTrack ? ` · ${sTrack.title}` : ''}</span>
        <button onClick={resync} aria-label="Синхронизировать" className="grid h-7 w-7 place-items-center rounded-full ring-1 ring-white/20 active:scale-95">
          <RefreshCw size={13} />
        </button>
        <button onClick={leave} className={btn + ' ring-1 ring-white/20'}>Выйти</button>
        <button onClick={() => void endForBoth()} aria-label="Закончить для обоих" className="grid h-7 w-7 place-items-center rounded-full text-coral ring-1 ring-coral/40 active:scale-95">
          <X size={13} />
        </button>
      </div>
    );
  } else if (session && session.by !== me) {
    body = (
      <div className={pill}>
        <Headphones size={14} className="shrink-0 text-gold" />
        <span className="max-w-[170px] truncate">Слушает {sTrack ? `«${sTrack.title}»` : 'музыку'} ♥</span>
        <button onClick={join} className={btn + ' bg-coral text-ink'}>Присоединиться</button>
      </div>
    );
  } else if (pl.track && pl.playing) {
    body = (
      <div className={pill + ' opacity-80'}>
        <button onClick={start} className="flex items-center gap-1.5">
          <Headphones size={14} className="text-gold" />
          Слушать вместе
        </button>
      </div>
    );
  }

  if (!body && !note) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[45] flex flex-col items-center gap-1.5" style={{ top: 'max(env(safe-area-inset-top), 8px)' }}>
      {body}
      {note && <span className="pointer-events-none rounded-full bg-black/80 px-3 py-1 text-xs text-lilac">{note}</span>}
    </div>
  );
}
