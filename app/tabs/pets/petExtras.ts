import { useEffect, useMemo, useState } from 'react';
import { sb } from '../../../lib/supabase';
import { fetchWeather, homeCities, loadBitmap, parseStrips, SHOTS, signUrl, STICKER_PACK, stickerUrl } from './bridge';
import { WALK_BY, type Tod } from './places';
import { type AccessoryId, type CoatId, type OutfitId, type Species, type WalkId } from './types';

/* ───────────── общие хелперы хранения (таблица settings) ───────────── */
const EXTRA_KEYS = ['fridge_notes', 'pet_cards', 'doodle_shared', 'doodle_card'];

function parseList<T>(raw: string | undefined, ok: (o: unknown) => o is T): T[] {
  if (!raw) return [];
  try {
    const a = JSON.parse(raw);
    return Array.isArray(a) ? a.filter(ok) : [];
  } catch {
    return [];
  }
}

/** Читаем свежее из БД, меняем, пишем — чтобы вдвоём не затереть друг друга. */
async function mutateList<T>(key: string, parse: (raw?: string) => T[], fn: (cur: T[]) => T[]): Promise<T[]> {
  const { data } = await sb.from('settings').select('value').eq('key', key).maybeSingle();
  const next = fn(parse((data as { value?: string } | null)?.value));
  const { error } = await sb.from('settings').upsert({ key, value: JSON.stringify(next) });
  if (error) throw error;
  return next;
}

/**
 * Новые ключи (записки, открытки, рисунок, кадры фотобудки) подтягиваем сами:
 * вдруг родитель отдаёт в cfg урезанный набор. Значение из cfg приоритетнее — оно свежее.
 */
export function useExtraCfg(cfg: Record<string, string>) {
  const [extra, setExtra] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const [a, b] = await Promise.all([
          sb.from('settings').select('key,value').in('key', EXTRA_KEYS),
          sb.from('settings').select('key,value').like('key', 'booth:%'),
        ]);
        if (!alive) return;
        const m: Record<string, string> = {};
        for (const r of [...((a.data as { key: string; value: string }[] | null) ?? []), ...((b.data as { key: string; value: string }[] | null) ?? [])]) {
          if (typeof r.value === 'string') m[r.key] = r.value;
        }
        setExtra(m);
      } catch {
        /* нет сети — живём на том, что есть */
      }
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [cfg]);
  return useMemo(() => ({ ...extra, ...cfg }), [extra, cfg]);
}

/* ───────────── записки на холодильнике ───────────── */
export interface FridgeNote {
  id: string;
  by: string;
  text: string;
  color: number;
  at: number;
}
export const NOTE_COLORS = ['#FFE27A', '#FF9EC0', '#8FE3C8', '#B8A6FF'];
export const NOTE_TTL = 36 * 3_600_000; // записка «на день» висит полтора суток
export const NOTE_QUICK = ['Люблю тебя ♥', 'Скучаю по тебе', 'Не забудь поесть 🍽️', 'Покорми малыша 🐾', 'Спокойной ночи 🌙', 'Ты лучшая(ый) ✨'];

const isNote = (o: unknown): o is FridgeNote => {
  const n = o as FridgeNote;
  return !!n && typeof n.id === 'string' && typeof n.text === 'string' && typeof n.at === 'number';
};
export const parseNotes = (raw?: string) =>
  parseList(raw, isNote).map((n) => ({ ...n, by: String(n.by ?? ''), color: Math.max(0, Math.min(NOTE_COLORS.length - 1, Number(n.color) || 0)) }));
export const liveNotes = (list: FridgeNote[], now: number) => list.filter((n) => now - n.at < NOTE_TTL).sort((a, b) => b.at - a.at);

export const addNote = (me: string, text: string, color: number) =>
  mutateList('fridge_notes', parseNotes, (cur) =>
    [{ id: crypto.randomUUID(), by: me, text: text.trim().slice(0, 60), color, at: Date.now() }, ...liveNotes(cur, Date.now())].slice(0, 12),
  );
export const removeNote = (id: string) => mutateList('fridge_notes', parseNotes, (cur) => cur.filter((n) => n.id !== id));

