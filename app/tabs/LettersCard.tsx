'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ImagePlus, Loader2, Music2, Pause, Play, Send, Trash2, X } from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { removeMedia, resolveUrls, signUrl, uploadMedia } from '../../lib/mediaStorage';
import media from '../../lib/surpriseMedia.json';
import type { FxKind } from '../../lib/surprise';
import type { Player } from '../extras';
import { FxLayer } from '../fx';
import { Portal, useScrollLock } from '../Portal';
import { roomSocket } from '../shared/hooks';
import { card } from '../shared/ui';
import { urlCache } from '../shared/utils';
import { useAlbumPhotos } from '../surprise/usePhotos';
import { STICKER_PACK, stickerUrl, uid } from './album/booth/types';
import { askConfirm } from '../components/Feedback';

/* Письма лежат в таблице settings: key = "letter:<id>", value = JSON (см. Letter).
   photos — пути фото ИЗ АЛЬБОМА (сами фото не копируются и не удаляются вместе с письмом),
   song   — id трека из плейлиста приложения,
   img    — стикер "img:<id>", мем "meme:<файл>" или своя сжатая картинка "b2:...". */

export type LetterTheme = 'rose' | 'night' | 'cream' | 'mint' | 'gold';

export interface Letter {
  id: string;
  by: string;
  title: string;
  body: string;
  img?: string;
  photos?: string[];
  song?: string;
  theme?: LetterTheme;
  seal?: string;
  at: string;
  openedAt?: string;
}

interface LTheme {
  label: string;
  paper: string;
  ink: string;
  accent: string;
  env: string;
  fx: FxKind;
}

const LTHEMES: Record<LetterTheme, LTheme> = {
  rose: { label: 'Роза', paper: '#fff1f3', ink: '#5c2038', accent: '#e0577e', env: '#e0577e', fx: 'rain' },
  night: { label: 'Ночь', paper: '#1f1b3d', ink: '#efe9ff', accent: '#b8a4ff', env: '#3b2f80', fx: 'stars' },
  cream: { label: 'Крафт', paper: '#fff6ef', ink: '#4a2a3a', accent: '#d9486f', env: '#c9a27a', fx: 'confetti' },
  mint: { label: 'Мята', paper: '#eefaf5', ink: '#1f4a40', accent: '#2fa98c', env: '#58c4a7', fx: 'confetti' },
  gold: { label: 'Золото', paper: '#fff8e1', ink: '#4d3512', accent: '#c88a1c', env: '#d9a63b', fx: 'fireworks' },
};
const SEALS = ['💗', '🌹', '⭐', '🦋', '🌙', '🍓', '🧸', '✨'];

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const MEMES = (media as { file: string; label?: string }[]).filter((m) => m && typeof m.file === 'string');

