// Единая отрисовка ленты на canvas. Её же используем и для показа на экране, и для экспорта в PNG/JPEG,
// поэтому то, что видно в редакторе, 1 в 1 попадёт в сохранённый файл.
import { CELL, GAP, W, WIDE, gridOf, type Sticker, type StripMode, type ThemeId } from './types';

export interface DrawData {
  id: string;
  style: ThemeId;
  title: string;
  sub: string;
  song: string;
  at: string;
  stickers: Sticker[];
  mode?: StripMode;
  cols?: 1 | 2;
  /** Пути кадров: по их числу определяется раскладка. */
  left?: string[];
}

export interface Assets {
  left: (ImageBitmap | null)[];
  right: (ImageBitmap | null)[];
  imgs: Map<string, HTMLImageElement>;
}

type Ctx = CanvasRenderingContext2D;
export interface Fonts {
  hand: string;
  ui: string;
  mono: string;
}

// Геометрия сетки: 4 ряда × 2 клетки (слева — первый, справа — второй)
const PAD = 44;
const Y0 = 250;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  bmp: ImageBitmap | null;
}

const gridFor = (d: DrawData) => gridOf(d.mode, d.cols, d.left?.length || 4);
/** Высота ленты в логических пикселях (ширина всегда W). */
export const stripHeight = (d: DrawData) => gridFor(d).stripH;
const footY = (d: DrawData) => Y0 + gridFor(d).gridH;

/** Ряды ленты: по ним рисуются рамки и номера кадров. */
function rows(d: DrawData): { y: number; h: number }[] {
  const g = gridFor(d);
  return Array.from({ length: g.rows }, (_, i) => ({ y: Y0 + i * (g.rowH + GAP), h: g.rowH }));
}

/** Все клетки с фото. На расстоянии левая колонка — автор, правая — партнёр; вместе кадры идут по порядку. */
function cells(d: DrawData, a: Assets): Rect[] {
  const { columns } = gridFor(d);
  return rows(d).flatMap(({ y, h }, i) => {
    if (columns === 1) return [{ x: PAD, y, w: WIDE, h, bmp: a.left[i] || null }];
    const together = d.mode === 'together';
    return [
      { x: PAD, y, w: CELL, h, bmp: (together ? a.left[i * 2] : a.left[i]) || null },
      { x: PAD + CELL + GAP, y, w: CELL, h, bmp: (together ? a.left[i * 2 + 1] : a.right[i]) || null },
    ];
  });
}

/* ───── шрифты приложения: берём реальное семейство у Tailwind-классов font-hand / font-sans ───── */

function familyOf(cls: string): string {
  const el = document.createElement('span');
  el.className = cls;
  el.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
  el.textContent = 'Мы';
  document.body.appendChild(el);
  const fam = getComputedStyle(el).fontFamily;
  el.remove();
  return fam;
}

let fontsCache: Fonts | null = null;
export function getFonts(): Fonts {
  if (!fontsCache) {
    const hand = familyOf('font-hand');
    const ui = familyOf('');
    fontsCache = {
      hand: `${hand}, cursive`,
      ui: `${ui}, system-ui, -apple-system, sans-serif`,
      mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    };
  }
  return fontsCache;
}

