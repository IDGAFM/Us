// Общие типы и константы фотобудки.
// Лента хранится в таблице settings одной строкой: key = "booth:<id>", value = JSON (см. Strip).

export const W = 720; // логическая ширина ленты
export const H = 1800; // логическая высота (одинаковая у всех стилей, чтобы стикеры не «ехали»)
export const SHOTS = 4;

/** duo — на расстоянии, две половинки; together — мы рядом, оба в одном кадре. */
export type StripMode = 'duo' | 'together';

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
  /** Нет поля — старая лента, это 'duo'. */
  mode?: StripMode;
  left: string[]; // пути в Storage: кадры автора, а в режиме together — все кадры (3 или 4)
  right: string[]; // 4 пути (кадры второго), пока пусто — ждём
  stickers: Sticker[];
}

export const STICKER_PACK: { id: string; label: string }[] = [
  // Базовые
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

  // Mochi котики
  { id: 'mochi-1-01', label: 'Котики 1' },
  { id: 'mochi-1-02', label: 'Котики 2' },
  { id: 'mochi-1-03', label: 'Котики 3' },
  { id: 'mochi-1-04', label: 'Котики 4' },
  { id: 'mochi-1-05', label: 'Котики 5' },
  { id: 'mochi-1-06', label: 'Котики 6' },
  { id: 'mochi-1-07', label: 'Котики 7' },
  { id: 'mochi-1-08', label: 'Котики 8' },
  { id: 'mochi-5-38', label: 'Котики 9' },
  { id: 'mochi-5-39', label: 'Котики 10' },
  { id: 'mochi-5-40', label: 'Котики 11' },
  { id: 'mochi-5-41', label: 'Котики 12' },
  { id: 'mochi-5-42', label: 'Котики 13' },
  { id: 'mochi-5-43', label: 'Котики 14' },
  { id: 'mochi-5-44', label: 'Котики 15' },
  { id: 'mochi-5-45', label: 'Котики 16' },
  { id: 'mochi-5-46', label: 'Котики 17' },
  { id: 'mochi-5-47', label: 'Котики 18' },
  { id: 'mochi-5-48', label: 'Котики 19' },
  { id: 'mochi-5-49', label: 'Котики 20' },
  { id: 'mochi-5-50', label: 'Котики 21' },
  { id: 'mochi-5-51', label: 'Котики 22' },
  { id: 'mochi-5-52', label: 'Котики 23' },
  { id: 'mochi-5-53', label: 'Котики 24' },
  { id: 'mochi-5-54', label: 'Котики 25' },
  { id: 'mochi-5-55', label: 'Котики 26' },
  { id: 'mochi-5-56', label: 'Котики 27' },
  { id: 'mochi-6-57', label: 'Котики 28' },
  { id: 'mochi-6-58', label: 'Котики 29' },
  { id: 'mochi-6-59', label: 'Котики 30' },
  { id: 'mochi-6-60', label: 'Котики 31' },
  { id: 'mochi-6-61', label: 'Котики 32' },
  { id: 'mochi-6-62', label: 'Котики 33' },
  { id: 'mochi-6-63', label: 'Котики 34' },
  { id: 'mochi-6-64', label: 'Котики 35' },
  { id: 'mochi-6-65', label: 'Котики 36' },
  { id: 'mochi-6-66', label: 'Котики 37' },
  { id: 'mochi-6-67', label: 'Котики 38' },
  { id: 'mochi-6-68', label: 'Котики 39' },
  { id: 'mochi-6-69', label: 'Котики 40' },

  // Ч/Б дудл-котики
  { id: 'bw-7-70', label: 'Ч/Б котики 1' },
  { id: 'bw-7-71', label: 'Ч/Б котики 2' },
  { id: 'bw-7-72', label: 'Ч/Б котики 3' },
  { id: 'bw-7-73', label: 'Ч/Б котики 4' },
  { id: 'bw-7-74', label: 'Ч/Б котики 5' },
  { id: 'bw-7-75', label: 'Ч/Б котики 6' },
  { id: 'bw-7-76', label: 'Ч/Б котики 7' },
  { id: 'bw-7-77', label: 'Ч/Б котики 8' },
  { id: 'bw-7-78', label: 'Ч/Б котики 9' },
  { id: 'bw-7-79', label: 'Ч/Б котики 10' },
  { id: 'bw-7-80', label: 'Ч/Б котики 11' },
  { id: 'bw-7-81', label: 'Ч/Б котики 12' },
  { id: 'bw-7-82', label: 'Ч/Б котики 13' },
  { id: 'bw-7-83', label: 'Ч/Б котики 14' },

  // Аниме-парочка
  { id: 'couple-2-09', label: 'Парочка 1' },
  { id: 'couple-2-10', label: 'Парочка 2' },
  { id: 'couple-2-11', label: 'Парочка 3' },
  { id: 'couple-2-12', label: 'Парочка 4' },
  { id: 'couple-2-13', label: 'Парочка 5' },
  { id: 'couple-2-14', label: 'Парочка 6' },
  { id: 'couple-3-15', label: 'Парочка 7' },
  { id: 'couple-3-16', label: 'Парочка 8' },
  { id: 'couple-3-17', label: 'Парочка 9' },
  { id: 'couple-3-18', label: 'Парочка 10' },
  { id: 'couple-3-19', label: 'Парочка 11' },
  { id: 'couple-3-20', label: 'Парочка 12' },
  { id: 'couple-3-21', label: 'Парочка 13' },
  { id: 'couple-3-22', label: 'Парочка 14' },
  { id: 'couple-3-23', label: 'Парочка 15' },
  { id: 'couple-3-24', label: 'Парочка 16' },
  { id: 'couple-4-25', label: 'Парочка 17' },
  { id: 'couple-4-26', label: 'Парочка 18' },
  { id: 'couple-4-27', label: 'Парочка 19' },
  { id: 'couple-4-28', label: 'Парочка 20' },
  { id: 'couple-4-29', label: 'Парочка 21' },
  { id: 'couple-4-30', label: 'Парочка 22' },
  { id: 'couple-4-31', label: 'Парочка 23' },
  { id: 'couple-4-32', label: 'Парочка 24' },
  { id: 'couple-4-33', label: 'Парочка 25' },
  { id: 'couple-4-34', label: 'Парочка 26' },
  { id: 'couple-4-35', label: 'Парочка 27' },
  { id: 'couple-4-36', label: 'Парочка 28' },
  { id: 'couple-4-37', label: 'Парочка 29' },
];

export const EMOJIS = ['♥', '💗', '💌', '✨', '⭐', '🎀', '🌸', '🎧', '🫶', '☁️', '🧸', '🔥', '🍓', '🌙'];

// Стикеры лежат в public/stickers (не в public/assets), поэтому asset() тут не подходит
export const stickerUrl = (id: string) => `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/stickers/${id}.png`;

export const uid = () => crypto.randomUUID();
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const isDone = (s: Strip) => s.mode === 'together' || s.right.length >= SHOTS;

/** Размер клетки/кадра в логических пикселях ленты. */
export const CELL = 312;
export const GAP = 8;
export const WIDE = 2 * CELL + GAP;
export const togetherHeight = (frames: number) => (4 * CELL + 3 * GAP - (frames - 1) * GAP) / frames;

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
        mode: o.mode === 'together' ? 'together' : 'duo',
      });
    } catch {
      /* битая запись — пропускаем */
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}