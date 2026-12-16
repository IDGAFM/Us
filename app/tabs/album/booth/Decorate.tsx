import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, ChevronUp, Copy, Download, ImagePlus, Loader2, Trash2, Type, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadBitmap, preloadStickers, useStickerImgs } from './assets';
import { renderBlob } from './draw';
import { StripCanvas } from './StripCanvas';
import { StripMetaEditor, type BoothTrack } from './StripMetaEditor';
import { plural } from '../../../shared/ui';
import { EMOJIS, STICKER_PACK, THEMES, clamp, layoutOf, stickerUrl, uid, type Sticker, type Strip, type ThemeId } from './types';
import { notifyError } from '../../../components/Feedback';

export interface Editable {
  style: ThemeId;
  title: string;
  sub: string;
  song: string;
  stickers: Sticker[];
}

interface Props {
  sb: SupabaseClient;
  strip: Strip;
  cfg?: Record<string, string>;
  tracks?: BoothTrack[];
  /** Дата «Мы вместе с» (cfg.since) — для стикера «N дней вместе». */
  since?: string;
  onSave: (v: Editable) => Promise<void>;
  onAlbum: (file: File) => void;
  onDelete: () => void;
  onClose: () => void;
}

const PREVIEW_COUNT = 12;
const chip = 'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm ring-1 ring-white/15 active:scale-95 disabled:opacity-35';
const field = 'w-full rounded-xl bg-black/30 px-3 py-2 text-base text-lilac outline-none ring-1 ring-white/15 focus:ring-gold/60';
const panel = 'grid gap-2 rounded-2xl bg-plum/70 p-3 ring-1 ring-white/10';