/* ───── мелкие помощники ───── */

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Подбирает размер шрифта так, чтобы текст влез в maxW. Возвращает итоговый размер. */
function fit(c: Ctx, text: string, maxW: number, size: number, weight: number | string, family: string, min = 16) {
  let s = size;
  c.font = `${weight} ${s}px ${family}`;
  while (s > min && c.measureText(text).width > maxW) {
    s -= 2;
    c.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rand(seed: number) {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dateStr = (at: string) => new Date(at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const timeStr = (at: string) => new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

/** Одна клетка с фото (или пунктирная заглушка, если кадра ещё нет). */
function cell(c: Ctx, { bmp, x, y, w, h }: Rect, r: number, dark: boolean) {
  c.save();
  rr(c, x, y, w, h, r);
  c.clip();
  if (bmp) {
    // обрезка по центру без искажения пропорций
    const k = Math.max(w / bmp.width, h / bmp.height);
    const sw = w / k;
    const sh = h / k;
    c.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, x, y, w, h);
  } else {
    c.fillStyle = dark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)';
    c.fillRect(x, y, w, h);
  }
  c.restore();
  if (!bmp) {
    c.save();
    c.setLineDash([10, 8]);
    c.lineWidth = 2.5;
    c.strokeStyle = dark ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.28)';
    rr(c, x + 14, y + 14, w - 28, h - 28, Math.max(r - 8, 6));
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = dark ? 'rgba(255,255,255,.4)' : 'rgba(0,0,0,.3)';
    c.font = '88px serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('♡', x + w / 2, y + h / 2 + 4);
    c.restore();
  }
}

function grid(c: Ctx, d: DrawData, a: Assets, r: number, dark: boolean) {
  for (const rect of cells(d, a)) cell(c, rect, r, dark);
}

function reset(c: Ctx) {
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.setLineDash([]);
  c.globalAlpha = 1;
  c.shadowColor = 'transparent';
  c.shadowBlur = 0;
}

/* ───── 1. Classic Booth ───── */
function classic(c: Ctx, d: DrawData, a: Assets, f: Fonts) {
  const H = stripHeight(d);
  const FOOT = footY(d);
  c.fillStyle = '#FBF8F2';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = '#E6DFD0';
  c.lineWidth = 3;
  c.strokeRect(12, 12, W - 24, H - 24);

  c.fillStyle = '#141414';
  const t = (d.title || 'Мы').toUpperCase();
  fit(c, t, W - 2 * PAD - 90, 100, 800, f.ui, 34);
  c.fillText(t, PAD, 132);
  c.font = `64px ${f.ui}`;
  c.textAlign = 'right';
  c.fillText('★', W - PAD, 122);
  c.textAlign = 'left';

  if (d.sub) {
    c.fillStyle = '#5A5A5A';
    fit(c, d.sub.toUpperCase(), W - 2 * PAD, 34, 700, f.ui, 18);
    c.fillText(d.sub.toUpperCase(), PAD, 196);
  }

  grid(c, d, a, 0, false);
  c.strokeStyle = '#141414';
  c.lineWidth = 3;
  for (const p of rows(d)) c.strokeRect(PAD - 1.5, p.y - 1.5, WIDE + 3, p.h + 3);

  c.fillStyle = '#141414';
  if (d.song) {
    const s = '♪ ' + d.song;
    fit(c, s, W - 2 * PAD, 50, 800, f.ui, 24);
    c.fillText(s, PAD, FOOT + 86);
  }
  c.fillStyle = '#6B6B6B';
  c.font = `600 30px ${f.ui}`;
  c.fillText(dateStr(d.at), PAD, FOOT + 140);
  c.fillStyle = '#E0577E';
  c.font = `90px ${f.ui}`;
  c.textAlign = 'right';
  c.fillText('♥', W - PAD, FOOT + 150);
  c.textAlign = 'left';
}

/* ───── 2. Receipt (кассовый чек) ───── */
function receipt(c: Ctx, d: DrawData, a: Assets, f: Fonts) {
  const H = stripHeight(d);
  const FOOT = footY(d);
  c.fillStyle = '#D9D3C7';
  c.fillRect(0, 0, W, H);
  // бумага с зубчатыми краями
  const tooth = 14;
  c.fillStyle = '#FFFEFA';
  c.beginPath();
  c.moveTo(0, tooth);
  for (let x = 0; x < W; x += tooth * 2) {
    c.lineTo(x + tooth, 0);
    c.lineTo(x + tooth * 2, tooth);
  }
  c.lineTo(W, H - tooth);
  for (let x = W; x > 0; x -= tooth * 2) {
    c.lineTo(x - tooth, H);
    c.lineTo(x - tooth * 2, H - tooth);
  }
  c.closePath();
  c.fill();

  c.fillStyle = '#222';
  c.textAlign = 'center';
  c.font = `700 30px ${f.mono}`;
  c.fillText('★  ФОТОБУДКА  ★', W / 2, 78);
  const t = (d.title || 'Мы').toUpperCase();
  fit(c, t, W - 2 * PAD, 64, 800, f.mono, 26);
  c.fillText(t, W / 2, 148);
  if (d.sub) {
    fit(c, d.sub, W - 2 * PAD, 26, 500, f.mono, 16);
    c.fillText(d.sub, W / 2, 192);
  }
  c.setLineDash([10, 8]);
  c.strokeStyle = '#999';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(PAD, 222);
  c.lineTo(W - PAD, 222);
  c.stroke();
  c.setLineDash([]);

  grid(c, d, a, 0, false);
  c.strokeStyle = '#222';
  c.lineWidth = 2.5;
  for (const p of rows(d)) c.strokeRect(PAD - 1, p.y - 1, WIDE + 2, p.h + 2);

  const dash = (y: number) => {
    c.setLineDash([10, 8]);
    c.strokeStyle = '#999';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(PAD, y);
    c.lineTo(W - PAD, y);
    c.stroke();
    c.setLineDash([]);
  };
  const row = (l: string, r: string, y: number) => {
    c.font = `600 26px ${f.mono}`;
    c.fillStyle = '#222';
    c.textAlign = 'left';
    c.fillText(l, PAD, y);
    c.textAlign = 'right';
    c.fillText(r, W - PAD, y);
  };
  dash(FOOT + 20);
  if (d.mode === 'together') {
    row('КАДРЫ ВМЕСТЕ', `x${d.left?.length || 4}`, FOOT + 58);
    row('РАССТОЯНИЕ МЕЖДУ НАМИ', '0 КМ', FOOT + 94);
  } else {
    row('КАДРЫ ТВОИ', `x${d.left?.length || 4}`, FOOT + 58);
    row('КАДРЫ ВТОРОЙ ПОЛОВИНКИ', `x${d.left?.length || 4}`, FOOT + 94);
  }
  dash(FOOT + 112);
  c.textAlign = 'left';
  if (d.song) {
    const s = 'ПЕСНЯ: ' + d.song;
    fit(c, s, W - 2 * PAD, 26, 700, f.mono, 16);
    c.fillStyle = '#222';
    c.fillText(s, PAD, FOOT + 150);
  }
  c.font = `500 24px ${f.mono}`;
  c.fillStyle = '#555';
  c.fillText(`${dateStr(d.at)}  ${timeStr(d.at)}`, PAD, FOOT + 186);
  // штрих-код
  const rnd = rand(hash(d.id));
  c.fillStyle = '#222';
  let x = PAD + 60;
  while (x < W - PAD - 60) {
    const w = 2 + Math.floor(rnd() * 5);
    c.fillRect(x, FOOT + 208, w, 34);
    x += w + 2 + Math.floor(rnd() * 4);
  }
  c.textAlign = 'center';
  c.font = `700 22px ${f.mono}`;
  c.fillText('СПАСИБО ♥', W / 2, FOOT + 262);
}

/* ───── 3. Plum Neon ───── */
function plum(c: Ctx, d: DrawData, a: Assets, f: Fonts) {
  const H = stripHeight(d);
  const FOOT = footY(d);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#34205A');
  g.addColorStop(1, '#1A1128');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const rnd = rand(hash(d.id + 'p'));
  for (let i = 0; i < 70; i++) {
    c.fillStyle = `rgba(255,236,200,${0.15 + rnd() * 0.5})`;
    c.beginPath();
    c.arc(rnd() * W, rnd() * H, 1 + rnd() * 2.2, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(255,213,138,.55)';
  c.lineWidth = 2.5;
  rr(c, 16, 16, W - 32, H - 32, 40);
  c.stroke();

  c.textAlign = 'center';
  c.fillStyle = '#FFD58A';
  c.shadowColor = 'rgba(255,213,138,.55)';
  c.shadowBlur = 24;
  fit(c, d.title || 'Мы', W - 2 * PAD, 130, 700, f.hand, 50);
  c.fillText(d.title || 'Мы', W / 2, 152);
  c.shadowBlur = 0;
  if (d.sub) {
    c.fillStyle = '#CDB8FF';
    fit(c, d.sub, W - 2 * PAD, 36, 600, f.ui, 18);
    c.fillText(d.sub, W / 2, 212);
  }

  grid(c, d, a, 22, true);
  c.strokeStyle = 'rgba(255,213,138,.5)';
  c.lineWidth = 3;
  for (const p of cells(d, a)) {
    rr(c, p.x, p.y, p.w, p.h, 22);
    c.stroke();
  }

  c.textAlign = 'center';
  if (d.song) {
    c.fillStyle = '#FF7A93';
    const s = '♪ ' + d.song;
    fit(c, s, W - 2 * PAD, 66, 700, f.hand, 28);
    c.fillText(s, W / 2, FOOT + 92);
  }
  c.fillStyle = '#CDB8FF';
  c.font = `600 30px ${f.ui}`;
  c.fillText(dateStr(d.at), W / 2, FOOT + 146);
  c.fillStyle = '#FF7A93';
  c.font = `58px ${f.ui}`;
  c.fillText('♥', W / 2, FOOT + 228);
}

/* ───── 4. Kodak Film ───── */
function film(c: Ctx, d: DrawData, a: Assets, f: Fonts) {
  const H = stripHeight(d);
  const FOOT = footY(d);
  c.fillStyle = '#0E0C12';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#EDE6D6';
  for (let y = 22; y < H - 20; y += 54) {
    rr(c, 11, y, 20, 28, 5);
    c.fill();
    rr(c, W - 31, y, 20, 28, 5);
    c.fill();
  }
  c.fillStyle = '#F2B33D';
  c.font = `700 28px ${f.mono}`;
  c.fillText('KODAK  GOLD  400', PAD, 84);
  c.textAlign = 'right';
  c.fillText('▶ 36', W - PAD, 84);
  c.textAlign = 'left';
  c.fillStyle = '#F7E7C2';
  const t = (d.title || 'Мы').toUpperCase();
  fit(c, t, W - 2 * PAD, 84, 800, f.ui, 30);
  c.fillText(t, PAD, 166);
  if (d.sub) {
    c.fillStyle = '#F2B33D';
    fit(c, d.sub.toUpperCase(), W - 2 * PAD, 26, 600, f.mono, 14);
    c.fillText(d.sub.toUpperCase(), PAD, 214);
  }

  grid(c, d, a, 3, true);
  // номера кадров
  c.fillStyle = '#F2B33D';
  c.font = `600 18px ${f.mono}`;
  rows(d).forEach((p, i) => c.fillText(`${i + 1}A`, PAD + 10, p.y + p.h - 10));
  c.fillStyle = '#F7E7C2';
  if (d.song) {
    const s = '♪ ' + d.song;
    fit(c, s, W - 2 * PAD, 48, 800, f.ui, 22);
    c.fillText(s, PAD, FOOT + 90);
  }
  c.fillStyle = '#F2B33D';
  c.font = `600 28px ${f.mono}`;
  c.fillText(dateStr(d.at).toUpperCase(), PAD, FOOT + 144);
}

/* ───── 5. Coquette Pink ───── */
function pink(c: Ctx, d: DrawData, a: Assets, f: Fonts) {
  const H = stripHeight(d);
  const FOOT = footY(d);
  c.fillStyle = '#FFE0EA';
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.7)';
  c.font = `20px ${f.ui}`;
  c.textAlign = 'center';
  for (let y = 40, i = 0; y < H; y += 56, i++) {
    for (let x = i % 2 ? 30 : 0; x < W + 30; x += 60) c.fillText('♥', x, y);
  }
  c.textAlign = 'left';
  c.fillStyle = '#FFF8FB';
  rr(c, 20, 20, W - 40, H - 40, 44);
  c.fill();
  c.setLineDash([12, 9]);
  c.strokeStyle = '#F59AB4';
  c.lineWidth = 3;
  rr(c, 34, 34, W - 68, H - 68, 36);
  c.stroke();
  c.setLineDash([]);

  c.font = '58px serif';
  c.textAlign = 'left';
  c.fillText('🎀', 52, 100);
  c.textAlign = 'right';
  c.fillText('🎀', W - 52, 100);

  c.textAlign = 'center';
  c.fillStyle = '#E0577E';
  fit(c, d.title || 'Мы', W - 2 * PAD - 100, 126, 700, f.hand, 50);
  c.fillText(d.title || 'Мы', W / 2, 160);
  if (d.sub) {
    c.fillStyle = '#C77A93';
    fit(c, d.sub, W - 2 * PAD, 34, 600, f.ui, 18);
    c.fillText(d.sub, W / 2, 214);
  }

  // белая «рамка-полароид» под каждой клеткой
  for (const p of cells(d, a)) {
    c.save();
    c.shadowColor = 'rgba(224,87,126,.25)';
    c.shadowBlur = 14;
    c.fillStyle = '#FFFFFF';
    rr(c, p.x - 4, p.y - 4, p.w + 8, p.h + 8, 30);
    c.fill();
    c.restore();
  }
  grid(c, d, a, 26, false);

  c.textAlign = 'center';
  if (d.song) {
    c.fillStyle = '#E0577E';
    const s = '♪ ' + d.song;
    fit(c, s, W - 2 * PAD - 20, 64, 700, f.hand, 28);
    c.fillText(s, W / 2, FOOT + 94);
  }
  c.fillStyle = '#C77A93';
  c.font = `600 30px ${f.ui}`;
  c.fillText(dateStr(d.at), W / 2, FOOT + 148);
  c.font = '48px serif';
  c.fillText('🎀', W / 2, FOOT + 222);
}

const THEME_FN: Record<ThemeId, (c: Ctx, d: DrawData, a: Assets, f: Fonts) => void> = {
  classic,
  receipt,
  plum,
  film,
  pink,
};

/* ───── стикеры ───── */

export function measureCtx(): Ctx {
  const key = '__boothMeasure';
  const w = window as unknown as Record<string, HTMLCanvasElement | undefined>;
  let cv = w[key];
  if (!cv) {
    cv = document.createElement('canvas');
    w[key] = cv;
  }
  return cv.getContext('2d') as Ctx;
}

/** Размер стикера в логических пикселях ленты (без поворота). null — картинка ещё не загрузилась. */
export function stickerBox(c: Ctx, st: Sticker, imgs: Map<string, HTMLImageElement>, f: Fonts): { w: number; h: number } | null {
  const w = st.s * W;
  if (st.src.startsWith('img:')) {
    const im = imgs.get(st.src.slice(4));
    if (!im || !im.naturalWidth) return null;
    return { w, h: (w * im.naturalHeight) / im.naturalWidth };
  }
  if (st.src.startsWith('emo:')) return { w, h: w };
  const size = w * 0.32;
  c.font = `700 ${size}px ${f.hand}`;
  return { w: c.measureText(st.src.slice(4)).width + size * 0.5, h: size * 1.35 };
}

function drawSticker(c: Ctx, st: Sticker, imgs: Map<string, HTMLImageElement>, f: Fonts, H: number) {
  const b = stickerBox(c, st, imgs, f);
  if (!b) return;
  c.save();
  c.translate(st.x * W, st.y * H);
  c.rotate((st.r * Math.PI) / 180);
  if (st.flip) c.scale(-1, 1);
  if (st.src.startsWith('img:')) {
    const im = imgs.get(st.src.slice(4))!;
    c.drawImage(im, -b.w / 2, -b.h / 2, b.w, b.h);
  } else if (st.src.startsWith('emo:')) {
    c.font = `${b.w * 0.82}px serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FF5C85';
    c.fillText(st.src.slice(4), 0, b.h * 0.04);
  } else {
    const size = st.s * W * 0.32;
    c.font = `700 ${size}px ${f.hand}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = size * 0.16;
    c.strokeStyle = '#FFFFFF';
    c.strokeText(st.src.slice(4), 0, 0);
    c.fillStyle = '#FF5C85';
    c.fillText(st.src.slice(4), 0, 0);
  }
  c.restore();
}

/** Рисует ленту целиком. Контекст должен быть заранее масштабирован (setTransform(S,0,0,S,0,0)). */
export function drawStrip(c: Ctx, d: DrawData, a: Assets) {
  const f = getFonts();
  c.save();
  reset(c);
  THEME_FN[d.style](c, d, a, f);
  reset(c);
  for (const st of d.stickers) drawSticker(c, st, a.imgs, f, stripHeight(d));
  c.restore();
}

export function renderBlob(d: DrawData, a: Assets, type: 'image/png' | 'image/jpeg', quality = 0.92, S = 2): Promise<Blob> {
  const cv = document.createElement('canvas');
  cv.width = W * S;
  cv.height = stripHeight(d) * S;
  const ctx = cv.getContext('2d') as Ctx;
  ctx.setTransform(S, 0, 0, S, 0, 0);
  drawStrip(ctx, d, a);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), type, quality));
}
