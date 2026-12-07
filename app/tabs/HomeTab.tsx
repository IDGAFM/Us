import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Dices, Disc3, Headphones, Heart, Pause, Play, Plus, RotateCcw, Sparkles, Trash2, Users, X } from 'lucide-react';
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
import { FxLayer, FX_LIST, fxNotify, pickFx } from '../fx';
import { SCENARIO_BY_ID, setPendingSurprise, type FxKind } from '../../lib/surprise';
import { DistanceWeather } from './DistanceWeather';
import { LettersCard } from './LettersCard';
import { SurprisePicker } from './SurprisePicker';

type SongOfDay = { trackId: string; note?: string };
type WishCat = 'place' | 'games' | 'movies' | 'try';
type WishItem = { id: string; text: string; cat: WishCat; done: boolean };
type DoodleEntry = {
  img?: string;
  path?: string;
  author?: string;
  updatedAt?: string;
  kind?: 'free' | 'pixel';
};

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

function MiniTimeRow({ h, m, s }: { h: number; m: number; s: number }) {
  const items = [
    { v: h, short: 'час', full: 'часов' },
    { v: m, short: 'мин', full: 'минут' },
    { v: s, short: 'сек', full: 'секунд' },
  ];
  return (
    <div className="mt-3.5 grid grid-cols-3 gap-1 sm:gap-2">
      {items.map((it) => (
        <div
          key={it.short}
          className="rounded-xl bg-ink/55 px-1 py-1.5 ring-1 ring-white/10 sm:rounded-2xl sm:py-2"
        >
          <p className="tabular-nums text-base font-bold leading-tight text-lilac sm:text-xl">
            {String(it.v).padStart(2, '0')}
          </p>
          <p className="mt-0.5 text-[10px] text-lilac/55 sm:text-[11px]">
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
      {/* свечение в центре */}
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

      {/* лучи от центра */}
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

      {/* туннель вложенных сердец */}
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

      {/* яркое ядро */}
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

      {/* искры-сердечки */}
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

export function HomeTab({ me = 'me', onSurprise, pl }: { me?: string; onSurprise: () => void; pl: ReturnType<typeof usePlayer> }) {
  const now = useNow();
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
    if (error) { alert('Не сохранилось: ' + error.message); return false; }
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
  const sodPlaying = !!(sodTrack && pl.track?.id === sodTrack.id && pl.playing);
  const sodRatings = sodTrack ? ratings[sodTrack.id] || {} : {};
  const mySodRating = sodRatings[me];
  const partnerSodRating = Object.entries(sodRatings).find(([uid]) => uid !== me)?.[1];

  const clearSongOfDay = async () => {
    await sb.from('settings').delete().eq('key', 'song_of_day');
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
          return {
            id: x.id,
            text: x.text,
            cat,
            done: Boolean(x.done),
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
    if (error) { alert('Не сохранилось: ' + error.message); return; }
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
    void saveWishlist(wishlist.map((w) => (w.id === id ? { ...w, done: !w.done } : w)));
    if (target && !target.done) {
      notifyPartner(me, `✅ <b>Выполнено из списка желаний:</b> ${esc(target.text)}`);
    }
  };

  const removeWish = (id: string) =>
    saveWishlist(wishlist.filter((w) => w.id !== id));

  const visibleWishes = useMemo(() => {
    const list = wishFilter === 'all' ? wishlist : wishlist.filter((w) => w.cat === wishFilter);
    return [...list].sort((a, b) => Number(a.done) - Number(b.done));
  }, [wishlist, wishFilter]);

  const roulettePool = useMemo(() => {
    const eligible = wishlist.filter((w) => !w.done && (w.cat === 'games' || w.cat === 'movies'));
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
  const parts = (s: number) => ({ d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 });
  const c = left !== null && left > 0 ? parts(left) : null;
  const total = Math.floor(sec / 86400), hh = Math.floor((sec % 86400) / 3600), mm = Math.floor((sec % 3600) / 60);

  const meetLabel =
    meetDate && !isNaN(meetDate.getTime())
      ? meetDate.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
      : 'скоро обнимемся';

  return (
    <div className="grid gap-5">
      {/* Неоновый туннель сердец при живом тыке */}
      <AnimatePresence>
        {incomingPulses.map((p) => (
          <NeonHeartPulseOverlay key={p.id} mine={p.mine} />
        ))}
      </AnimatePresence>

      {/* Два отсчёта рядом: слева «мы вместе» (двойной тап = живой тык), справа «до встречи» */}
      <div className="grid grid-cols-2 gap-3">
        <section
          onPointerUp={handleHeroTap}
          title="Двойной тап — отправить живой пульс ♥"
          className="relative isolate flex cursor-pointer touch-manipulation select-none flex-col justify-between overflow-hidden rounded-[1.75rem] p-3.5 text-center ring-1 ring-white/10 transition active:scale-[0.985] sm:rounded-[2rem] sm:p-6"
          style={{ background: 'radial-gradient(120% 100% at 50% 0%, #5E2B62 0%, #2B1E40 68%)' }}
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

          {/* Локальная волна при отправке живого тыка */}
          <AnimatePresence>
            {sentPulseAnim > 0 && (
              <motion.span
                key={sentPulseAnim}
                initial={{ scale: 0.2, opacity: 0.8 }}
                animate={{ scale: 2.4, opacity: 0 }}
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
                    : { scale: [1, 1.18, 1] }
              }
              transition={sentPulseAnim > 0 ? { duration: 0.55 } : { repeat: Infinity, duration: 1.6 }}
            >
              <Heart className="fill-coral text-coral" size={24} />
            </motion.div>
            <p className="mt-1.5 font-hand text-2xl leading-none text-lilac/85 sm:text-3xl">мы вместе</p>
            <p className="mt-1 text-[10px] text-coral/75">
              {sentPulseAnim > 0 ? '💓 пульс улетел!' : 'двойной тап — тык ♥'}
            </p>
          </div>

          {t ? (
            <div className="mt-1.5">
              <p className="tabular-nums text-5xl font-extrabold leading-none text-gold sm:text-6xl">{total}</p>
              <p className="mt-1 text-xs text-lilac/70">{plural(total, ['день', 'дня', 'дней'])}</p>
              <p className="mt-1.5 truncate text-[11px] text-lilac/80 sm:text-xs">
                {[
                  t.y && `${t.y} ${plural(t.y, ['год', 'года', 'лет'])}`,
                  t.m && `${t.m} ${plural(t.m, ['месяц', 'месяца', 'месяцев'])}`,
                  `${t.d} ${plural(t.d, ['день', 'дня', 'дней'])}`,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
              <MiniTimeRow h={hh} m={mm} s={sec % 60} />
            </div>
          ) : (
            <p className="my-auto py-6 text-xs text-lilac/60">Задай дату начала ниже</p>
          )}
        </section>

        <section
          className="relative isolate flex flex-col justify-between overflow-hidden rounded-[1.75rem] p-3.5 text-center ring-1 ring-white/10 sm:rounded-[2rem] sm:p-6"
          style={{ background: 'radial-gradient(120% 100% at 50% 0%, #4A285B 0%, #2B1E40 68%)' }}
        >
          <div>
            <Sparkles className="mx-auto text-gold" size={24} />
            <p className="mt-1.5 font-hand text-2xl leading-none text-coral sm:text-3xl">до встречи</p>
          </div>

          {left === null ? (
            <p className="my-auto py-6 text-xs text-lilac/60">Задай дату встречи ниже</p>
          ) : c ? (
            <div className="mt-2">
              <p className="tabular-nums text-5xl font-extrabold leading-none text-coral sm:text-6xl">{c.d}</p>
              <p className="mt-1 text-xs text-lilac/70">{plural(c.d, ['день', 'дня', 'дней'])}</p>
              <p className="mt-1.5 truncate text-[11px] text-gold/85 sm:text-xs">{meetLabel}</p>
              <MiniTimeRow h={c.h} m={c.m} s={c.s} />
            </div>
          ) : (
            <div className="my-auto py-4">
              <p className="font-hand text-3xl leading-tight text-gold sm:text-4xl">Мы вместе! 🤍</p>
            </div>
          )}
        </section>
      </div>

      <div className="flex gap-3">
        <button
          className={btn + ' flex-1'}
          onClick={() => {
            const kind = fxPref === 'random' ? pickFx() : fxPref;
            setFx({ kind, key: Date.now() });
            notifyPartner(me, `💗 <b>Тебе отправили ${fxNotify(kind)}!</b>`);
          }}
        >
          💗 Сердечки
        </button>
        <button
          className={btn + ' flex-1'}
          onClick={() => setPickerOpen(true)}
        >
          💌 Сюрприз
        </button>
      </div>
      <div className="-mt-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-lilac/60">
        <span>эффект:</span>
        {([{ id: 'random', emoji: '🎲', label: 'Случайный' }, ...FX_LIST] as { id: FxKind | 'random'; emoji: string; label: string }[]).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFxPref(f.id)}
            title={f.label}
            className={`grid h-7 w-7 place-items-center rounded-full text-sm ring-1 transition active:scale-90 ${fxPref === f.id ? 'bg-gold/25 ring-gold' : 'ring-white/15'}`}
          >
            {f.emoji}
          </button>
        ))}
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

      <DistanceWeather me={me} cfg={cfg} reload={reload} />
      <LettersCard me={me} cfg={cfg} reload={reload} pl={pl} />

      {/* Live вайб-статус партнёра */}
      {partnerVibe && (
        <section className="flex items-center justify-between gap-3 rounded-3xl bg-plum/70 px-4 py-3 ring-1 ring-coral/35 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400" />
            <div className="min-w-0">
              <p className="text-[11px] text-lilac/60">Сейчас у второй половинки ♥</p>
              <p className="truncate text-sm font-semibold text-lilac">{partnerVibe.mode}</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-ink/70 px-3 py-1 text-xs font-bold text-gold ring-1 ring-white/10">
            🔋 {partnerVibe.battery}%
          </span>
        </section>
      )}

      {/* Сейчас играет */}
      {nowPlayingInfo && (
        <section className="flex items-center justify-between gap-3 rounded-3xl bg-plum/75 px-4 py-3 ring-1 ring-gold/40 backdrop-blur">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl bg-ink/70 ring-1 ring-white/15">
              {coverSrc(nowPlayingInfo.track.cover) ? (
                <img src={coverSrc(nowPlayingInfo.track.cover)} alt="" className="h-full w-full object-cover" />
              ) : (
                <Disc3 size={20} className="text-gold" />
              )}
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-[11px] font-medium text-gold">
                <Headphones size={12} />
                <span>
                  {nowPlayingInfo.isMine
                    ? 'Сейчас играет у тебя (видно партнёру)'
                    : 'Сейчас играет у второй половинки ♥'}
                </span>
              </p>
              <p className="truncate text-sm font-semibold text-lilac">{nowPlayingInfo.track.title}</p>
            </div>
          </div>
          {nowPlayingInfo.isMine ? (
            <button
              type="button"
              onClick={async () => {
                await sb.from('settings').delete().eq('key', 'now_playing');
                await reload();
                roomSocket.broadcastSync('settings');
              }}
              className="shrink-0 rounded-full bg-ink/70 px-3 py-1.5 text-xs text-lilac/75 ring-1 ring-white/15 transition hover:text-coral"
            >
              Снять
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                pl.track?.id === nowPlayingInfo.track.id
                  ? pl.toggle()
                  : pl.playById(nowPlayingInfo.track.id)
              }
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-coral px-3.5 py-2 text-xs font-semibold text-ink shadow-sm transition active:scale-95"
            >
              {pl.track?.id === nowPlayingInfo.track.id && pl.playing ? (
                <>
                  <Pause size={13} className="fill-ink" />
                  <span>Пауза</span>
                </>
              ) : (
                <>
                  <Play size={13} className="fill-ink" />
                  <span>Слушать</span>
                </>
              )}
            </button>
          )}
        </section>
      )}

      {/* Блок каракуль */}
      <section className={card + ' grid gap-3.5'}>
        <div className="flex items-center justify-between">
          <p className="font-hand text-3xl text-coral">🎨 Наши каракули</p>
          <span className="text-[11px] text-lilac/50">вкладка «Холст»</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5 rounded-2xl bg-ink/55 p-2.5 ring-1 ring-coral/25">
            <span className="truncate text-center text-[11px] font-semibold text-coral">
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
              <div className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-white/15 bg-[#1A1128]/60 p-2 text-center text-[11px] text-lilac/45">
                Ждём рисунок ♥
              </div>
            )}
          </div>

          <div className="grid gap-1.5 rounded-2xl bg-ink/55 p-2.5 ring-1 ring-gold/25">
            <span className="truncate text-center text-[11px] font-semibold text-gold">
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
              <div className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-white/15 bg-[#1A1128]/60 p-2 text-center text-[11px] text-lilac/45">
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
              <span className="text-[11px] text-lilac/55">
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
            <div className="grid place-items-center rounded-xl border border-dashed border-white/15 bg-[#1A1128]/50 py-6 text-center text-xs text-lilac/50">
              Общий холст пока пуст — начните рисовать вдвоём во вкладке «Холст» 🎨
            </div>
          )}
        </div>
      </section>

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
              <button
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

      {sodTrack && (
        <section className={card + ' grid gap-3'}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-gold">
              <Sparkles size={14} /> Песня дня
            </span>
            <button onClick={clearSongOfDay} aria-label="Открепить песню дня" className="rounded-full p-1 text-lilac/45 hover:text-lilac">
              <X size={15} />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => (pl.track?.id === sodTrack.id ? pl.toggle() : pl.playById(sodTrack.id))}
              className="group relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-ink/60 ring-1 ring-white/15"
            >
              {coverSrc(sodTrack.cover) ? (
                <img src={coverSrc(sodTrack.cover)} alt="" className="h-full w-full object-cover" />
              ) : (
                <Disc3 size={24} className="text-gold" />
              )}
              <span className="absolute inset-0 grid place-items-center bg-black/35 text-white transition group-hover:bg-black/50">
                {sodPlaying ? <Pause size={18} className="fill-white" /> : <Play size={18} className="fill-white" />}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-lilac">{sodTrack.title}</p>
              {songOfDay?.note ? (
                <p className="mt-0.5 font-hand text-2xl leading-6 text-coral">«{songOfDay.note}»</p>
              ) : (
                <p className="truncate text-xs text-lilac/55">{sodTrack.note || sodTrack.badge || 'Наш трек на сегодня'}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => {
                const active = (mySodRating?.hearts || 0) >= n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => rateSod(sodTrack.id, { hearts: n })}
                    className="p-0.5 transition active:scale-125"
                  >
                    <Heart size={16} className={active ? 'fill-coral text-coral' : 'text-lilac/35'} />
                  </button>
                );
              })}
              {partnerSodRating && (
                <span className="ml-2 rounded-full bg-ink/70 px-2.5 py-0.5 text-[11px] text-coral">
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
                  className={`rounded-full px-2 py-0.5 text-[11px] transition ${
                    mySodRating?.tag === tg ? 'bg-coral font-semibold text-ink' : 'bg-ink/55 text-lilac/70'
                  }`}
                >
                  {tg}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className={card + ' grid gap-3.5'}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-hand text-4xl text-gold">Хотелки и планы</p>
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-lilac/45 sm:inline">игры и фильмы</span>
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

        <div className="flex flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setWishFilter('all')}
            className={`rounded-full px-3 py-1 ring-1 ring-white/15 transition ${wishFilter === 'all' ? 'bg-lilac font-semibold text-ink' : 'text-lilac/70 hover:text-lilac'}`}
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
                className={`rounded-full px-3 py-1 ring-1 ring-white/15 transition ${wishFilter === k ? 'bg-lilac font-semibold text-ink' : 'text-lilac/70 hover:text-lilac'}`}
              >
                {WISH_CATS[k].emoji} {WISH_CATS[k].label}{cnt > 0 ? ` (${cnt})` : ''}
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
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-gold">
                    🎉 Выпало · {WISH_CATS[activeWinner.cat].emoji} {WISH_CATS[activeWinner.cat].single}
                  </span>
                  <p className="mt-0.5 text-base font-semibold text-lilac">{activeWinner.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWinnerId(null)}
                  aria-label="Закрыть результат"
                  className="rounded-full p-1 text-lilac/50 hover:text-lilac"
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

        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(Object.keys(WISH_CATS) as WishCat[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setWishCat(k)}
                className={`rounded-xl py-1.5 text-xs ring-1 transition ${wishCat === k ? 'bg-coral/25 font-semibold text-lilac ring-coral' : 'bg-ink/40 text-lilac/65 ring-white/10'}`}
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
            <button type="button" onClick={addWish} disabled={!wishText.trim()} className={btn + ' shrink-0 !px-4 !py-2.5'} aria-label="Добавить идею">
              <Plus size={18} />
            </button>
          </div>
        </div>

        {visibleWishes.length === 0 ? (
          <p className="py-3 text-center text-xs text-lilac/50">Пока пусто — добавьте первую идею ✨</p>
        ) : (
          <div className="grid gap-1.5">
            {visibleWishes.map((w) => {
              const isWinner = activeWinner?.id === w.id;
              return (
                <div
                  key={w.id}
                  className={`flex items-center gap-2.5 rounded-2xl px-3 py-2.5 transition ${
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
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full transition ${w.done ? 'bg-gold text-ink' : 'ring-1 ring-white/30 hover:ring-coral'}`}
                  >
                    {w.done && <Check size={14} />}
                  </button>
                  <span className="text-sm">{WISH_CATS[w.cat].emoji}</span>
                  <span className={`min-w-0 flex-1 text-sm ${w.done ? 'line-through text-lilac/50' : 'text-lilac'}`}>
                    {w.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeWish(w.id)}
                    aria-label="Удалить"
                    className="p-1 text-lilac/35 hover:text-coral"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <details className={card + ' text-sm'}>
        <summary className="cursor-pointer text-lilac/70">Изменить даты</summary>
        <div className="mt-4 grid gap-3">
          <DateField label="Мы вместе с" value={cfg.since} onSave={(v) => save('since', v)} />
          <DateField label="Встреча" value={cfg.meet} onSave={(v) => save('meet', v)} />
        </div>
      </details>
    </div>
  );
}