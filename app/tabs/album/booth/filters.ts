/* Фильтры и эффекты кадра. Всё считается по пикселям: ctx.filter в Safari не работает. */

export interface Look {
  id: string;
  label: string;
  sat?: number;
  contrast?: number;
  bright?: number;
  sepia?: number;
  /** Поднятые «молочные» чёрные, 0..1 */
  fade?: number;
  tint?: [number, number, number];
  vignette?: number;
  grain?: number;
  glow?: number;
}

export const FILTERS = [
  { id: 'none', label: 'Оригинал' },
  { id: 'bw', label: 'Ч/Б', sat: 0, contrast: 1.15 },
  { id: 'noir', label: 'Нуар', sat: 0, contrast: 1.45, bright: 0.94, vignette: 0.55, grain: 14 },
  { id: 'silver', label: 'Серебро', sat: 0, contrast: 0.92, bright: 1.08, fade: 0.1, glow: 0.25 },
  { id: 'sepia', label: 'Сепия', sat: 0.6, sepia: 0.85, contrast: 1.02 },
  { id: 'warm', label: 'Тёплый', sat: 1.15, sepia: 0.22, bright: 1.04 },
  { id: 'cool', label: 'Холодный', sat: 0.95, tint: [0.92, 1, 1.12], bright: 1.02 },
  { id: 'film', label: 'Плёнка', sat: 0.8, contrast: 0.92, sepia: 0.18, fade: 0.08, grain: 16 },
  { id: 'retro', label: 'Ретро 90-х', sat: 1.2, contrast: 1.08, tint: [1.08, 1, 0.86], fade: 0.07, vignette: 0.35, grain: 18 },
  { id: 'ccd', label: 'Цифровик', sat: 1.12, contrast: 1.18, bright: 1.1, tint: [0.97, 1, 1.07], grain: 10 },
  { id: 'soft', label: 'Мягкий', sat: 0.95, contrast: 0.92, bright: 1.07, fade: 0.06, glow: 0.45 },
  { id: 'pink', label: 'Розовый', sat: 1.02, tint: [1.08, 0.95, 1.02], bright: 1.04, fade: 0.08, glow: 0.2 },
  { id: 'juicy', label: 'Сочный', sat: 1.45, contrast: 1.1 },
  { id: 'night', label: 'Ночь', sat: 0.85, contrast: 1.12, tint: [0.88, 0.94, 1.18], bright: 0.93, vignette: 0.45 },
] as const satisfies readonly Look[];

export type FilterId = (typeof FILTERS)[number]['id'];

const lookOf = (id: FilterId): Look => FILTERS.find((f) => f.id === id) || FILTERS[0];

/** Приближение для живого видео (CSS). Точный результат виден на снятых кадрах. */
export function cssPreview(id: FilterId): string {
  const l = lookOf(id);
  const out: string[] = [];
  if (l.sat !== undefined) out.push(`saturate(${l.sat})`);
  if (l.sepia) out.push(`sepia(${l.sepia})`);
  if (l.tint && l.tint[0] > l.tint[2]) out.push('sepia(.15)');
  if (l.tint && l.tint[2] > l.tint[0]) out.push('hue-rotate(8deg)');
  const contrast = (l.contrast ?? 1) * (1 - (l.fade ?? 0));
  if (contrast !== 1) out.push(`contrast(${contrast.toFixed(2)})`);
  const bright = (l.bright ?? 1) + (l.fade ?? 0) / 2;
  if (bright !== 1) out.push(`brightness(${bright.toFixed(2)})`);
  return out.join(' ') || 'none';
}

export function applyFilter(ctx: CanvasRenderingContext2D, w: number, h: number, id: FilterId) {
  if (id === 'none') return;
  const { sat = 1, contrast = 1, bright = 1, sepia = 0, fade = 0, tint = [1, 1, 1], vignette = 0, grain = 0, glow = 0 } = lookOf(id);

  if (glow) {
    // мягкое свечение: уменьшенная копия поверх в режиме screen
    const small = document.createElement('canvas');
    small.width = Math.max(1, w >> 4);
    small.height = Math.max(1, h >> 4);
    small.getContext('2d')?.drawImage(ctx.canvas, 0, 0, small.width, small.height);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = glow;
    ctx.drawImage(small, 0, 0, w, h);
    ctx.restore();
  }

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let seed = 1234567;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    r = y + (r - y) * sat;
    g = y + (g - y) * sat;
    b = y + (b - y) * sat;
    if (sepia) {
      r += (y * 1.12 + 14 - r) * sepia;
      g += (y * 0.95 + 6 - g) * sepia;
      b += (y * 0.74 - b) * sepia;
    }
    r = ((r * tint[0] - 128) * contrast + 128) * bright;
    g = ((g * tint[1] - 128) * contrast + 128) * bright;
    b = ((b * tint[2] - 128) * contrast + 128) * bright;
    if (fade) {
      r = r * (1 - fade) + 255 * fade * 0.8;
      g = g * (1 - fade) + 255 * fade * 0.78;
      b = b * (1 - fade) + 255 * fade * 0.82;
    }
    if (vignette) {
      const dx = (p % w) / w - 0.5;
      const dy = Math.floor(p / w) / h - 0.5;
      const k = 1 - vignette * Math.max(0, (dx * dx + dy * dy) * 2 - 0.15);
      r *= k;
      g *= k;
      b *= k;
    }
    if (grain) {
      seed = (seed * 16807) % 2147483647;
      const n = (seed / 2147483647 - 0.5) * grain * 2;
      r += n;
      g += n;
      b += n;
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  ctx.putImageData(img, 0, 0);
}

/* ───── эффекты поверх кадра ───── */

export const EFFECTS = [
  { id: 'none', label: 'Без эффекта' },
  { id: 'meow', label: '🐱 Мяу' },
  { id: 'hearts', label: '💗 Сердечки' },
  { id: 'sparkle', label: '✨ Блёстки' },
  { id: 'date', label: '🗓 Дата' },
] as const;

export type EffectId = (typeof EFFECTS)[number]['id'];

type Ctx = CanvasRenderingContext2D;

function heart(c: Ctx, x: number, y: number, s: number, rot: number) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.moveTo(0, s * 0.35);
  c.bezierCurveTo(-s, -s * 0.25, -s * 0.45, -s * 0.95, 0, -s * 0.4);
  c.bezierCurveTo(s * 0.45, -s * 0.95, s, -s * 0.25, 0, s * 0.35);
  c.fill();
  c.restore();
}