export function Decorate({ sb, strip, cfg, tracks, since, onSave, onAlbum, onDelete, onClose }: Props) {
  const [loc, setLoc] = useState<Editable>({
    style: strip.style,
    title: strip.title,
    sub: strip.sub,
    song: strip.song,
    stickers: strip.stickers,
  });
  const [sel, setSel] = useState<string | null>(null);
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState('');
  const [stickersOpen, setStickersOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const stickerPanelRef = useRef<HTMLDivElement>(null);
  const locRef = useRef(loc);
  locRef.current = loc;
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  const flush = () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    void saveRef.current(locRef.current);
  };
  const mutate = (fn: (v: Editable) => Editable) => {
    setLoc(fn);
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };
  useEffect(
    () => () => flush(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const imgs = useStickerImgs(loc.stickers);

  const sinceMs = since ? new Date(since).getTime() : NaN;
  const days = Number.isNaN(sinceMs) ? null : Math.max(0, Math.floor((new Date(strip.at).getTime() - sinceMs) / 86400000));
  const stripDate = new Date(strip.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

  const picked = loc.stickers.find((s) => s.id === sel) || null;
  const patchSticker = (id: string, p: Partial<Sticker>) =>
    mutate((v) => ({ ...v, stickers: v.stickers.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
  const add = (src: string, s: number) => {
    const st: Sticker = { id: uid(), src, x: 0.5, y: 0.3 + Math.random() * 0.4, s, r: 0 };
    mutate((v) => ({ ...v, stickers: [...v.stickers, st] }));
    setSel(st.id);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const del = (id: string) => {
    mutate((v) => ({ ...v, stickers: v.stickers.filter((s) => s.id !== id) }));
    setSel((cur) => (cur === id ? null : cur));
  };
  const clearStickers = () => {
    mutate((v) => ({ ...v, stickers: [] }));
    setSel(null);
  };
  const dup = (st: Sticker) => {
    const copy: Sticker = { ...st, id: uid(), x: clamp(st.x + 0.06, 0, 1), y: clamp(st.y + 0.04, 0, 1) };
    mutate((v) => ({ ...v, stickers: [...v.stickers, copy] }));
    setSel(copy.id);
  };
  const toFront = (id: string) =>
    mutate((v) => {
      const st = v.stickers.find((s) => s.id === id);
      return st ? { ...v, stickers: [...v.stickers.filter((s) => s.id !== id), st] } : v;
    });

  const toggleStickers = () => {
    const next = !stickersOpen;
    setStickersOpen(next);
    if (!next) {
      stickerPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const data = { id: strip.id, at: strip.at, mode: strip.mode, cols: strip.cols, left: strip.left, right: strip.right, ...loc };
  const visibleStickers = stickersOpen ? STICKER_PACK : STICKER_PACK.slice(0, PREVIEW_COUNT);

  const render = async (type: 'image/png' | 'image/jpeg') => {
    await preloadStickers(locRef.current.stickers);
    // дожидаемся всех кадров, иначе в файл могли попасть пустые клетки
    const load = (paths: string[]) => Promise.all(paths.map((p) => loadBitmap(sb, p)));
    const [left, right] = await Promise.all([load(strip.left), load(strip.right)]);
    if ([...left, ...right].some((b) => !b)) throw new Error('photos not loaded');
    return renderBlob({ id: strip.id, at: strip.at, mode: strip.mode, cols: strip.cols, left: strip.left, ...locRef.current }, { left, right, imgs }, type, 0.92, 2);
  };

  const saveToGallery = async () => {
    setBusy('Готовлю картинку…');
    try {
      const blob = await render('image/png');
      const file = new File([blob], `photobooth-${Date.now()}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      let shared = false;
      if (nav.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          shared = true;
        } catch (e) {
          // AbortError — сами закрыли шторку; иначе шторка не открылась, тогда скачиваем
          shared = (e as Error).name === 'AbortError';
        }
      }
      if (!shared) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } catch {
      notifyError('Не получилось сохранить картинку');
    }
    setBusy('');
  };

  const toAlbum = async () => {
    setBusy('Отправляю в альбом…');
    try {
      const blob = await render('image/jpeg');
      onAlbum(new File([blob], `photobooth-${Date.now()}.jpg`, { type: 'image/jpeg' }));
    } catch {
      notifyError('Не получилось отправить в альбом');
    }
    setBusy('');
  };

  const close = () => {
    flush();
    onClose();
  };

  return (
    <div
      ref={scrollRef}
      className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-[#120c1f] text-lilac"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 10px)', paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between bg-[#120c1f]/90 px-4 py-2 backdrop-blur">
        <p className="font-hand text-2xl">Оформление ленты</p>
        <button onClick={close} className="flex items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-sm font-semibold text-ink active:scale-95">
          <Check size={16} />Готово
        </button>
      </div>

      <div className="mx-auto grid max-w-3xl gap-5 px-4 pt-2 md:grid-cols-[minmax(0,380px)_1fr]">
        <StripCanvas
          sb={sb}
          data={data}
          interactive
          selected={sel}
          onSelect={setSel}
          onChange={patchSticker}
          onDelete={del}
          scale={1.5}
          className="mx-auto w-full max-w-[380px]"
        />

        <div className="grid content-start gap-3 text-sm">
          <div className={panel}>
            <span className="text-xs text-lilac/70">Стиль ленты</span>
            <div className="flex flex-wrap gap-1.5">
              {THEMES.map((t) => (
                <button key={t.id} onClick={() => mutate((v) => ({ ...v, style: t.id }))} className={`${chip} ${loc.style === t.id ? 'bg-gold text-ink font-semibold' : ''}`}>
                  <span>{t.badge}</span>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className={panel}>
            <span className="text-xs text-lilac/70">Надписи, песня и города</span>
            <StripMetaEditor
              sb={sb}
              cfg={cfg}
              tracks={tracks}
              shotsLabel={layoutOf(strip.mode, strip.cols, strip.left.length).sub}
              title={loc.title}
              sub={loc.sub}
              song={loc.song}
              onChange={(patch) => mutate((v) => ({ ...v, ...patch }))}
            />
          </div>

          <div ref={stickerPanelRef} className={panel}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-lilac/70">Стикеры — нажми, чтобы добавить</span>
              {STICKER_PACK.length > PREVIEW_COUNT && (
                <button
                  type="button"
                  onClick={toggleStickers}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs text-gold active:scale-95"
                >
                  {stickersOpen ? (
                    <>
                      <ChevronUp size={13} />Свернуть
                    </>
                  ) : (
                    <>
                      <ChevronDown size={13} />Развернуть ({STICKER_PACK.length})
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-4">
              {visibleStickers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => add('img:' + s.id, 0.38)}
                  title={s.label}
                  className="grid aspect-square place-items-center rounded-xl bg-black/25 p-1.5 ring-1 ring-white/10 active:scale-95"
                >
                  <img
                    src={stickerUrl(s.id)}
                    alt={s.label}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                    draggable={false}
                  />
                </button>
              ))}
            </div>

            {stickersOpen && STICKER_PACK.length > PREVIEW_COUNT && (
              <button
                type="button"
                onClick={toggleStickers}
                className="flex items-center justify-center gap-1 rounded-xl bg-white/5 py-1.5 text-xs text-lilac/70 hover:text-lilac active:scale-95"
              >
                <ChevronUp size={14} />Свернуть стикеры
              </button>
            )}

            <div className="flex flex-wrap gap-1.5">
              {EMOJIS.map((e) => (
                <button key={e} onClick={() => add('emo:' + e, 0.14)} className="grid h-10 w-10 place-items-center rounded-full bg-black/25 text-xl ring-1 ring-white/10 active:scale-95">
                  {e}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input className={field} value={txt} maxLength={20} placeholder="Своя надпись" onChange={(e) => setTxt(e.target.value)} />
              <button
                disabled={!txt.trim()}
                onClick={() => {
                  add('txt:' + txt.trim(), 0.5);
                  setTxt('');
                }}
                className={chip + ' shrink-0'}
              >
                <Type size={15} />Добавить
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                disabled={days === null}
                onClick={() => days !== null && add('txt:' + `${days} ${plural(days, ['день', 'дня', 'дней'])} вместе`, 0.3)}
                className={chip}
                title={days === null ? 'Задай дату «Мы вместе с» на главной' : undefined}
              >
                💞 {days === null ? 'дни вместе' : `${days} ${plural(days, ['день', 'дня', 'дней'])} вместе`}
              </button>
              <button onClick={() => add('txt:' + stripDate, 0.26)} className={chip}>🗓 Дата ленты</button>
            </div>

            {loc.stickers.length > 0 && (
              <div className="mt-1 grid gap-1.5 border-t border-white/10 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-lilac/70">На ленте ({loc.stickers.length})</span>
                  <button type="button" onClick={clearStickers} className="text-xs text-coral hover:underline">
                    Очистить все
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {loc.stickers.map((st) => {
                    const isSel = sel === st.id;
                    const label = st.src.startsWith('img:')
                      ? STICKER_PACK.find((p) => p.id === st.src.slice(4))?.label || 'Стикер'
                      : st.src.slice(4);
                    return (
                      <div
                        key={st.id}
                        className={`flex items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1.5 text-xs ring-1 transition ${
                          isSel ? 'bg-coral/25 text-lilac ring-coral' : 'bg-black/30 text-lilac/80 ring-white/15'
                        }`}
                      >
                        <button type="button" onClick={() => setSel(st.id)} className="flex items-center gap-1.5">
                          {st.src.startsWith('img:') && (
                            <img src={stickerUrl(st.src.slice(4))} alt="" className="h-4 w-4 object-contain" />
                          )}
                          <span className="max-w-[110px] truncate">{label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => del(st.id)}
                          aria-label="Удалить стикер"
                          className="grid h-5 w-5 place-items-center rounded-full bg-white/10 text-coral hover:bg-coral hover:text-ink"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className={panel}>
            {!picked ? (
              <p className="text-center text-xs text-lilac/60">Коснись стикера на ленте: тащи пальцем, двумя пальцами — размер и поворот, или нажми × чтобы удалить.</p>
            ) : (
              <>
                <label className="grid gap-1 text-xs text-lilac/70">
                  Размер
                  <input type="range" min={0.04} max={1.2} step={0.01} value={picked.s} onChange={(e) => patchSticker(picked.id, { s: +e.target.value })} className="w-full accent-[#FF7A93]" />
                </label>
                <label className="grid gap-1 text-xs text-lilac/70">
                  Поворот
                  <input type="range" min={-180} max={180} step={1} value={Math.round(picked.r)} onChange={(e) => patchSticker(picked.id, { r: +e.target.value })} className="w-full accent-[#FFD58A]" />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button className={chip} onClick={() => toFront(picked.id)}><ArrowUp size={14} />Наверх</button>
                  <button className={chip} onClick={() => dup(picked)}><Copy size={14} />Дубль</button>
                  {picked.src.startsWith('img:') && (
                    <button className={chip} onClick={() => patchSticker(picked.id, { flip: !picked.flip })}>⇋ Зеркало</button>
                  )}
                  <button className={chip + ' ml-auto bg-coral/20 text-coral ring-coral/40'} onClick={() => del(picked.id)}>
                    <Trash2 size={14} />Удалить стикер
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button className={chip + ' bg-coral text-ink font-semibold'} disabled={!!busy} onClick={saveToGallery}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}Сохранить
            </button>
            <button className={chip} disabled={!!busy} onClick={toAlbum}><ImagePlus size={15} />В общий альбом</button>
            <button className={chip + ' ml-auto text-coral'} disabled={!!busy} onClick={onDelete}><Trash2 size={15} />Удалить ленту</button>
          </div>
          {busy && <p className="text-center text-xs text-lilac/60">{busy}</p>}
        </div>
      </div>
    </div>
  );
}