function parseLetters(cfg: Record<string, string>): Letter[] {
  const out: Letter[] = [];
  for (const [k, v] of Object.entries(cfg)) {
    if (!k.startsWith('letter:')) continue;
    try {
      const o = JSON.parse(v);
      if (!o || typeof o.id !== 'string' || typeof o.by !== 'string') continue;
      out.push({
        id: o.id,
        by: o.by,
        title: String(o.title ?? ''),
        body: String(o.body ?? ''),
        img: typeof o.img === 'string' && o.img ? o.img : undefined,
        photos: Array.isArray(o.photos) ? o.photos.filter((p: unknown) => typeof p === 'string').slice(0, 4) : undefined,
        song: typeof o.song === 'string' && o.song ? o.song : undefined,
        theme: o.theme in LTHEMES ? o.theme : undefined,
        seal: typeof o.seal === 'string' && o.seal ? o.seal : undefined,
        at: String(o.at || new Date().toISOString()),
        openedAt: typeof o.openedAt === 'string' ? o.openedAt : undefined,
      });
    } catch {
      /* битая запись — пропускаем */
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** Ссылка на картинку: стикер, мем, фото из альбома или своя (B2/Supabase). retry() подписывает заново, если ссылка протухла. */
function useMediaUrl(src?: string): { url: string | null; retry: () => void } {
  const [url, setUrl] = useState<string | null>(null);
  const tried = useRef(false);
  useEffect(() => {
    tried.current = false;
    if (!src) return setUrl(null);
    if (/^(blob:|data:|https?:)/i.test(src)) return setUrl(src);
    if (src.startsWith('img:')) return setUrl(stickerUrl(src.slice(4)));
    if (src.startsWith('meme:')) return setUrl(`${BASE}/surprise/${src.slice(5)}`);
    const hit = urlCache.get(src);
    if (hit) return setUrl(hit);
    let dead = false;
    resolveUrls([src])
      .then(() => {
        if (!dead) setUrl(urlCache.get(src) ?? null);
      })
      .catch(() => {
        if (!dead) setUrl(null);
      });
    return () => {
      dead = true;
    };
  }, [src]);
  const retry = () => {
    if (!src || tried.current || src.startsWith('img:') || src.startsWith('meme:')) return;
    tried.current = true;
    signUrl(src)
      .then((u) => setUrl(u ?? null))
      .catch(() => {});
  };
  return { url, retry };
}

function Pic({ src, className, alt = '' }: { src?: string; className?: string; alt?: string }) {
  const { url, retry } = useMediaUrl(src);
  if (!url) return <div className={className + ' animate-pulse bg-black/10'} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} draggable={false} onError={retry} />;
}

/** Своя картинка: ≤1280px, webp/jpeg ~100–200 КБ, чтобы хранилище не раздувалось. */
async function compressImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(bmp.width * k));
  cv.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = cv.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  const toBlob = (type: string, q: number) => new Promise<Blob | null>((res) => cv.toBlob(res, type, q));
  let b = await toBlob('image/webp', 0.8);
  if (!b || b.type !== 'image/webp') b = await toBlob('image/jpeg', 0.82); // старый Safari не умеет webp
  if (!b) throw new Error('toBlob');
  return b;
}

const dateStr = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });

/* ═════════════════════ карточка на главной ═════════════════════ */

interface Props {
  me: string;
  cfg: Record<string, string>;
  reload: () => Promise<unknown>;
  pl: Player;
}