const seenKey = (me: string) => `pet_fridge_seen:${me}`;
export const readSeen = (me: string) => {
  try {
    return Number(localStorage.getItem(seenKey(me))) || 0;
  } catch {
    return 0;
  }
};
export const writeSeen = (me: string, t: number) => {
  try {
    localStorage.setItem(seenKey(me), String(t));
  } catch {
    /* приватный режим */
  }
};

/* ───────────── открытки с прогулок ───────────── */
export interface PetCard {
  id: string;
  loc: WalkId;
  tod: Tod;
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit: OutfitId;
  name: string;
  stars: number;
  rare: boolean;
  duo: boolean;
  by: string;
  at: number;
}
const isCard = (o: unknown): o is PetCard => {
  const c = o as PetCard;
  return !!c && typeof c.id === 'string' && typeof c.at === 'number' && c.loc in WALK_BY;
};
export const parseCards = (raw?: string) => parseList(raw, isCard).sort((a, b) => b.at - a.at);
export const addCard = (card: PetCard) => mutateList('pet_cards', parseCards, (cur) => [card, ...cur].slice(0, 40));

/** Выпала ли открытка: первая прогулка в месте — всегда, дальше случайно (со звёздами шанс выше). */
export function rollCard(firstVisit: boolean, stars: number, duo: boolean) {
  const chance = firstVisit ? 1 : 0.3 + stars * 0.07 + (duo ? 0.1 : 0);
  return Math.random() < chance;
}

/* ───────────── погода за окном ───────────── */
export type WeatherKind = 'clear' | 'cloud' | 'rain' | 'snow' | 'storm' | 'fog';
export interface WeatherNow {
  kind: WeatherKind;
  temp: number;
  city: string;
}
export const WX_EMOJI: Record<WeatherKind, string> = { clear: '☀️', cloud: '☁️', rain: '🌧️', snow: '❄️', storm: '⛈️', fog: '🌫️' };

function kindOf(code: number): WeatherKind {
  if (code >= 95) return 'storm';
  if (code >= 85 || (code >= 71 && code <= 77)) return 'snow';
  if (code >= 51) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 2) return 'cloud';
  return 'clear';
}

export function usePetWeather(cfg: Record<string, string>, idx: number, me?: string) {
  const cities = useMemo(() => homeCities(cfg, me), [cfg, me]);
  const sig = cities.map((c) => `${c.name}|${c.lat}|${c.lon}`).join(';');
  const city = cities.length ? cities[idx % cities.length] : null;
  const [wx, setWx] = useState<WeatherNow | null>(null);

  useEffect(() => {
    if (!city) {
      setWx(null);
      return;
    }
    let alive = true;
    const load = (force = false) =>
      void fetchWeather(city, force).then((w) => {
        if (alive && w) setWx({ kind: kindOf(w.code), temp: Math.round(w.temp), city: city.name.split(',')[0] });
      });
    load();
    const iv = setInterval(() => load(true), 15 * 60_000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, idx]);

  return { wx, count: cities.length };
}

/* ───────────── живая рамка и фото для снов ───────────── */
interface DoodleEntry {
  img?: string;
  path?: string;
  updatedAt?: string;
}
function parseDoodleEntry(raw?: string): DoodleEntry | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    return o && (typeof o.path === 'string' || typeof o.img === 'string') ? o : null;
  } catch {
    return null;
  }
}

const photoCache = new Map<string, string>();
/** Кадр фотобудки → маленький JPEG data-url (для <image> внутри SVG). */
export async function resolvePhoto(path: string, size = 220): Promise<string | null> {
  const hit = photoCache.get(path);
  if (hit) return hit;
  try {
    const bmp = await loadBitmap(sb, path);
    if (!bmp) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    const m = Math.min(bmp.width, bmp.height);
    ctx.drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, size, size);
    const url = cv.toDataURL('image/jpeg', 0.8);
    photoCache.set(path, url);
    return url;
  } catch {
    return null;
  }
}

type FrameSrc = { kind: 'doodle' } | { kind: 'photo'; path: string };

