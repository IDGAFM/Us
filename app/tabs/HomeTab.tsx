import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Dices, Disc3, Heart, Pause, Play, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { asset, coverSrc, HeartsRain, usePlayer } from '../extras';
import { DateField } from '../components/DateField';
import { Tile } from '../components/Tile';
import { useLive, useNow } from '../shared/hooks';
import { type SongRatingsMap, type VibeMap } from '../shared/types';
import { DAYS, MONTHS, YEARS, btn, card, inp, plural } from '../shared/ui';
import { ymd } from '../shared/utils';

type SongOfDay = { trackId: string; note?: string };
type WishCat = 'place' | 'games' | 'movies' | 'try';
type WishItem = { id: string; text: string; cat: WishCat; done: boolean };

const WISH_CATS: Record<WishCat, { label: string; single: string; emoji: string }> = {
  place: { label: 'Сходить', single: 'Сходить', emoji: '📍' },
  games: { label: 'Игры', single: 'Игра', emoji: '🎮' },
  movies: { label: 'Фильмы', single: 'Фильм', emoji: '🎬' },
  try: { label: 'Попробовать', single: 'Попробовать', emoji: '✨' },
};

const SOD_TAGS = ['🔥 В топ', '😭 До мурашек', '💃 На повтор', '🌙 Вайб'] as const;