export function LettersCard({ me, cfg, reload, pl }: Props) {
  const letters = useMemo(() => parseLetters(cfg), [cfg]);
  const unread = letters.filter((l) => l.by !== me && !l.openedAt);
  const [all, setAll] = useState(false);
  const [compose, setCompose] = useState<{ title: string } | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const view = viewId ? letters.find((l) => l.id === viewId) : undefined;
  const shown = all ? letters : letters.slice(0, 4);

  const say = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(''), 2600);
  };

  const markOpened = async (l: Letter) => {
    if (l.by === me || l.openedAt) return;
    const key = 'letter:' + l.id;
    const { data } = await sb.from('settings').select('value').eq('key', key).maybeSingle();
    if (!data?.value) return;
    try {
      const cur = JSON.parse(data.value as string) as Letter;
      if (cur.openedAt) return;
      const { error } = await sb.from('settings').upsert({ key, value: JSON.stringify({ ...cur, openedAt: new Date().toISOString() }) });
      if (error) return;
      await reload();
      roomSocket.broadcastSync('settings');
      notifyPartner(me, `💌 <b>Письмо прочитали:</b> «${esc(l.title || 'без названия')}»`);
    } catch {
      /* ignore */
    }
  };

  const remove = async (l: Letter) => {
    if (!(await askConfirm({ title: 'Удалить письмо?', text: 'Это нельзя отменить.', ok: 'Удалить', danger: true }))) return;
    // удаляем только свою загруженную картинку; фото из альбома не трогаем
    if (l.img && l.img.startsWith('b2:letters/')) await removeMedia([l.img]);
    await sb.from('settings').delete().eq('key', 'letter:' + l.id);
    setViewId(null);
    await reload();
    roomSocket.broadcastSync('settings');
  };

  return (
    <section className={card + ' grid gap-3'}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-hand text-3xl text-coral">
          💌 Письма
          {unread.length > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-coral px-1.5 font-sans text-xs font-bold text-ink">{unread.length}</span>}
        </p>
        <button onClick={() => setCompose({ title: '' })} className="flex items-center gap-1.5 rounded-full bg-coral px-4 py-2 text-sm font-semibold text-ink active:scale-95">
          <Send size={14} />Написать
        </button>
      </div>

      {letters.length === 0 ? (
        <p className="py-3 text-center text-xs text-lilac/55">Пока писем нет. Напиши красивое: текст, фото из альбома и песня на твой выбор.</p>
      ) : (
        <div className="grid gap-2">
          {shown.map((l) => {
            const mine = l.by === me;
            const isNew = !mine && !l.openedAt;
            const extras = [l.photos?.length ? `📷${l.photos.length}` : '', l.song ? '🎵' : '', l.img ? '🖼' : ''].filter(Boolean).join(' ');
            return (
              <button
                key={l.id}
                onClick={() => setViewId(l.id)}
                className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ring-1 transition active:scale-[0.99] ${isNew ? 'bg-plum ring-coral/60' : 'bg-ink/50 ring-white/10'}`}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: LTHEMES[l.theme || 'rose'].env }}>
                  {isNew ? '💌' : l.seal || '💗'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${isNew ? 'font-bold text-lilac' : 'text-lilac/85'}`}>{l.title || 'Без названия'}</span>
                  <span className="block truncate text-xs text-lilac/60">
                    {mine ? (l.openedAt ? 'ты написал(а) · прочитано ✓' : 'ты написал(а) · ещё не открыто') : isNew ? 'новое письмо' : 'от второй половинки'} · {dateStr(l.at)}
                    {extras && ` · ${extras}`}
                  </span>
                </span>
                {isNew && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-coral" />}
              </button>
            );
          })}
          {letters.length > 4 && (
            <button onClick={() => setAll((v) => !v)} className="text-center text-xs text-lilac/55 underline-offset-2 hover:underline">
              {all ? 'Свернуть' : `Показать все (${letters.length})`}
            </button>
          )}
        </div>
      )}

      {/* модалки уезжают в <body>, иначе backdrop-blur карточки обрезает fixed-окна */}
      <Portal>
        <AnimatePresence>
          {compose && <Compose key="compose" me={me} pl={pl} initialTitle={compose.title} reload={reload} onClose={() => setCompose(null)} onSent={() => say('Письмо отправлено, партнёру пришло уведомление 💌')} />}
        </AnimatePresence>
        <AnimatePresence>
          {view && (
            <Reader
              key={view.id}
              letter={view}
              mine={view.by === me}
              pl={pl}
              onOpen={() => void markOpened(view)}
              onClose={() => setViewId(null)}
              onDelete={() => void remove(view)}
              onReply={() => {
                const t = view.title.startsWith('Re: ') ? view.title : `Re: ${view.title || 'письмо'}`;
                setViewId(null);
                setCompose({ title: t.slice(0, 40) });
              }}
            />
          )}
        </AnimatePresence>
        {toast && (
          <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[120] grid place-items-center">
            <span className="rounded-full bg-black/80 px-4 py-2 text-sm text-lilac">{toast}</span>
          </div>
        )}
      </Portal>
    </section>
  );
}

/* ═════════════════════ чтение ═════════════════════ */

function Typewriter({ text, color }: { text: string; color: string }) {
  const rm = useReducedMotion();
  const [n, setN] = useState(rm ? text.length : 0);
  useEffect(() => {
    if (n >= text.length) return;
    const step = Math.max(1, Math.ceil(text.length / 700));
    const t = setTimeout(() => setN((v) => Math.min(text.length, v + step)), 26);
    return () => clearTimeout(t);
  }, [n, text]);
  return (
    <p onClick={() => setN(text.length)} className="whitespace-pre-wrap text-[17px] leading-relaxed" style={{ color }}>
      {text.slice(0, n)}
      {n < text.length && <span className="ml-0.5 inline-block h-4 w-[2px] animate-pulse align-middle" style={{ background: color }} />}
    </p>
  );
}

function SongChip({ pl, trackId, theme }: { pl: Player; trackId: string; theme: LTheme }) {
  const track = pl.tracks.find((t) => t.id === trackId);
  if (!track) return null;
  const current = pl.track?.id === trackId;
  const playing = current && pl.playing;
  return (
    <button aria-label={playing ? 'Пауза' : 'Слушать'}
      onClick={() => (current ? pl.toggle() : pl.playById(trackId))}
      className="flex items-center gap-2 rounded-full px-3.5 py-2 text-left text-sm font-semibold active:scale-95"
      style={{ background: theme.accent, color: '#fff' }}
    >
      {playing ? <Pause size={15} className="fill-white" /> : <Play size={15} className="fill-white" />}
      <span className="min-w-0 truncate">{track.title}</span>
      <Music2 size={14} className="shrink-0 opacity-80" />
    </button>
  );
}

