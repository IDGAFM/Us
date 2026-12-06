// Общие типы и константы фотобудки.
// Лента хранится в таблице settings одной строкой: key = "booth:<id>", value = JSON (см. Strip).

import { asset } from '../../../extras';

export const W = 720; // логическая ширина ленты
export const H = 1800; // логическая высота (одинаковая у всех стилей, чтобы стикеры не «ехали»)
export const SHOTS = 4;

export type ThemeId = 'classic' | 'receipt' | 'plum' | 'film' | 'pink';

export const THEMES: { id: ThemeId; label: string; badge: string }[] = [
  { id: 'classic', label: 'Classic', badge: '🎞️' },
  { id: 'receipt', label: 'Чек', badge: '🧾' },
  { id: 'plum', label: 'Plum Neon', badge: '🌌' },
  { id: 'film', label: 'Kodak', badge: '📽️' },
  { id: 'pink', label: 'Coquette', badge: '🎀' },
];

export interface Sticker {
  id: string;
  /** "img:<id>" — картинка из /stickers, "emo:<символ>" — эмодзи, "txt:<текст>" — надпись */
  src: string;
  x: number; // центр, доля от ширины 0..1
  y: number; // центр, доля от высоты 0..1
  s: number; // ширина, доля от ширины ленты
  r: number; // поворот в градусах
  flip?: boolean;
}

export interface Strip {
  id: string;
  by: string; // кто начал (его половина слева)
  style: ThemeId;
  title: string;
  sub: string;
  song: string;
  at: string; // ISO
  left: string[]; // 4 пути в Storage (кадры автора)
  right: string[]; // 4 пути (кадры второго), пока пусто — ждём
  stickers: Sticker[];
}

export const STICKER_PACK: { id: string; label: string }[] = [
  { id: 'mochi-hug', label: 'Обнимашки' },
  { id: 'mochi-kiss', label: 'Поцелуй' },
  { id: 'mochi-kiss-neck', label: 'Чмок' },
  { id: 'mochi-lie', label: 'Лежим' },
  { id: 'mochi-cuddle', label: 'Прижались' },
  { id: 'mochi-sleep', label: 'Сонные' },
  { id: 'mochi-pet', label: 'Погладь' },
  { id: 'bw-back', label: 'Рядышком' },
  { id: 'bw-hug', label: 'Ч/Б обнимашки' },
  { id: 'love-girl', label: 'Я тебя люблю' },
  { id: 'demon-girl', label: 'Сердечко' },
];

export const EMOJIS = ['♥', '💗', '💌', '✨', '⭐', '🎀', '🌸', '🎧', '🫶', '☁️', '🧸', '🔥', '🍓', '🌙'];

// asset() — тот же помощник, что и для vid.mp4 на главной: сам добавляет base-путь (GitHub Pages)
export const stickerUrl = (id: string) => asset(`stickers/${id}.png`);

export const uid = () => crypto.randomUUID();
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const THEME_IDS = THEMES.map((t) => t.id);

export function parseStrips(cfg: Record<string, string>): Strip[] {
  const out: Strip[] = [];
  for (const [k, v] of Object.entries(cfg)) {
    if (!k.startsWith('booth:')) continue;
    try {
      const o = JSON.parse(v);
      if (!o || typeof o.id !== 'string' || !Array.isArray(o.left)) continue;
      out.push({
        id: o.id,
        by: String(o.by || ''),
        style: THEME_IDS.includes(o.style) ? o.style : 'classic',
        title: String(o.title ?? 'Мы'),
        sub: String(o.sub ?? ''),
        song: String(o.song ?? ''),
        at: String(o.at || new Date().toISOString()),
        left: o.left.filter((p: unknown) => typeof p === 'string'),
        right: Array.isArray(o.right) ? o.right.filter((p: unknown) => typeof p === 'string') : [],
        stickers: Array.isArray(o.stickers) ? o.stickers : [],
      });
    } catch {
      /* битая запись — пропускаем */
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
