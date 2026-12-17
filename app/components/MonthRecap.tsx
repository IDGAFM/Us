'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarHeart, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { Sheet } from '../ui/Sheet';
import { Chip } from '../ui/Chip';
import { Skeleton } from '../ui/Skeleton';
import { DAYS, plural } from '../shared/ui';

/* «Итоги месяца» в стиле Wrapped. Всё считается на устройстве по уже существующим данным. */

type Row = { author: string; created_at: string };
type PhotoRow = Row & { kind: string | null };
type MoodRow = Row & { emoji: string | null };
type SongRow = Row & { id: string; title: string | null };

export type Recap = {
  label: string;
  daysTogether: number | null;
  photos: { me: number; partner: number; videos: number; total: number };
  moods: { me: number; partner: number; total: number; topMe?: string; topPartner?: string };
  songs: { me: number; partner: number; top?: { title: string; hearts: number } };
  letters: { me: number; partner: number };
  best?: { label: string; count: number };
  total: number;
};

const monthName = (y: number, m: number) => {
  const s = new Date(y, m, 1).toLocaleString('ru-RU', { month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const topEmoji = (rows: MoodRow[], who: (a: string) => boolean) => {
  const c = new Map<string, number>();
  rows.filter((r) => who(r.author) && r.emoji).forEach((r) => c.set(r.emoji!, (c.get(r.emoji!) || 0) + 1));
  let best: string | undefined;
  let n = 0;
  c.forEach((v, k) => {
    if (v > n) {
      n = v;
      best = k;
    }
  });
  return best;
};

export function buildRecap(args: {
  me: string;
  y: number;
  m: number;
  photos: PhotoRow[];
  moods: MoodRow[];
  songs: SongRow[];
  cfg: Record<string, string>;
}): Recap {
  const { me, y, m, photos, moods, songs, cfg } = args;
  const start = new Date(y, m, 1).getTime();
  const end = new Date(y, m + 1, 1).getTime();
  const mine = (a: string) => a === me;
  const theirs = (a: string) => !!a && a !== me;

  const letters = { me: 0, partner: 0 };
  const days = new Map<string, number>();
  const bump = (iso: string | number) => {
    const d = new Date(iso);
    const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    days.set(k, (days.get(k) || 0) + 1);
  };
  photos.forEach((p) => bump(p.created_at));
  moods.forEach((p) => bump(p.created_at));
  songs.forEach((p) => bump(p.created_at));

  for (const [k, v] of Object.entries(cfg)) {
    if (!k.startsWith('letter:')) continue;
    try {
      const l = JSON.parse(v) as { by?: string; at?: string };
      const t = l.at ? Date.parse(l.at) : NaN;
      if (!Number.isFinite(t) || t < start || t >= end) continue;
      if (l.by === me) letters.me += 1;
      else letters.partner += 1;
      bump(t);
    } catch {}
  }

  // любимый трек: среди добавленных в этом месяце, по сумме сердечек обоих
  let top: Recap['songs']['top'];
  try {
    const ratings = JSON.parse(cfg.song_ratings || '{}') as Record<string, Record<string, { hearts?: number }>>;
    songs.forEach((s) => {
      const r = ratings['db:' + s.id] || ratings[s.id] || {};
      const hearts = Object.values(r).reduce((a, x) => a + (x?.hearts || 0), 0);
      if (hearts > 0 && (!top || hearts > top.hearts)) top = { title: s.title || 'без названия', hearts };
    });
  } catch {}

  let best: Recap['best'];
  days.forEach((count, k) => {
    if (!best || count > best.count) {
      const [yy, mm, dd] = k.split('-').map(Number) as [number, number, number];
      best = { count, label: new Date(yy, mm, dd).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) };
    }
  });

  const sinceMs = cfg.since ? Date.parse(cfg.since) : NaN;
  const daysTogether = Number.isFinite(sinceMs) ? Math.max(0, Math.floor((Math.min(Date.now(), end) - sinceMs) / 86400000)) : null;

  const ph = { me: photos.filter((p) => mine(p.author)).length, partner: photos.filter((p) => theirs(p.author)).length };
  const mo = { me: moods.filter((p) => mine(p.author)).length, partner: moods.filter((p) => theirs(p.author)).length };
  const so = { me: songs.filter((p) => mine(p.author)).length, partner: songs.filter((p) => theirs(p.author)).length };

  return {
    label: `${monthName(y, m)} ${y}`,
    daysTogether,
    photos: { ...ph, total: photos.length, videos: photos.filter((p) => p.kind === 'video').length },
    moods: { ...mo, total: moods.length, topMe: topEmoji(moods, mine), topPartner: topEmoji(moods, theirs) },
    songs: { ...so, top },
    letters,
    best,
    total: photos.length + moods.length + songs.length + letters.me + letters.partner,
  };
}

/* ───────── карточки ───────── */

const Big = ({ children }: { children: React.ReactNode }) => (
  <p className="font-hand text-[5.5rem] leading-none text-coral">{children}</p>
);
const Pair = ({ me, partner }: { me: number | string; partner: number | string }) => (
  <div className="mt-5 grid w-full grid-cols-2 gap-3">
    <div className="rounded-2xl bg-white/10 px-3 py-3">
      <p className="text-2xl font-bold text-lilac">{me}</p>
      <p className="text-xs text-lilac/70">Ты</p>
    </div>
    <div className="rounded-2xl bg-white/10 px-3 py-3">
      <p className="text-2xl font-bold text-lilac">{partner}</p>
      <p className="text-xs text-lilac/70">Партнёр</p>
    </div>
  </div>
);

function slidesFor(r: Recap): { key: string; node: React.ReactNode }[] {
  const s: { key: string; node: React.ReactNode }[] = [];
  s.push({
    key: 'intro',
    node: (
      <>
        <p className="text-sm uppercase tracking-widest text-lilac/70">Итоги месяца</p>
        <p className="mt-2 font-hand text-6xl leading-none text-lilac">{r.label}</p>
        {r.daysTogether !== null && (
          <p className="mt-5 text-base text-lilac/85">
            Вы вместе уже <b className="text-coral">{r.daysTogether}</b> {plural(r.daysTogether, DAYS)}
          </p>
        )}
        <p className="mt-2 text-sm text-lilac/70">
          {r.total > 0 ? `За этот месяц вы оставили друг другу ${r.total} ${plural(r.total, ['след', 'следа', 'следов'])}` : 'В этом месяце пока тихо, самое время это исправить'}
        </p>
      </>
    ),
  });
  if (r.total === 0) return s;
  s.push({
    key: 'photos',
    node: (
      <>
        <p className="text-sm text-lilac/70">В альбоме</p>
        <Big>{r.photos.total}</Big>
        <p className="text-base text-lilac/85">
          {plural(r.photos.total, ['новый кадр', 'новых кадра', 'новых кадров'])}
          {r.photos.videos > 0 && ` · из них видео: ${r.photos.videos}`}
        </p>
        <Pair me={r.photos.me} partner={r.photos.partner} />
      </>
    ),
  });
  s.push({
    key: 'moods',
    node: (
      <>
        <p className="text-sm text-lilac/70">Настроения</p>
        <Big>{r.moods.total}</Big>
        <p className="text-base text-lilac/85">{plural(r.moods.total, ['запись', 'записи', 'записей'])}</p>
        <div className="mt-5 grid w-full grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/10 px-3 py-3">
            <p className="text-4xl" aria-label={r.moods.topMe ? `Твоё частое настроение ${r.moods.topMe}` : 'нет данных'}>
              {r.moods.topMe || '·'}
            </p>
            <p className="mt-1 text-xs text-lilac/70">У тебя чаще всего</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-3 py-3">
            <p className="text-4xl" aria-label={r.moods.topPartner ? `Частое настроение партнёра ${r.moods.topPartner}` : 'нет данных'}>
              {r.moods.topPartner || '·'}
            </p>
            <p className="mt-1 text-xs text-lilac/70">У партнёра чаще всего</p>
          </div>
        </div>
      </>
    ),
  });
  s.push({
    key: 'music',
    node: (
      <>
        <p className="text-sm text-lilac/70">Музыка и письма</p>
        <Big>{r.songs.me + r.songs.partner}</Big>
        <p className="text-base text-lilac/85">{plural(r.songs.me + r.songs.partner, ['новый трек', 'новых трека', 'новых треков'])}</p>
        {r.songs.top && (
          <p className="mt-3 rounded-2xl bg-white/10 px-4 py-2.5 text-sm text-lilac">
            Самый тёплый: «{r.songs.top.title}» · ♥ {r.songs.top.hearts}
          </p>
        )}
        <p className="mt-4 text-sm text-lilac/85">
          💌 Писем: {r.letters.me + r.letters.partner} (ты: {r.letters.me}, партнёр: {r.letters.partner})
        </p>
      </>
    ),
  });
  if (r.best) {
    s.push({
      key: 'best',
      node: (
        <>
          <p className="text-sm text-lilac/70">Самый яркий день</p>
          <p className="mt-2 font-hand text-6xl leading-none text-coral">{r.best.label}</p>
          <p className="mt-4 text-base text-lilac/85">
            {r.best.count} {plural(r.best.count, ['событие', 'события', 'событий'])} в приложении
          </p>
          <p className="mt-6 text-sm text-lilac/70">Спасибо, что вы есть друг у друга 💗</p>
        </>
      ),
    });
  }
  return s;
}

/* ───────── шторка ───────── */

const cache = new Map<string, Recap>();

export function RecapSheet({
  open,
  onClose,
  me,
  cfg,
  initialMonth,
}: {
  open: boolean;
  onClose: () => void;
  me: string;
  cfg: Record<string, string>;
  /** Какой месяц открыть первым: [год, месяц 0–11] */
  initialMonth?: [number, number];
}) {
  const months = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // подпись настроек: перечитываем итоги, только если реально изменились письма, дата или рейтинги
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const sig = useMemo(
    () => `${cfg.since || ''}|${(cfg.song_ratings || '').length}|${Object.keys(cfg).filter((k) => k.startsWith('letter:')).join(',')}`,
    [cfg]
  );

  const [sel, setSel] = useState(0);
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const [recap, setRecap] = useState<Recap | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const want = initialMonth ? months.findIndex((x) => x.y === initialMonth[0] && x.m === initialMonth[1]) : 0;
    setSel(want >= 0 ? want : 0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined;
    const { y, m } = months[sel]!;
    const key = `${me}:${y}-${m}:${sig}`;
    setIdx(0);
    setFailed(false);
    const hit = cache.get(key);
    if (hit) {
      setRecap(hit);
      return undefined;
    }
    setRecap(null);
    let alive = true;
    const from = new Date(y, m, 1).toISOString();
    const to = new Date(y, m + 1, 1).toISOString();
    void (async () => {
      try {
        const [p, mo, so] = await Promise.all([
          sb.from('photos').select('author,kind,created_at').gte('created_at', from).lt('created_at', to).limit(2000),
          sb.from('moods').select('author,emoji,created_at').gte('created_at', from).lt('created_at', to).limit(2000),
          sb.from('songs').select('id,author,title,created_at').gte('created_at', from).lt('created_at', to).limit(2000),
        ]);
        if (p.error || mo.error || so.error) throw new Error('load');
        const r = buildRecap({
          me, y, m, cfg: cfgRef.current,
          photos: (p.data || []) as PhotoRow[],
          moods: (mo.data || []) as MoodRow[],
          songs: (so.data || []) as SongRow[],
        });
        // текущий месяц ещё идёт, поэтому его не кэшируем надолго
        if (sel > 0) cache.set(key, r);
        if (alive) setRecap(r);
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, sel, me, months, sig]);

  const slides = useMemo(() => (recap ? slidesFor(recap) : []), [recap]);
  const go = (n: number) => {
    if (n < 0 || n >= slides.length) return;
    setDir(n > idx ? 1 : -1);
    setIdx(n);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Итоги месяца">
      <div className="grid gap-3 px-1">
        <div role="group" aria-label="Месяц" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" data-no-swipe>
          {months.map((x, i) => (
            <Chip key={`${x.y}-${x.m}`} selected={sel === i} onClick={() => setSel(i)} className="shrink-0">
              {monthName(x.y, x.m)}
            </Chip>
          ))}
        </div>

        {failed ? (
          <p role="alert" className="rounded-2xl bg-white/5 px-4 py-6 text-center text-sm text-lilac/80">
            Не удалось загрузить итоги. Проверьте интернет и выберите месяц ещё раз.
          </p>
        ) : !recap ? (
          <div className="grid gap-3 rounded-[1.75rem] bg-white/5 p-6" aria-busy="true">
            <Skeleton className="mx-auto h-4 w-1/3" />
            <Skeleton className="mx-auto h-16 w-2/3" />
            <Skeleton className="mx-auto h-4 w-1/2" />
          </div>
        ) : (
          <>
            <div className="flex gap-1.5" aria-hidden>
              {slides.map((s, i) => (
                <span key={s.key} className={`h-1 flex-1 rounded-full ${i <= idx ? 'bg-coral' : 'bg-white/15'}`} />
              ))}
            </div>

            <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-plum to-ink ring-1 ring-white/10" aria-live="polite">
              <AnimatePresence mode="wait" initial={false} custom={dir}>
                <motion.div
                  key={slides[idx]?.key}
                  custom={dir}
                  initial={{ opacity: 0, x: dir * 36 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: dir * -36 }}
                  transition={{ duration: 0.2 }}
                  drag="x"
                  dragDirectionLock
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.25}
                  onDragEnd={(_, info) => {
                    if (info.offset.x < -50) go(idx + 1);
                    else if (info.offset.x > 50) go(idx - 1);
                  }}
                  className="flex min-h-[22rem] flex-col items-center justify-center px-6 py-8 text-center"
                >
                  {slides[idx]?.node}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => go(idx - 1)}
                disabled={idx === 0}
                aria-label="Предыдущая карточка"
                className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-lilac transition active:scale-90 disabled:opacity-30"
              >
                <ChevronLeft size={20} />
              </button>
              <span className="text-xs text-lilac/70">
                {idx + 1} из {slides.length}
              </span>
              <button
                type="button"
                onClick={() => go(idx + 1)}
                disabled={idx >= slides.length - 1}
                aria-label="Следующая карточка"
                className="grid h-11 w-11 place-items-center rounded-full bg-coral text-ink transition active:scale-90 disabled:opacity-30"
              >
                <ChevronRight size={20} />
              </button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

/* ───────── баннер на главной (1–7 числа) ───────── */

export function RecapBanner({ onOpen }: { onOpen: (month: [number, number]) => void }) {
  const [info, setInfo] = useState<{ y: number; m: number; key: string; label: string } | null>(null);

  useEffect(() => {
    const now = new Date();
    if (now.getDate() > 7) return;
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const key = `us_recap_seen_${d.getFullYear()}-${d.getMonth()}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}
    setInfo({ y: d.getFullYear(), m: d.getMonth(), key, label: monthName(d.getFullYear(), d.getMonth()) });
  }, []);

  if (!info) return null;
  const hide = () => {
    try {
      localStorage.setItem(info.key, '1');
    } catch {}
    setInfo(null);
  };
  return (
    <section aria-label="Итоги месяца" className="mb-3 flex items-center gap-3 rounded-[1.75rem] bg-gradient-to-r from-plum/90 to-coral/20 p-3 pl-4 ring-1 ring-white/10">
      <CalendarHeart size={22} className="shrink-0 text-coral" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-lilac">
        Итоги месяца готовы: <b>{info.label}</b>
      </p>
      <button
        type="button"
        onClick={() => {
          onOpen([info.y, info.m]);
          hide();
        }}
        className="min-h-10 shrink-0 rounded-full bg-coral px-4 text-sm font-semibold text-ink transition active:scale-95"
      >
        Смотреть
      </button>
      <button type="button" onClick={hide} aria-label="Скрыть" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lilac/60 hover:text-lilac">
        <X size={16} />
      </button>
    </section>
  );
}