function Reader({ letter, mine, pl, preview, onOpen, onClose, onDelete, onReply }: { letter: Letter; mine: boolean; pl: Player; preview?: boolean; onOpen?: () => void; onClose: () => void; onDelete?: () => void; onReply?: () => void }) {
  const th = LTHEMES[letter.theme || 'rose'];
  const alreadyRead = !preview && (mine || !!letter.openedAt);
  const [stage, setStage] = useState<'sealed' | 'opening' | 'paper'>(alreadyRead ? 'paper' : 'sealed');
  const [fx, setFx] = useState<number | null>(null);
  const done = useRef(false);
  useScrollLock(true);

  const open = () => {
    if (stage !== 'sealed') return;
    setStage('opening');
    setFx(Date.now());
    try {
      navigator.vibrate?.([20, 30, 40]);
    } catch {}
    // музыка стартует прямо в тапе (иначе iOS не даст)
    if (letter.song && !preview && pl.track?.id !== letter.song) pl.playById(letter.song);
    setTimeout(() => setStage('paper'), 900);
    if (!done.current) {
      done.current = true;
      onOpen?.();
    }
  };
  useEffect(() => {
    if (alreadyRead && !done.current) done.current = true;
  }, [alreadyRead]);

  const photos = letter.photos || [];
  return (
    <motion.div className="fixed inset-0 z-[110] flex items-center justify-center overflow-hidden bg-black/80 p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <button onClick={onClose} aria-label="Закрыть" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/25">
        <X size={18} />
      </button>

      {stage !== 'paper' ? (
        <motion.div onClick={(e) => { e.stopPropagation(); open(); }} className="grid cursor-pointer justify-items-center gap-4 text-center" animate={stage === 'sealed' ? { y: [0, -8, 0] } : { scale: 1.05 }} transition={stage === 'sealed' ? { repeat: Infinity, duration: 2 } : { duration: 0.4 }}>
          <div className="relative" style={{ width: 260, height: 180, perspective: 800 }}>
            <div className="absolute inset-0 rounded-xl" style={{ background: th.env, filter: 'brightness(.8)', boxShadow: '0 20px 50px rgba(0,0,0,.5)' }} />
            <motion.div className="absolute inset-x-4 top-3 h-40 rounded-lg" style={{ background: th.paper }} animate={{ y: stage === 'opening' ? -60 : 0 }} transition={{ delay: 0.3, duration: 0.5 }} />
            <div className="absolute inset-0 rounded-xl" style={{ background: th.env, clipPath: 'polygon(0 0, 50% 54%, 100% 0, 100% 100%, 0 100%)' }} />
            <motion.div
              className="absolute left-0 top-0 w-full"
              style={{ height: 100, transformOrigin: 'top', background: th.env, filter: 'brightness(.9)', clipPath: 'polygon(0 0, 100% 0, 50% 100%)', zIndex: stage === 'opening' ? 0 : 3 }}
              animate={{ rotateX: stage === 'opening' ? 180 : 0 }}
              transition={{ duration: 0.6 }}
            />
            <motion.div className="absolute left-1/2 top-[40%] z-[4] grid h-12 w-12 -translate-x-1/2 place-items-center rounded-full text-2xl shadow-lg" style={{ background: th.accent }} animate={{ opacity: stage === 'opening' ? 0 : 1, scale: stage === 'opening' ? 1.6 : 1 }}>
              {letter.seal || '💗'}
            </motion.div>
          </div>
          <p className="font-hand text-3xl text-white">{letter.title || 'Тебе письмо'}</p>
          {stage === 'sealed' && <span className="rounded-full px-6 py-3 font-semibold text-white" style={{ background: th.accent }}>Открыть</span>}
        </motion.div>
      ) : (
        <motion.div
          onClick={(e) => e.stopPropagation()}
          className="relative grid max-h-[90dvh] w-full max-w-md gap-4 overflow-y-auto rounded-[2rem] p-6 shadow-2xl"
          style={{ background: th.paper, color: th.ink }}
          initial={{ y: 60, rotate: -2, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', damping: 20, stiffness: 170 }}
        >
          {letter.title && (
            <h2 className="text-center font-hand text-4xl leading-tight" style={{ color: th.accent }}>
              {letter.title}
            </h2>
          )}

          {photos.length > 0 && (
            <div className="-mx-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-2 py-2">
              {photos.map((p, i) => (
                <figure key={p} className="w-44 shrink-0 snap-center rounded-md bg-white p-2 pb-6 shadow-lg" style={{ transform: `rotate(${i % 2 ? 2.5 : -2.5}deg)` }}>
                  <Pic src={p} className="aspect-square w-full rounded-[3px] object-cover" />
                </figure>
              ))}
            </div>
          )}
          {letter.img && <Pic src={letter.img} className="mx-auto max-h-64 w-auto max-w-full rounded-2xl object-contain" />}

          {letter.body && <Typewriter text={letter.body} color={th.ink} />}
          {letter.song && <SongChip pl={pl} trackId={letter.song} theme={th} />}
          <p className="text-right font-hand text-xl" style={{ color: th.accent }}>
            {dateStr(letter.at)} ♥
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={onClose} className="rounded-full px-5 py-2.5 text-sm font-semibold text-white active:scale-95" style={{ background: th.accent }}>
              Закрыть
            </button>
            {!mine && onReply && (
              <button onClick={onReply} className="rounded-full px-5 py-2.5 text-sm font-semibold active:scale-95" style={{ color: th.accent, boxShadow: `inset 0 0 0 1.5px ${th.accent}` }}>
                Ответить
              </button>
            )}
            {mine && onDelete && !preview && (
              <button onClick={onDelete} className="ml-auto flex items-center gap-1 text-xs opacity-70">
                <Trash2 size={13} />Удалить
              </button>
            )}
          </div>
        </motion.div>
      )}
      {fx && <FxLayer key={fx} kind={th.fx} onDone={() => setFx(null)} />}
    </motion.div>
  );
}

/* ═════════════════════ выбор фото из альбома ═════════════════════ */

function PhotoPicker({ selected, onChange, onClose }: { selected: string[]; onChange: (v: string[]) => void; onClose: () => void }) {
  const { photos, loading } = useAlbumPhotos(true);
  const [sel, setSel] = useState<string[]>(selected);
  const toggle = (path: string) => setSel((s) => (s.includes(path) ? s.filter((x) => x !== path) : s.length >= 4 ? s : [...s, path]));
  return (
    <motion.div className="fixed inset-0 z-[130] flex items-end justify-center overflow-hidden bg-black/70 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[2rem] bg-[#1d1330] text-lilac ring-1 ring-white/15 sm:rounded-[2rem]"
        initial={{ y: 60 }}
        animate={{ y: 0 }}
        exit={{ y: 60 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <p className="font-hand text-2xl text-coral">Фото из альбома</p>
          <span className="text-xs text-lilac/60">{sel.length}/4</span>
        </div>
        <div className="min-h-0 overflow-y-auto px-4 pb-3">
          {loading ? (
            <div className="grid place-items-center py-10">
              <Loader2 className="animate-spin text-lilac/60" />
            </div>
          ) : photos.length === 0 ? (
            <p className="py-8 text-center text-sm text-lilac/55">В альбоме пока нет фото</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {photos.map((p) => {
                const k = sel.indexOf(p.path);
                return (
                  <button aria-label="Выбрать фото" aria-pressed={k >= 0} key={p.id} onClick={() => toggle(p.path)} className={`relative aspect-square overflow-hidden rounded-xl ring-2 ${k >= 0 ? 'ring-gold' : 'ring-transparent'}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
                    {k >= 0 && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-gold text-xs font-bold text-ink">{k + 1}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="flex gap-2 px-4 pt-2" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}>
          <button onClick={onClose} className="rounded-full px-5 py-3 text-sm ring-1 ring-white/20 active:scale-95">
            Отмена
          </button>
          <button
            onClick={() => {
              onChange(sel);
              onClose();
            }}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-coral px-5 py-3 font-semibold text-ink active:scale-95"
          >
            <Check size={16} />Готово
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ═════════════════════ написать ═════════════════════ */

function Compose({ me, pl, initialTitle, reload, onClose, onSent }: { me: string; pl: Player; initialTitle: string; reload: () => Promise<unknown>; onClose: () => void; onSent: () => void }) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState('');
  const [theme, setTheme] = useState<LetterTheme>('rose');
  const [seal, setSeal] = useState('💗');
  const [photos, setPhotos] = useState<string[]>([]);
  const [song, setSong] = useState('');
  const [img, setImg] = useState(''); // img:/meme:
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState('');
  const [showStickers, setShowStickers] = useState(false);
  const [pickPhotos, setPickPhotos] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useScrollLock(true);

  useEffect(
    () => () => {
      if (fileUrl) URL.revokeObjectURL(fileUrl);
    },
    [fileUrl],
  );

  const chooseFile = (f?: File) => {
    if (!f) return;
    setFile(f);
    setImg('');
    setFileUrl(URL.createObjectURL(f));
  };
  const clearImg = () => {
    setImg('');
    setFile(null);
    setFileUrl('');
  };

  const draft = (): Letter => ({
    id: 'preview',
    by: me,
    title: title.trim(),
    body: body.trim(),
    img: img || (fileUrl ? fileUrl : undefined),
    photos: photos.length ? photos : undefined,
    song: song || undefined,
    theme,
    seal,
    at: new Date().toISOString(),
  });

  const send = async () => {
    if (!body.trim() && !title.trim() && !photos.length && !img && !file) return;
    setBusy(true);
    setErr('');
    let uploaded = '';
    try {
      let image = img;
      if (file) {
        const blob = await compressImage(file);
        uploaded = await uploadMedia(`letters/${me}/${uid()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, blob, blob.type);
        image = uploaded;
      }
      const letter: Letter = { id: uid(), by: me, title: title.trim(), body: body.trim(), img: image || undefined, photos: photos.length ? photos : undefined, song: song || undefined, theme, seal, at: new Date().toISOString() };
      const { error } = await sb.from('settings').upsert({ key: 'letter:' + letter.id, value: JSON.stringify(letter) });
      if (error) throw error;
      await reload();
      roomSocket.broadcastSync('settings');
      notifyPartner(me, `💌 <b>Тебе написали письмо:</b> «${esc(letter.title || 'без названия')}». Открой приложение ✨`);
      onSent();
      onClose();
    } catch (e) {
      if (uploaded) await removeMedia([uploaded]);
      setErr('Не отправилось: ' + ((e as { message?: string })?.message || 'проверь интернет и попробуй ещё раз'));
    }
    setBusy(false);
  };

  const th = LTHEMES[theme];
  const field = 'w-full rounded-xl bg-black/30 px-3 py-2 text-base text-lilac outline-none ring-1 ring-white/15 focus:ring-gold/60';
  const pill = 'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm ring-1 ring-white/15 active:scale-95';
  const attached = img || fileUrl;

  return (
    <motion.div className="fixed inset-0 z-[100] flex items-end justify-center overflow-hidden bg-black/70 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !busy && onClose()}>
      <motion.div
        className="flex max-h-[94dvh] w-full max-w-md flex-col rounded-t-[2rem] bg-[#1d1330] text-lilac ring-1 ring-white/15 sm:rounded-[2rem]"
        initial={{ y: 60 }}
        animate={{ y: 0 }}
        exit={{ y: 60 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <p className="font-hand text-3xl text-coral">Новое письмо</p>
          <button disabled={busy} onClick={onClose} aria-label="Закрыть" className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-white/15 active:scale-95">
            <X size={18} />
          </button>
        </div>

        <div className="grid min-h-0 gap-3 overflow-y-auto px-4 pb-3">
          <input className={field} value={title} maxLength={40} placeholder="Заголовок (например «Тебе»)" onChange={(e) => setTitle(e.target.value)} />
          <textarea className={field + ' min-h-[130px] resize-y'} value={body} maxLength={2000} placeholder="Что хочешь сказать…" onChange={(e) => setBody(e.target.value)} />

          <div className="grid gap-1.5">
            <span className="text-xs text-lilac/70">Бумага и печать</span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(LTHEMES) as LetterTheme[]).map((k) => (
                <button key={k} onClick={() => setTheme(k)} className={`${pill} ${theme === k ? 'bg-white/15 ring-gold' : ''}`}>
                  <span className="h-3.5 w-3.5 rounded-full ring-1 ring-white/40" style={{ background: LTHEMES[k].paper }} />
                  {LTHEMES[k].label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SEALS.map((s) => (
                <button key={s} onClick={() => setSeal(s)} className={`grid h-10 w-10 place-items-center rounded-full text-xl ring-1 ${seal === s ? 'ring-2 ring-gold' : 'ring-white/15'}`} style={{ background: seal === s ? th.env : 'rgba(0,0,0,.25)' }}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <span className="text-xs text-lilac/70">Добавить</span>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => setPickPhotos(true)} className={`${pill} ${photos.length ? 'bg-white/15' : ''}`}>
                📷 Фото из альбома{photos.length ? ` (${photos.length})` : ''}
              </button>
              <button onClick={() => setShowStickers((v) => !v)} className={`${pill} ${showStickers ? 'bg-white/15' : ''}`}>
                🧸 Стикер
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }} />
              <button onClick={() => fileRef.current?.click()} className={pill}>
                <ImagePlus size={15} />Своё фото
              </button>
            </div>

            <label className="grid gap-1 text-xs text-lilac/70">
              🎵 Песня к письму (из твоего плейлиста)
              <select value={song} onChange={(e) => setSong(e.target.value)} className={field}>
                <option value="">Без песни</option>
                {pl.tracks
                  .filter((t) => t.kind !== 'external')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </select>
            </label>

            {showStickers && (
              <div className="grid grid-cols-5 gap-2">
                {STICKER_PACK.map((s) => (
                  <button
                    key={s.id}
                    title={s.label}
                    onClick={() => {
                      setImg('img:' + s.id);
                      setFile(null);
                      setFileUrl('');
                    }}
                    className={`grid aspect-square place-items-center rounded-xl p-1 ring-1 ${img === 'img:' + s.id ? 'bg-gold/30 ring-gold' : 'bg-black/25 ring-white/10'}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={stickerUrl(s.id)} alt={s.label} className="max-h-full max-w-full object-contain" draggable={false} />
                  </button>
                ))}
                {MEMES.map((m) => (
                  <button
                    key={m.file}
                    title={m.label || m.file}
                    onClick={() => {
                      setImg('meme:' + m.file);
                      setFile(null);
                      setFileUrl('');
                    }}
                    className={`grid aspect-square place-items-center rounded-xl p-1 ring-1 ${img === 'meme:' + m.file ? 'bg-gold/30 ring-gold' : 'bg-black/25 ring-white/10'}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`${BASE}/surprise/${m.file}`} alt={m.label || ''} className="max-h-full max-w-full object-contain" draggable={false} />
                  </button>
                ))}
              </div>
            )}

            {(photos.length > 0 || attached) && (
              <div className="flex flex-wrap gap-2">
                {photos.map((p) => (
                  <div key={p} className="relative h-16 w-16 overflow-hidden rounded-xl ring-1 ring-white/15">
                    <Pic src={p} className="h-full w-full object-cover" />
                    <button onClick={() => setPhotos((s) => s.filter((x) => x !== p))} aria-label="Убрать" className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white">
                      <X size={11} />
                    </button>
                  </div>
                ))}
                {attached && (
                  <div className="relative h-16 w-16 overflow-hidden rounded-xl bg-black/25 ring-1 ring-white/15">
                    {fileUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={fileUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Pic src={img} className="h-full w-full object-contain p-1" />
                    )}
                    <button onClick={clearImg} aria-label="Убрать" className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white">
                      <X size={11} />
                    </button>
                  </div>
                )}
              </div>
            )}
            {file && <p className="text-xs text-lilac/60">Своё фото сожмётся до ~150 КБ перед отправкой.</p>}
          </div>

          {err && <p className="text-xs text-coral">{err}</p>}
        </div>

        <div className="flex gap-2 border-t border-white/10 px-4 pt-3" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}>
          <button disabled={busy} onClick={() => setPreviewing(true)} className="rounded-full px-5 py-3 text-sm ring-1 ring-white/20 active:scale-95 disabled:opacity-40">
            👁 Как будет
          </button>
          <button
            disabled={busy || (!body.trim() && !title.trim() && !photos.length && !attached)}
            onClick={() => void send()}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-coral px-5 py-3 font-semibold text-ink active:scale-95 disabled:opacity-40"
          >
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}Отправить
          </button>
        </div>
      </motion.div>

      {/* вложенные окна не должны закрывать само письмо кликом */}
      <div onClick={(e) => e.stopPropagation()}>
        <AnimatePresence>{pickPhotos && <PhotoPicker key="pp" selected={photos} onChange={setPhotos} onClose={() => setPickPhotos(false)} />}</AnimatePresence>
        <AnimatePresence>{previewing && <Reader key="rv" letter={draft()} mine pl={pl} preview onClose={() => setPreviewing(false)} />}</AnimatePresence>
      </div>
    </motion.div>
  );
}