function star(c: Ctx, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x, y, x + s, y);
  c.quadraticCurveTo(x, y, x, y + s);
  c.quadraticCurveTo(x, y, x - s, y);
  c.quadraticCurveTo(x, y, x, y - s);
  c.fill();
}

function paw(c: Ctx, x: number, y: number, s: number, rot: number) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.ellipse(0, s * 0.25, s * 0.5, s * 0.42, 0, 0, Math.PI * 2);
  c.fill();
  for (const [dx, dy] of [[-0.55, -0.2], [-0.2, -0.55], [0.2, -0.55], [0.55, -0.2]]) {
    c.beginPath();
    c.arc(dx * s, dy * s, s * 0.17, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** Ушко «на макушке»: остриём вверх, чуть развёрнуто наружу. */
function catEar(c: Ctx, x: number, s: number, tilt: number) {
  c.save();
  c.translate(x, s * 1.15);
  c.rotate(tilt);
  const tri = (k: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-s * 0.55 * k, 0);
    c.quadraticCurveTo(-s * 0.4 * k, -s * 0.7 * k, 0, -s * k);
    c.quadraticCurveTo(s * 0.4 * k, -s * 0.7 * k, s * 0.55 * k, 0);
    c.quadraticCurveTo(0, -s * 0.18 * k, -s * 0.55 * k, 0);
    c.fill();
  };
  tri(1, '#FFFFFF');
  tri(0.62, '#FF9DB5');
  c.restore();
}

/** Места — доли кадра, только по краям, чтобы не закрывать лица. */
const SPOTS: [number, number, number][] = [
  [0.07, 0.1, 1], [0.17, 0.05, 0.6], [0.93, 0.13, 0.85], [0.86, 0.05, 0.55],
  [0.05, 0.5, 0.55], [0.95, 0.56, 0.65], [0.08, 0.9, 0.9], [0.92, 0.88, 1],
];

export function drawEffect(c: Ctx, w: number, h: number, id: EffectId, at: Date = new Date()) {
  if (id === 'none') return;
  const u = Math.min(w, h);
  c.save();
  if (id === 'hearts') {
    SPOTS.forEach(([x, y, k], i) => {
      c.fillStyle = i % 2 ? '#FF5C85' : '#FF9DB5';
      heart(c, x * w, y * h, u * 0.07 * k, (i % 3 - 1) * 0.3);
    });
  } else if (id === 'sparkle') {
    c.fillStyle = '#FFFFFF';
    c.shadowColor = '#FFD58A';
    c.shadowBlur = u * 0.03;
    SPOTS.forEach(([x, y, k]) => star(c, x * w, y * h, u * 0.075 * k));
  } else if (id === 'meow') {
    catEar(c, w * 0.13, u * 0.17, -0.3);
    catEar(c, w * 0.87, u * 0.17, 0.3);
    c.fillStyle = 'rgba(255,255,255,.92)';
    paw(c, w * 0.09, h * 0.88, u * 0.08, -0.35);
    paw(c, w * 0.91, h * 0.72, u * 0.06, 0.4);
  } else {
    const p = (n: number) => String(n).padStart(2, '0');
    c.font = `700 ${Math.round(u * 0.065)}px ui-monospace, Menlo, monospace`;
    c.fillStyle = '#FF9A2E';
    c.shadowColor = 'rgba(255,90,0,.8)';
    c.shadowBlur = u * 0.015;
    c.textAlign = 'right';
    c.fillText(`'${p(at.getFullYear() % 100)} ${p(at.getMonth() + 1)} ${p(at.getDate())}`, w - u * 0.05, h - u * 0.05);
  }
  c.restore();
}