/** Что показывать в рамке на полке: рисунок с холста + кадры готовых лент фотобудки. Тап по рамке — следующий. */
export function useLivingFrame(cfg: Record<string, string>) {
  const doodle = useMemo(() => parseDoodleEntry(cfg.doodle_shared || cfg.doodle_card), [cfg.doodle_shared, cfg.doodle_card]);
  const strips = useMemo(() => parseStrips(cfg), [cfg]);
  const photos = useMemo(() => strips.filter((s) => s.right.length >= SHOTS).flatMap((s) => [...s.left, ...s.right]), [strips]);
  const pool = useMemo<FrameSrc[]>(
    () => [...(doodle ? [{ kind: 'doodle' } as FrameSrc] : []), ...photos.map((path) => ({ kind: 'photo', path }) as FrameSrc)],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doodle?.path, doodle?.img, doodle?.updatedAt, photos.join('|')],
  );
  const [n, setN] = useState(() => Math.floor(Math.random() * 1000));
  const [src, setSrc] = useState<string | null>(null);
  const cur = pool.length ? pool[n % pool.length] : null;

  useEffect(() => {
    if (!cur) {
      setSrc(null);
      return;
    }
    let alive = true;
    (async () => {
      let u: string | null = null;
      if (cur.kind === 'photo') u = await resolvePhoto(cur.path);
      else if (doodle) {
        u = doodle.img ?? null;
        if (doodle.path) {
          try {
            u = (await signUrl(doodle.path, doodle.updatedAt ?? '')) ?? u;
          } catch {
            /* оставим img */
          }
        }
      }
      if (alive) setSrc(u);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.kind, cur && cur.kind === 'photo' ? cur.path : '', doodle?.path, doodle?.img, doodle?.updatedAt]);

  return { src, count: pool.length, next: () => setN((v) => v + 1), photos };
}

/* ───────────── что снится питомцу ───────────── */
export interface DreamItem {
  t: 'emo' | 'img' | 'photo';
  v: string;
}

export function useDreamItems(cfg: Record<string, string>, treats: string[], photos: string[], on: boolean) {
  const [thumbs, setThumbs] = useState<string[]>([]);
  const strips = useMemo(() => parseStrips(cfg), [cfg]);
  const stickerIds = useMemo(() => {
    const used = strips.flatMap((s) => s.stickers.map((st) => st.src)).filter((x) => typeof x === 'string' && x.startsWith('img:')).map((x) => x.slice(4));
    const uniq = Array.from(new Set(used));
    return uniq.length ? uniq : STICKER_PACK.slice(0, 6).map((s) => s.id);
  }, [strips]);

  const key = photos.join('|');
  useEffect(() => {
    if (!on || !photos.length) return;
    let alive = true;
    const pick = [...photos].sort(() => Math.random() - 0.5).slice(0, 3);
    Promise.all(pick.map((p) => resolvePhoto(p, 160))).then((r) => alive && setThumbs(r.filter((x): x is string => !!x)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key]);

  return useMemo<DreamItem[]>(() => {
    const out: DreamItem[] = [];
    const emo = [...treats, '♥', '⭐', '🌙'];
    const imgs = [...stickerIds].sort(() => Math.random() - 0.5).slice(0, 4);
    const max = Math.max(emo.length, imgs.length, thumbs.length);
    for (let i = 0; i < max; i++) {
      if (emo[i]) out.push({ t: 'emo', v: emo[i] });
      if (imgs[i]) out.push({ t: 'img', v: stickerUrl(imgs[i]) });
      if (thumbs[i]) out.push({ t: 'photo', v: thumbs[i] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stickerIds, thumbs, treats.join('')]);
}

/* ───────────── наушники: где у каждого вида голова ───────────── */
export const HP_GEOM: Record<Species, { half: number; top: number; cy: number }> = {
  cat: { half: 58, top: 30, cy: 92 },
  dog: { half: 58, top: 28, cy: 92 },
  bunny: { half: 50, top: 40, cy: 92 },
  fox: { half: 58, top: 30, cy: 90 },
  penguin: { half: 46, top: 40, cy: 82 },
  bear: { half: 56, top: 34, cy: 90 },
  panda: { half: 54, top: 38, cy: 88 },
  hamster: { half: 54, top: 40, cy: 92 },
};