export function HomeTab({ me = 'me', onSurprise, pl }: { me?: string; onSurprise: () => void; pl: ReturnType<typeof usePlayer> }) {
  const now = useNow();
  const [rainKey, setRainKey] = useState(0);
  const rm = useReducedMotion();
  const [cfg, reload] = useLive('settings', async () => {
    const { data } = await sb.from('settings').select('*');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);

  const save = async (key: string, value: string) => {
    if (!value) return false;
    const { error } = await sb.from('settings').upsert({ key, value });
    if (error) { alert('Не сохранилось: ' + error.message); return false; }
    reload();
    return true;
  };

  // Realtime вайб партнёра
  const partnerVibe = useMemo(() => {
    try {
      const o = JSON.parse(cfg.vibe_check || '{}') as VibeMap;
      const entry = Object.entries(o).find(([uid]) => uid !== me);
      return entry ? entry[1] : null;
    } catch {
      return null;
    }
  }, [cfg.vibe_check, me]);

  // Последняя каракуля с холста
  // Новые каракули лежат в Storage (в таблице только путь), старые — как раньше, в поле img
  const doodle = useMemo<{ img?: string; path?: string; author?: string; updatedAt?: string; kind?: 'free' | 'pixel' } | null>(() => {
    try {
      const o = JSON.parse(cfg.doodle_card || '');
      return o && (typeof o.path === 'string' || typeof o.img === 'string') ? o : null;
    } catch {
      return null;
    }
  }, [cfg.doodle_card]);

  const [doodleUrl, setDoodleUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!doodle) {
      setDoodleUrl(null);
      return;
    }
    if (!doodle.path) {
      setDoodleUrl(doodle.img ?? null);
      return;
    }
    let alive = true;
    sb.storage
      .from('album')
      .createSignedUrl(doodle.path, 86400)
      .then(({ data }) => {
        if (!alive) return;
        const u = data?.signedUrl;
        // t=… — чтобы после новой каракули браузер не показывал старую из кэша
        setDoodleUrl(u ? `${u}${u.includes('?') ? '&' : '?'}t=${encodeURIComponent(doodle.updatedAt ?? '')}` : (doodle.img ?? null));
      });
    return () => {
      alive = false;
    };
  }, [doodle]);

  // Оценки треков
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
    if (!error) reload();
  };

  // Песня дня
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
    reload();
  };

  // Хотелки и планы + рулетка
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
    reload();
  };

  const addWish = async () => {
    const text = wishText.trim();
    if (!text) return;
    setWishText('');
    await saveWishlist([{ id: crypto.randomUUID(), text, cat: wishCat, done: false }, ...wishlist]);
  };

  const toggleWish = (id: string) =>
    saveWishlist(wishlist.map((w) => (w.id === id ? { ...w, done: !w.done } : w)));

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
      setPreviewId(null);
      setWinnerId(roulettePool[0].id);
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
      }
    };

    tick();
  };

  const since = cfg.since ? new Date(cfg.since) : null;
  const sec = since ? Math.max(0, Math.floor((now - since.getTime()) / 1000)) : 0;
  const t = since ? ymd(since, new Date(now)) : null;
  const left = cfg.meet ? Math.floor((new Date(cfg.meet).getTime() - now) / 1000) : null;
  const parts = (s: number) => ({ d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 });
  const c = left !== null && left > 0 ? parts(left) : null;
  const total = Math.floor(sec / 86400), hh = Math.floor((sec % 86400) / 3600), mm = Math.floor((sec % 3600) / 60);

  return (
    <div className="grid gap-5">
      <section className="relative isolate overflow-hidden rounded-[2rem] p-7 text-center ring-1 ring-white/10" style={{ background: 'radial-gradient(120% 100% at 50% 0%, #5E2B62 0%, #2B1E40 62%)' }}>
        <video src={asset('vid.mp4')} autoPlay loop muted playsInline onError={(e) => (e.currentTarget.style.display = 'none')} className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30" />
        <motion.div className="mx-auto w-fit" animate={rm ? undefined : { scale: [1, 1.18, 1] }} transition={{ repeat: Infinity, duration: 1.6 }}>
          <Heart className="fill-coral text-coral" size={34} />
        </motion.div>
        <p className="mt-2 font-hand text-4xl text-lilac/80">мы вместе</p>
        {t ? <>
          <p className="mt-1 text-7xl font-extrabold leading-none text-gold sm:text-8xl">{total}</p>
          <p className="mt-2 text-lilac/70">{plural(total, DAYS)}</p>
          <p className="mt-3 text-lg text-lilac">
            {[t.y && `${t.y} ${plural(t.y, YEARS)}`, t.m && `${t.m} ${plural(t.m, MONTHS)}`, `${t.d} ${plural(t.d, DAYS)}`].filter(Boolean).join(' ')}
          </p>
          <div className="mt-6 flex justify-center gap-3"><Tile v={hh} label="часов" /><Tile v={mm} label="минут" /><Tile v={sec % 60} label="секунд" /></div>
        </> : <p className="py-8 text-lilac/60">Задай дату начала ниже</p>}
      </section>

      <div className="flex gap-3">
        <button className={btn + ' flex-1'} onClick={() => setRainKey((k) => k + 1)}>💗 Сердечки</button>
        <button className={btn + ' flex-1'} onClick={onSurprise}>💌 Сюрприз</button>
      </div>
      {rainKey > 0 && <HeartsRain key={rainKey} onDone={() => setRainKey(0)} />}

      {/* Live вайб-статус партнёра */}
      {partnerVibe && (
        <section className="flex items-center justify-between gap-3 rounded-3xl bg-plum/70 px-4 py-3 ring-1 ring-coral/35 backdrop-blur">
          <div className="flex items-center gap-2.5 min-w-0">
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

      {/* Открытка с каракулей с холста */}
      {doodle && doodleUrl && (
        <section className={card + ' flex items-center justify-between gap-4'}>
          <div className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-coral">
              {doodle.author && doodle.author !== me ? '🎨 Рисунок от партнёра ♥' : '🎨 Наша открытка'}
            </span>
            <p className="font-hand text-3xl text-lilac">Свежая каракуля с холста</p>
            <p className="text-xs text-lilac/55">Нарисовать новую можно во вкладке «Холст»</p>
          </div>
          <img
            src={doodleUrl}
            alt="Каракуля"
            style={{ imageRendering: doodle.kind === 'pixel' ? 'pixelated' : 'auto' }}
            className="h-24 w-24 shrink-0 rounded-2xl object-cover shadow-lg ring-1 ring-white/15"
          />
        </section>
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

          {/* Оценка песни дня сердечками + реакция партнёра */}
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

      <section className={card + ' text-center'}>
        <p className="font-hand text-4xl text-coral">до встречи</p>
        {left === null ? <p className="py-6 text-lilac/60">Задай дату встречи ниже</p>
          : c ? <div className="mt-4 flex justify-center gap-3"><Tile v={c.d} label="дней" wide /><Tile v={c.h} label="часов" /><Tile v={c.m} label="минут" /><Tile v={c.s} label="секунд" /></div>
          : <p className="py-6 font-hand text-5xl text-gold">Мы вместе! 🤍</p>}
      </section>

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