import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  Eye,
  EyeOff,
  Grid3X3,
  Hand,
  Image as ImageIcon,
  Landmark,
  PaintBucket,
  Paintbrush,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useLive } from '../shared/hooks';
import { type Photo } from '../shared/types';
import { btn, card } from '../shared/ui';
import { urlCache } from '../shared/utils';

type PixelBoard = {
  title: string;
  size: number;
  palette: string[];
  target: number[];
  painted: number[];
  secret?: boolean;
};

const ZOOMS = [1, 2, 3, 4, 6, 8] as const;
type ZoomLevel = (typeof ZOOMS)[number];

const GRID_SIZES = [18, 48, 64, 128, 180, 220] as const;
type GridRes = (typeof GRID_SIZES)[number];

// Сколько оттенков брать под размер сетки: маленькая ретро-сетка — меньше, большие — до 32
const colorsFor = (size: number) => (size <= 18 ? 10 : size <= 48 ? 20 : size <= 64 ? 24 : 32);

// radius: 0 → 1×1, 1 → 3×3, 2 → 5×5, 3 → 7×7, 5 → 11×11
const BRUSHES: [number, string][] = [
  [0, '1×1'],
  [1, '3×3'],
  [2, '5×5'],
  [3, '7×7'],
  [5, '11×11'],
];

// Сетки для пиксель-арта «рисуй сам» (максимум 18×18)
const PAD_SIZES = [8, 10, 12, 16, 18] as const;
type PadSize = (typeof PAD_SIZES)[number];

const PIXEL_PALETTE = [
  '#1A1128', '#FFFFFF', '#94A3B8', '#475569',
  '#FF4D6D', '#FF7A93', '#FFB3C1', '#FF9F43',
  '#FFD58A', '#FFE066', '#A3E635', '#34D399',
  '#6EE7B7', '#22D3EE', '#60A5FA', '#818CF8',
  '#C084FC', '#E6D8FF', '#8B5E3C', '#000000',
];

const BRUSH_COLORS = ['#FF7A93', '#FFD58A', '#E6D8FF', '#6EE7B7', '#60A5FA', '#FFFFFF', '#1A1128'];

const TEMPLATES: { id: string; label: string; emoji: string; size: number; palette: string[]; rows: string[] }[] = [
  {
    id: 'heart',
    label: 'Сердечко',
    emoji: '❤️',
    size: 10,
    palette: ['#2B1E40', '#FF7A93', '#FFB3C1'],
    rows: [
      '0000000000',
      '0110000110',
      '1211001111',
      '1211111111',
      '1111111111',
      '0111111110',
      '0011111100',
      '0001111000',
      '0000110000',
      '0000000000',
    ],
  },
  {
    id: 'cat',
    label: 'Котик',
    emoji: '🐱',
    size: 10,
    palette: ['#2B1E40', '#FFD58A', '#FF7A93', '#1A1128'],
    rows: [
      '0100000010',
      '0110000110',
      '0111111110',
      '0131111310',
      '0111221110',
      '0111111110',
      '0011111100',
      '0011111100',
      '0010110100',
      '0000000000',
    ],
  },
  {
    id: 'pad',
    label: 'Геймпад',
    emoji: '🎮',
    size: 10,
    palette: ['#2B1E40', '#E6D8FF', '#FF7A93', '#6EE7B7'],
    rows: [
      '0000000000',
      '0011111100',
      '0111111110',
      '1121111311',
      '1222113131',
      '1121111311',
      '1111001111',
      '1100000011',
      '0000000000',
      '0000000000',
    ],
  },
  {
    id: 'frog',
    label: 'Лягушка',
    emoji: '🐸',
    size: 10,
    palette: ['#2B1E40', '#6EE7B7', '#FFFFFF', '#1A1128', '#FF7A93'],
    rows: [
      '0011001100',
      '0123112310',
      '0123112310',
      '0111111110',
      '1111111111',
      '1411111141',
      '1144444411',
      '0111111110',
      '0011111100',
      '0000000000',
    ],
  },
];

function buildFromTemplate(t: (typeof TEMPLATES)[number]): PixelBoard {
  const target: number[] = [];
  for (const r of t.rows) {
    for (const ch of r) target.push(Number(ch));
  }
  return {
    title: `${t.emoji} ${t.label}`,
    size: t.size,
    palette: t.palette,
    target,
    painted: Array(target.length).fill(-1),
    secret: false,
  };
}

type SharpLevel = 'soft' | 'crisp' | 'max';

type MuseumItem = {
  key: string;
  id: string;
  title: string;
  size: number;
  colors: number;
  path: string;
  by: string;
  at: string;
};

// Компактная запись клеток: 1 символ на клетку (0-9, a-z), «-» = не закрашено.
// Было ~250 КБ на доску 220×220, стало ~100 КБ.
const CELL_ALPHA = '0123456789abcdefghijklmnopqrstuvwxyz';
// + сжатие повторов (RLE): «a*120;» = 120 клеток подряд цвета a. Пустая доска 220×220 = «-*48400;».
// «;» нужен как конец числа, иначе цифра следующей клетки склеилась бы с числом повторов.
const encodeCells = (arr: number[]) => {
  const out: string[] = [];
  let i = 0;
  while (i < arr.length) {
    const v = arr[i];
    const ch = v >= 0 && v < CELL_ALPHA.length ? CELL_ALPHA[v] : '-';
    let run = 1;
    while (i + run < arr.length && arr[i + run] === v) run++;
    out.push(run > 4 ? `${ch}*${run};` : ch.repeat(run));
    i += run;
  }
  return out.join('');
};
// Старые записи (без «*») читаются так же
const decodeCells = (str: string) => {
  const out: number[] = [];
  let i = 0;
  while (i < str.length) {
    const ch = str[i++];
    const val = ch === '-' ? -1 : CELL_ALPHA.indexOf(ch);
    if (str[i] === '*') {
      i++;
      let num = '';
      while (i < str.length && str[i] >= '0' && str[i] <= '9') num += str[i++];
      if (str[i] === ';') i++;
      const count = Number(num) || 0;
      for (let k = 0; k < count; k++) out.push(val);
    } else {
      out.push(val);
    }
  }
  return out;
};

// Понимает и новый компактный формат, и старый (массивы чисел)
function normalizeBoard(o: any): PixelBoard | null {
  if (!o || !Array.isArray(o.palette)) return null;
  let target: number[];
  let painted: number[];
  if (typeof o.t === 'string') {
    target = decodeCells(o.t);
    painted = typeof o.p === 'string' ? decodeCells(o.p) : Array(target.length).fill(-1);
  } else if (Array.isArray(o.target) && Array.isArray(o.painted)) {
    target = o.target;
    painted = o.painted;
  } else {
    return null;
  }
  if (painted.length !== target.length) painted = Array(target.length).fill(-1);
  return {
    title: o.title ?? '',
    size: o.size ?? Math.round(Math.sqrt(target.length)),
    palette: o.palette,
    target,
    painted,
    secret: !!o.secret,
  };
}

function serializeBoard(b: PixelBoard): string {
  return JSON.stringify({
    v: 2,
    title: b.title,
    size: b.size,
    palette: b.palette,
    secret: !!b.secret,
    t: encodeCells(b.target),
    p: encodeCells(b.painted),
  });
}

// Рисует картину: каждая клетка — квадрат scale×scale без сглаживания, поэтому края идеально чёткие
function renderBoardCanvas(size: number, palette: string[], cells: number[], scale: number) {
  const c = document.createElement('canvas');
  c.width = size * scale;
  c.height = size * scale;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#140D20';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let r = 0; r < size; r++) {
    for (let col = 0; col < size; col++) {
      const v = cells[r * size + col];
      if (v >= 0 && v < palette.length) {
        ctx.fillStyle = palette[v];
        ctx.fillRect(col * scale, r * scale, scale, scale);
      }
    }
  }
  return c;
}

const canvasToBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((res) => c.toBlob((b) => res(b), 'image/png'));

// Масштаб для файла на устройство: целое число пикселей на клетку, итог около 2400 px
const exportScale = (n: number) => Math.max(4, Math.floor(2400 / Math.max(1, n)));

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

// true — поделились через системное меню; false — на этом устройстве так нельзя
async function shareBlob(blob: Blob, name: string, title: string): Promise<boolean> {
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: any) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
    } catch (e: any) {
      if (e?.name !== 'AbortError') throw e;
    }
    return true;
  }
  return false;
}

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
};

function isLightHex(hex: string) {
  const h = hex.replace('#', '');
  if (h.length < 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 155;
}

// Все клетки на отрезке между двумя точками (алгоритм Брезенхема).
// Нужен, чтобы при быстром свайпе не оставались дырки между клетками.
function lineCells(r0: number, c0: number, r1: number, c1: number): [number, number][] {
  const out: [number, number][] = [];
  const dr = Math.abs(r1 - r0);
  const dc = Math.abs(c1 - c0);
  const sr = r0 < r1 ? 1 : -1;
  const sc = c0 < c1 ? 1 : -1;
  let err = dc - dr;
  let r = r0;
  let c = c0;
  for (let guard = 0; guard < 500; guard++) {
    out.push([r, c]);
    if (r === r1 && c === c1) break;
    const e2 = 2 * err;
    if (e2 > -dr) {
      err -= dr;
      c += sc;
    }
    if (e2 < dc) {
      err += dc;
      r += sr;
    }
  }
  return out;
}

// Усиление резкости на матрице RGB, чтобы глаза, губы и контуры не размывались при сжатии
function sharpenBuffer(buf: Float32Array, w: number, h: number, amount = 0.45) {
  const copy = new Float32Array(buf);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c] * 5;
        const neighbors =
          copy[((y - 1) * w + x) * 3 + c] +
          copy[((y + 1) * w + x) * 3 + c] +
          copy[(y * w + (x - 1)) * 3 + c] +
          copy[(y * w + (x + 1)) * 3 + c];
        const sharp = center - neighbors;
        const val = copy[idx + c] * (1 - amount) + sharp * amount;
        buf[idx + c] = Math.max(0, Math.min(255, val));
      }
    }
  }
}

// Локальный контраст по яркости: подчёркивает глаза, брови, ресницы и контуры, не трогая цвет
function microContrast(buf: Float32Array, w: number, h: number, amount: number) {
  const n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    lum[i] = 0.299 * buf[i * 3] + 0.587 * buf[i * 3 + 1] + 0.114 * buf[i * 3 + 2];
  }
  const blur = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          sum += lum[yy * w + xx];
          cnt++;
        }
      }
      blur[y * w + x] = sum / cnt;
    }
  }
  for (let i = 0; i < n; i++) {
    const d = (lum[i] - blur[i]) * amount;
    for (let c = 0; c < 3; c++) {
      buf[i * 3 + c] = Math.max(0, Math.min(255, buf[i * 3 + c] + d));
    }
  }
}

function srgbToLinear(v: number) {
  const x = Math.max(0, Math.min(255, v)) / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

// sRGB → CIELAB (D65), пишет L,a,b в out[o..o+2]
function rgbToLab(r: number, g: number, b: number, out: Float32Array, o: number) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const X = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const Y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
  const Z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X);
  const fy = f(Y);
  const fz = f(Z);
  out[o] = 116 * fy - 16;
  out[o + 1] = 500 * (fx - fy);
  out[o + 2] = 200 * (fy - fz);
}

// Многоступенчатое сжатие: уменьшаем вдвое за шаг, а не одним махом.
// Так мелкие детали (глаза, ресницы, губы) усредняются корректно и не «замыливаются» и не «лесенят».
function downsampleProgressive(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  side: number,
  target: number
): HTMLCanvasElement {
  let src: CanvasImageSource = img;
  let rx = sx;
  let ry = sy;
  let rs = side;
  while (rs >= target * 2) {
    const next = Math.max(target, Math.round(rs / 2));
    const c = document.createElement('canvas');
    c.width = next;
    c.height = next;
    const cx = c.getContext('2d')!;
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(src, rx, ry, rs, rs, 0, 0, next, next);
    src = c;
    rx = 0;
    ry = 0;
    rs = next;
  }
  const out = document.createElement('canvas');
  out.width = target;
  out.height = target;
  const ox = out.getContext('2d')!;
  ox.imageSmoothingEnabled = true;
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(src, rx, ry, rs, rs, 0, 0, target, target);
  return out;
}

async function pixelateImage(
  url: string,
  size = 64,
  maxColors = 32,
  cropZoom = 1.3,
  sharp: SharpLevel = 'crisp'
): Promise<{ palette: string[]; target: number[] }> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('load'));
    img.src = url;
  });

  // даём интерфейсу отрисовать «busy», прежде чем считать тяжёлое
  await new Promise<void>((r) => setTimeout(r, 0));

  const baseSide = Math.min(img.width, img.height);
  const cropSide = baseSide / Math.max(1, cropZoom);
  const sx = (img.width - cropSide) / 2;
  // Слегка смещаем вверх (0.44), чтобы лица на портретах попадали точно в кадр
  const sy = Math.max(0, (img.height - cropSide) * 0.44);

  const small = downsampleProgressive(img, sx, sy, cropSide, size);
  const raw = small.getContext('2d')!.getImageData(0, 0, size, size).data;
  const total = size * size;
  const rgb = new Float32Array(total * 3);

  // Находим 2% и 98% перцентили яркости, чтобы вытянуть тёмные кадры
  const lums: number[] = [];
  for (let i = 0; i < total; i++) {
    const r = raw[i * 4];
    const g = raw[i * 4 + 1];
    const b = raw[i * 4 + 2];
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    lums.push(0.299 * r + 0.587 * g + 0.114 * b);
  }
  lums.sort((a, b) => a - b);
  const lo = lums[Math.floor(total * 0.02)] ?? 0;
  const hi = Math.max(lo + 25, lums[Math.floor(total * 0.98)] ?? 255);
  const scale = 255 / (hi - lo);

  for (let i = 0; i < total; i++) {
    // Автоконтраст + лёгкая гамма для осветления теней (лиц в темноте)
    for (let ch = 0; ch < 3; ch++) {
      let v = (rgb[i * 3 + ch] - lo) * scale;
      v = Math.max(0, Math.min(255, v));
      v = 255 * Math.pow(v / 255, 0.86);
      rgb[i * 3 + ch] = v;
    }
    // Лёгкий буст насыщенности, чтобы кожа и одежда не были серыми
    const avg = (rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3;
    for (let ch = 0; ch < 3; ch++) {
      const sat = avg + (rgb[i * 3 + ch] - avg) * 1.22;
      rgb[i * 3 + ch] = Math.max(0, Math.min(255, sat));
    }
  }

  // На мелких сетках усиление мягче (там и так каждый пиксель = крупная деталь)
  const tiny = size <= 24;
  const [shA, shB] = sharp === 'soft' ? [0.2, 0.45] : sharp === 'max' ? [0.45, 1.3] : [0.32, 0.8];
  sharpenBuffer(rgb, size, size, tiny ? shA * 0.65 : shA);
  microContrast(rgb, size, size, tiny ? shB * 0.4 : shB);

  // --- Кластеризация в CIELAB ---
  const lab = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) rgbToLab(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], lab, i * 3);

  const WL = 1.25; // яркость важнее для формы (глаза, контуры), поэтому вес чуть больше
  const cap = Math.max(2, maxColors);
  const cen = new Float32Array(cap * 3);
  let K = 0;

  // Детерминированный Farthest-First с хранением минимальных расстояний (быстро даже для 220×220)
  const minD = new Float32Array(total).fill(Infinity);
  let pick = Math.floor(total / 2);
  while (K < cap) {
    cen[K * 3] = lab[pick * 3];
    cen[K * 3 + 1] = lab[pick * 3 + 1];
    cen[K * 3 + 2] = lab[pick * 3 + 2];
    K++;
    let far = 0;
    let farD = -1;
    for (let i = 0; i < total; i++) {
      const dl = lab[i * 3] - lab[pick * 3];
      const da = lab[i * 3 + 1] - lab[pick * 3 + 1];
      const db = lab[i * 3 + 2] - lab[pick * 3 + 2];
      const d = WL * dl * dl + da * da + db * db;
      if (d < minD[i]) minD[i] = d;
      if (minD[i] > farD) {
        farD = minD[i];
        far = i;
      }
    }
    if (farD <= 2) break; // дальше цвета уже неразличимы
    pick = far;
  }

  const assign = new Int32Array(total);
  const ITERS = 12;
  let sumLab = new Float64Array(K * 3);
  let sumRgb = new Float64Array(K * 3);
  let cnt = new Int32Array(K);
  for (let iter = 0; iter <= ITERS; iter++) {
    sumLab = new Float64Array(K * 3);
    sumRgb = new Float64Array(K * 3);
    cnt = new Int32Array(K);
    for (let i = 0; i < total; i++) {
      const L = lab[i * 3];
      const A = lab[i * 3 + 1];
      const B = lab[i * 3 + 2];
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < K; k++) {
        const dl = L - cen[k * 3];
        const da = A - cen[k * 3 + 1];
        const db = B - cen[k * 3 + 2];
        const d = WL * dl * dl + da * da + db * db;
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      assign[i] = best;
      sumLab[best * 3] += L;
      sumLab[best * 3 + 1] += A;
      sumLab[best * 3 + 2] += B;
      sumRgb[best * 3] += rgb[i * 3];
      sumRgb[best * 3 + 1] += rgb[i * 3 + 1];
      sumRgb[best * 3 + 2] += rgb[i * 3 + 2];
      cnt[best]++;
    }
    if (iter === ITERS) break;
    for (let k = 0; k < K; k++) {
      if (cnt[k] > 0) {
        cen[k * 3] = sumLab[k * 3] / cnt[k];
        cen[k * 3 + 1] = sumLab[k * 3 + 1] / cnt[k];
        cen[k * 3 + 2] = sumLab[k * 3 + 2] / cnt[k];
      }
    }
  }

  // Чистка шума: одиночный пиксель, у которого ни один сосед не такого же цвета,
  // а почти все вокруг другого — перекрашиваем. Картина чище, красить удобнее.
  if (size >= 48) {
    const src = Int32Array.from(assign);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        const me = src[i];
        const counts = new Map<number, number>();
        let same = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dy && !dx) continue;
            const n = src[(y + dy) * size + x + dx];
            if (n === me) same++;
            else counts.set(n, (counts.get(n) || 0) + 1);
          }
        }
        if (same > 0) continue;
        let bestK = -1;
        let bestC = 0;
        counts.forEach((c, k) => {
          if (c > bestC) {
            bestC = c;
            bestK = k;
          }
        });
        if (bestC >= 6 && bestK >= 0) {
          assign[i] = bestK;
          cnt[me]--;
          cnt[bestK]++;
          for (let c = 0; c < 3; c++) {
            sumRgb[me * 3 + c] -= rgb[i * 3 + c];
            sumRgb[bestK * 3 + c] += rgb[i * 3 + c];
          }
        }
      }
    }
  }

  // Цвет палитры — среднее реальных пикселей кластера
  const clusterRgb = (k: number): [number, number, number] => [
    Math.round(sumRgb[k * 3] / cnt[k]),
    Math.round(sumRgb[k * 3 + 1] / cnt[k]),
    Math.round(sumRgb[k * 3 + 2] / cnt[k]),
  ];

  const used: number[] = [];
  for (let k = 0; k < K; k++) if (cnt[k] > 0) used.push(k);
  used.sort((a, b) => {
    const ca = clusterRgb(a);
    const cb = clusterRgb(b);
    return ca[0] * 0.299 + ca[1] * 0.587 + ca[2] * 0.114 - (cb[0] * 0.299 + cb[1] * 0.587 + cb[2] * 0.114);
  });

  const remap = new Map<number, number>();
  const palette = used.map((oldIdx, newIdx) => {
    remap.set(oldIdx, newIdx);
    const [r, g, b] = clusterRgb(oldIdx);
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  });
  const target = Array.from(assign, (oldIdx) => remap.get(oldIdx) ?? 0);

  return { palette, target };
}

export function DrawTab({ me }: { me: string }) {
  const [cfg, reloadCfg] = useLive('settings', async () => {
    // Этой вкладке нужны только доска и записи музея — остальные ключи (в т.ч. каракуля) не качаем
    const { data } = await sb
      .from('settings')
      .select('key, value')
      .or('key.eq.pixel_art_board,key.like.museum_*');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);

  const [photos] = useLive<Photo[]>('photos', async () => {
    const { data } = await sb.from('photos').select('*').eq('kind', 'image').order('created_at', { ascending: false }).limit(24);
    const rows = (data || []) as Photo[];
    const need = rows.filter((r) => !urlCache.has(r.path)).map((r) => r.path);
    if (need.length) {
      const { data: s } = await sb.storage.from('album').createSignedUrls(need, 86400);
      (s || []).forEach((x) => { if (x.path && x.signedUrl) urlCache.set(x.path, x.signedUrl); });
    }
    rows.forEach((r) => { r.url = urlCache.get(r.path); });
    return rows;
  }, []);

  const [mode, setMode] = useState<'pixels' | 'doodle' | 'museum'>('pixels');
  const [activeColorIdx, setActiveColorIdx] = useState(0);
  const [gridRes, setGridRes] = useState<GridRes>(180);
  const [cropZoom, setCropZoom] = useState<1 | 1.35 | 1.75>(1.35);
  const [secretMode, setSecretMode] = useState(false);
  const [sharp, setSharp] = useState<SharpLevel>('crisp');
  const [museumSel, setMuseumSel] = useState<MuseumItem | null>(null);
  const [museumBusy, setMuseumBusy] = useState(false);
  const [, bumpUrls] = useState(0);
  const [genBusy, setGenBusy] = useState(false);
  const [toast, setToast] = useState('');

  // Навигация и кисть на HD-холсте пиксель-арта
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [pan, setPan] = useState({ x: 0, y: 0 }); // 0..1 левый верхний угол видимой области
  const [tool, setTool] = useState<'paint' | 'pan' | 'fill'>('paint');
  const [brushRadius, setBrushRadius] = useState<number>(1); // радиус: 0=1×1, 1=3×3, 2=5×5, 3=7×7, 5=11×11
  const [showGrid, setShowGrid] = useState(true);
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const [pxSize, setPxSize] = useState(800); // реальное разрешение canvas (с учётом retina)

  const boardCanvasRef = useRef<HTMLCanvasElement>(null);
  const [localPainted, setLocalPainted] = useState<number[] | null>(null);
  const paintedRef = useRef<number[] | null>(null); // актуальная раскраска (синхронно, без ожидания рендера)
  const pendingRef = useRef(false); // есть несохранённые мазки
  const strokeColorRef = useRef(0);
  const lastCellRef = useRef<{ row: number; col: number } | null>(null);
  const swipingRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevProgressRef = useRef(-1);

  const showToast = (m: string) => {
    setToast(m);
    setTimeout(() => setToast((c) => (c === m ? '' : c)), 2800);
  };

  const board = useMemo<PixelBoard>(() => {
    try {
      const nb = normalizeBoard(JSON.parse(cfg.pixel_art_board || ''));
      if (nb) return nb;
    } catch {}
    return buildFromTemplate(TEMPLATES[0]);
  }, [cfg.pixel_art_board]);

  const boardRef = useRef(board);
  boardRef.current = board;

  useEffect(() => {
    if (!swipingRef.current && !pendingRef.current) {
      paintedRef.current = null;
      setLocalPainted(null);
    }
  }, [cfg.pixel_art_board]);

  useEffect(() => {
    if (zoom === 1) {
      setPan({ x: 0, y: 0 });
      setTool((t) => (t === 'pan' ? 'paint' : t));
    } else {
      const maxPan = 1 - 1 / zoom;
      setPan((p) => ({
        x: Math.max(0, Math.min(maxPan, p.x)),
        y: Math.max(0, Math.min(maxPan, p.y)),
      }));
    }
  }, [zoom]);

  const effectivePainted = localPainted ?? board.painted;

  // Меняем зум, оставляя в центре то же место картинки
  const changeZoom = (dir: 1 | -1) => {
    const i = ZOOMS.indexOf(zoom);
    const nz = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))];
    if (nz === zoom) return;
    const cx = pan.x + 0.5 / zoom;
    const cy = pan.y + 0.5 / zoom;
    const maxPan = 1 - 1 / nz;
    setPan({
      x: Math.max(0, Math.min(maxPan, cx - 0.5 / nz)),
      y: Math.max(0, Math.min(maxPan, cy - 0.5 / nz)),
    });
    setZoom(nz);
  };

  // Сколько клеток каждого цвета осталось закрасить (считаем один раз, а не на каждую кнопку)
  const leftCounts = useMemo(() => {
    const arr: number[] = new Array(board.palette.length).fill(0);
    for (let i = 0; i < board.target.length; i++) {
      const t = board.target[i];
      if (t >= 0 && t < arr.length && effectivePainted[i] !== t) arr[t]++;
    }
    return arr;
  }, [board, effectivePainted]);

  // Подгоняем разрешение canvas под реальный размер на экране × devicePixelRatio — тогда всё чёткое
  useEffect(() => {
    if (mode !== 'pixels') return;
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    const update = () => {
      const w = canvas.getBoundingClientRect().width;
      if (!w) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      setPxSize(Math.max(240, Math.round(w * dpr)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [mode]);

  // Отрисовка HD-сетки на <canvas>
  useEffect(() => {
    if (mode !== 'pixels') return;
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const N = board.size;
    const viewSpan = 1 / zoom;
    const k = canvas.clientWidth ? W / canvas.clientWidth : 1; // device px на 1 css px
    const cellPx = (W * zoom) / N;
    const cellCss = cellPx / k;

    // Границы клеток считаем одной формулой и округляем одинаково:
    // у соседей общий край, поэтому ни щелей, ни наложений, ни «рваных» клеток
    const ex = (i: number) => Math.round((i / N - pan.x) * W * zoom);
    const ey = (i: number) => Math.round((i / N - pan.y) * W * zoom);

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#140D20';
    ctx.fillRect(0, 0, W, W);

    const startCol = Math.max(0, Math.floor(pan.x * N));
    const endCol = Math.min(N - 1, Math.ceil((pan.x + viewSpan) * N));
    const startRow = Math.max(0, Math.floor(pan.y * N));
    const endRow = Math.min(N - 1, Math.ceil((pan.y + viewSpan) * N));

    const showNumbers = cellCss >= 12;
    if (showNumbers) {
      const fs = Math.max(7 * k, Math.min(20 * k, cellPx * 0.5));
      ctx.font = `700 ${Math.round(fs)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }

    const hairline = Math.max(1, Math.round(k)); // 1 css px толщиной
    const drawCellGrid = showGrid && cellCss >= 6;

    // 1-й проход: заливка (закрашенные клетки без швов — как настоящая картинка)
    for (let r = startRow; r <= endRow; r++) {
      const y0 = ey(r);
      const ch = ey(r + 1) - y0;
      for (let c = startCol; c <= endCol; c++) {
        const idx = r * N + c;
        const x0 = ex(c);
        const cw = ex(c + 1) - x0;

        const pIdx = effectivePainted[idx];
        const tIdx = board.target[idx];
        const isPainted = pIdx >= 0 && pIdx < board.palette.length;

        if (isPainted) {
          ctx.fillStyle = board.palette[pIdx];
          ctx.fillRect(x0, y0, cw, ch);
        } else {
          const isHighlighted = tIdx === activeColorIdx;
          ctx.fillStyle = isHighlighted ? 'rgba(255, 213, 138, 0.24)' : 'rgba(255, 255, 255, 0.035)';
          ctx.fillRect(x0, y0, cw, ch);
        }
      }
    }

    // 2-й проход: сетка и цифры поверх (линии ровно по границам клеток, без размытия)
    if (drawCellGrid) {
      ctx.lineWidth = hairline;
      for (let r = startRow; r <= endRow; r++) {
        const y0 = ey(r);
        const ch = ey(r + 1) - y0;
        for (let c = startCol; c <= endCol; c++) {
          const idx = r * N + c;
          const x0 = ex(c);
          const cw = ex(c + 1) - x0;
          const pIdx = effectivePainted[idx];
          const isPainted = pIdx >= 0 && pIdx < board.palette.length;
          if (isPainted) {
            if (cellCss < 14) continue; // на закрашенных сетка только при хорошем приближении
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
          } else {
            ctx.strokeStyle =
              board.target[idx] === activeColorIdx ? 'rgba(255, 213, 138, 0.55)' : 'rgba(255, 255, 255, 0.10)';
          }
          const o = hairline / 2;
          ctx.strokeRect(x0 + o, y0 + o, Math.max(0, cw - hairline), Math.max(0, ch - hairline));
        }
      }
    }

    if (showNumbers) {
      for (let r = startRow; r <= endRow; r++) {
        const y0 = ey(r);
        const ch = ey(r + 1) - y0;
        for (let c = startCol; c <= endCol; c++) {
          const idx = r * N + c;
          const pIdx = effectivePainted[idx];
          if (pIdx >= 0 && pIdx < board.palette.length) continue;
          const tIdx = board.target[idx];
          const x0 = ex(c);
          const cw = ex(c + 1) - x0;
          ctx.fillStyle = tIdx === activeColorIdx ? '#FFD58A' : 'rgba(230, 216, 255, 0.62)';
          ctx.fillText(String(tIdx + 1), x0 + cw / 2, y0 + ch / 2 + k * 0.5);
        }
      }
    }

    // Рамка кисти под курсором (для мыши) — видно, что именно закрасится
    if (hover && tool !== 'pan') {
      const hr = tool === 'fill' ? 0 : brushRadius;
      const hx0 = ex(hover.col - hr);
      const hy0 = ey(hover.row - hr);
      const hx1 = ex(hover.col + hr + 1);
      const hy1 = ey(hover.row + hr + 1);
      ctx.lineWidth = Math.max(2, Math.round(1.6 * k));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeRect(hx0 + 1, hy0 + 1, hx1 - hx0 - 2, hy1 - hy0 - 2);
    }
  }, [mode, board, effectivePainted, activeColorIdx, zoom, pan, pxSize, showGrid, hover, tool, brushRadius]);

  // reload=false для мазков: на экране уже актуальная раскраска, повторно качать всю таблицу незачем
  const saveBoard = async (next: PixelBoard, reload = true) => {
    const { error } = await sb.from('settings').upsert({ key: 'pixel_art_board', value: serializeBoard(next) });
    if (error) showToast('Не сохранилось: ' + error.message);
    else if (reload) reloadCfg();
  };

  // Мгновенно отправляем накопленную раскраску в базу
  const flushNow = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const p = paintedRef.current;
    if (!p || !pendingRef.current) return;
    await saveBoard({ ...boardRef.current, painted: p }, false);
    if (paintedRef.current === p) pendingRef.current = false;
  };

  // Применить новую раскраску: сразу на экран, в базу — с небольшой задержкой (пока рука рисует)
  const commit = (next: number[]) => {
    paintedRef.current = next;
    pendingRef.current = true;
    setLocalPainted(next);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void flushNow();
    }, 1500);
  };

  const commitNow = (next: number[]) => {
    paintedRef.current = next;
    pendingRef.current = true;
    setLocalPainted(next);
    void flushNow();
  };

  const resetLocal = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    paintedRef.current = null;
    pendingRef.current = false;
    setLocalPainted(null);
  };

  const clientToCell = useCallback(
    (clientX: number, clientY: number, el: HTMLCanvasElement) => {
      const rect = el.getBoundingClientRect();
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;
      const bx = pan.x + nx / zoom;
      const by = pan.y + ny / zoom;
      const col = Math.floor(bx * board.size);
      const row = Math.floor(by * board.size);
      if (col < 0 || col >= board.size || row < 0 || row >= board.size) return null;
      return { row, col, idx: row * board.size + col };
    },
    [pan, zoom, board.size]
  );

  // Красит кистью клетки вокруг (row, col) прямо в массив next. Возвращает true, если что-то изменилось.
  const paintInto = (next: number[], row: number, col: number, colorIdx: number): boolean => {
    let changed = false;
    const N = board.size;
    for (let dr = -brushRadius; dr <= brushRadius; dr++) {
      for (let dc = -brushRadius; dc <= brushRadius; dc++) {
        const rr = row + dr;
        const cc = col + dc;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        const i = rr * N + cc;
        if (board.target[i] === colorIdx && next[i] !== colorIdx) {
          next[i] = colorIdx;
          changed = true;
        }
      }
    }
    return changed;
  };

  const getBase = () => paintedRef.current ?? board.painted;

  // Заливка: закрашивает всю связную область клеток того же номера
  const floodFillFrom = (startIdx: number) => {
    const N = board.size;
    const tgt = board.target;
    const color = tgt[startIdx];
    const next = [...getBase()];
    const seen = new Uint8Array(N * N);
    const stack = [startIdx];
    seen[startIdx] = 1;
    let changed = false;
    while (stack.length) {
      const i = stack.pop()!;
      if (next[i] !== color) {
        next[i] = color;
        changed = true;
      }
      const r = (i / N) | 0;
      const c = i % N;
      const push = (j: number) => {
        if (!seen[j] && tgt[j] === color) {
          seen[j] = 1;
          stack.push(j);
        }
      };
      if (r > 0) push(i - N);
      if (r < N - 1) push(i + N);
      if (c > 0) push(i - 1);
      if (c < N - 1) push(i + 1);
    }
    setActiveColorIdx(color);
    if (changed) commitNow(next);
  };

  const onBoardPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === 'pan' && zoom > 1) {
      panStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
      return;
    }

    const cell = clientToCell(e.clientX, e.clientY, e.currentTarget);
    if (!cell) return;

    if (tool === 'fill') {
      floodFillFrom(cell.idx);
      return;
    }

    swipingRef.current = true;
    const base = getBase();
    const targetColor = board.target[cell.idx];
    const isUnpainted = base[cell.idx] !== targetColor;
    // Тап по незакрашенной клетке сам выбирает её номер — удобно, не надо искать цвет в палитре
    const useColor = isUnpainted && targetColor !== activeColorIdx ? targetColor : activeColorIdx;
    if (useColor !== activeColorIdx) setActiveColorIdx(useColor);
    strokeColorRef.current = useColor;
    lastCellRef.current = { row: cell.row, col: cell.col };

    const next = [...base];
    if (paintInto(next, cell.row, cell.col, useColor)) commit(next);
  };

  const onBoardPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panStartRef.current && zoom > 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = ((e.clientX - panStartRef.current.x) / rect.width) / zoom;
      const dy = ((e.clientY - panStartRef.current.y) / rect.height) / zoom;
      const maxPan = 1 - 1 / zoom;
      setPan({
        x: Math.max(0, Math.min(maxPan, panStartRef.current.px - dx)),
        y: Math.max(0, Math.min(maxPan, panStartRef.current.py - dy)),
      });
      return;
    }

    const cell = clientToCell(e.clientX, e.clientY, e.currentTarget);

    if (e.pointerType === 'mouse' && tool !== 'pan') {
      setHover((h) => (cell ? (h && h.row === cell.row && h.col === cell.col ? h : { row: cell.row, col: cell.col }) : null));
    }

    if (!swipingRef.current) return;
    if (!cell) {
      lastCellRef.current = null;
      return;
    }

    const prev = lastCellRef.current ?? cell;
    const next = [...getBase()];
    let changed = false;
    for (const [r, c] of lineCells(prev.row, prev.col, cell.row, cell.col)) {
      if (paintInto(next, r, c, strokeColorRef.current)) changed = true;
    }
    lastCellRef.current = { row: cell.row, col: cell.col };
    if (changed) commit(next);
  };

  const onBoardPointerUp = () => {
    swipingRef.current = false;
    panStartRef.current = null;
    lastCellRef.current = null;
    void flushNow(); // отпустили палец — сразу сохраняем, не ждём таймер
  };

  const onBoardPointerLeave = () => {
    setHover(null);
  };

  const fillActiveColorAll = () => {
    const colorIdx = activeColorIdx < board.palette.length ? activeColorIdx : 0;
    const next = getBase().map((v, i) => (board.target[i] === colorIdx ? colorIdx : v));
    commitNow(next);
  };

  // ---------- Сохранение на устройство / «Поделиться» / Музей ----------
  const boardPngBlob = async () => {
    const b = boardRef.current;
    const c = renderBoardCanvas(b.size, b.palette, getBase(), exportScale(b.size));
    return canvasToBlob(c);
  };

  const saveBoardPng = async () => {
    const blob = await boardPngBlob();
    if (!blob) return showToast('Не получилось собрать картинку');
    downloadBlob(blob, `kartina-${board.size}x${board.size}.png`);
    showToast('Сохранено на устройство 💾');
  };

  const shareBoardPng = async () => {
    try {
      const blob = await boardPngBlob();
      if (!blob) return showToast('Не получилось собрать картинку');
      const ok = await shareBlob(blob, `kartina-${board.size}x${board.size}.png`, board.title);
      if (!ok) {
        downloadBlob(blob, `kartina-${board.size}x${board.size}.png`);
        showToast('Здесь нет меню «Поделиться» — файл сохранён на устройство');
      }
    } catch {
      showToast('Не удалось поделиться');
    }
  };

  const museum = useMemo<MuseumItem[]>(() => {
    const out: MuseumItem[] = [];
    for (const [k, v] of Object.entries(cfg as Record<string, string>)) {
      if (!k.startsWith('museum_')) continue;
      try {
        const o = JSON.parse(v);
        if (o && o.path) {
          out.push({
            key: k,
            id: String(o.id ?? k.slice(7)),
            title: o.title ?? 'Картина',
            size: Number(o.size) || 0,
            colors: Number(o.colors) || 0,
            path: o.path,
            by: o.by ?? '',
            at: o.at ?? '',
          });
        }
      } catch {}
    }
    return out.sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  }, [cfg]);

  // Подписанные ссылки на картинки музея (как у фото в альбоме)
  useEffect(() => {
    if (mode !== 'museum') return;
    const need = museum.map((m) => m.path).filter((p) => !urlCache.has(p));
    if (!need.length) return;
    let alive = true;
    (async () => {
      const { data } = await sb.storage.from('album').createSignedUrls(need, 86400);
      (data || []).forEach((x) => {
        if (x.path && x.signedUrl) urlCache.set(x.path, x.signedUrl);
      });
      if (alive) bumpUrls((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [mode, museum]);

  // Кладём готовую картину в музей: маленький PNG (1 пиксель = 1 клетка) в хранилище + крошечная запись в settings
  const saveToMuseum = async () => {
    if (museumBusy) return;
    setMuseumBusy(true);
    try {
      const b = boardRef.current;
      const blob = await canvasToBlob(renderBoardCanvas(b.size, b.palette, b.target, 1));
      if (!blob) throw new Error('png');
      const existing = museum.find((m) => m.title === b.title && m.size === b.size);
      const id = existing?.id ?? Date.now().toString(36);
      const path = existing?.path ?? `museum/${id}.png`;
      const up = await sb.storage.from('album').upload(path, blob, { contentType: 'image/png', upsert: true });
      if (up.error) throw up.error;
      const meta = { id, title: b.title, size: b.size, colors: b.palette.length, path, by: existing?.by ?? me, at: existing?.at ?? new Date().toISOString() };
      const { error } = await sb.from('settings').upsert({ key: `museum_${id}`, value: JSON.stringify(meta) });
      if (error) throw error;
      reloadCfg();
      showToast(existing ? 'Картина в музее обновлена 🖼️' : 'Картина в музее 🖼️');
    } catch (e: any) {
      showToast('Не вышло: ' + (e?.message || 'ошибка'));
    }
    setMuseumBusy(false);
  };

  // Из маленького PNG делаем большой чёткий (без сглаживания)
  const museumHiRes = async (m: MuseumItem) => {
    const { data, error } = await sb.storage.from('album').download(m.path);
    if (error || !data) throw error || new Error('download');
    const bmp = await createImageBitmap(data);
    const scale = exportScale(bmp.width);
    const c = document.createElement('canvas');
    c.width = bmp.width * scale;
    c.height = bmp.height * scale;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    return canvasToBlob(c);
  };

  const downloadMuseum = async (m: MuseumItem) => {
    try {
      const blob = await museumHiRes(m);
      if (!blob) throw new Error('png');
      downloadBlob(blob, `kartina-${m.id}.png`);
      showToast('Сохранено на устройство 💾');
    } catch {
      showToast('Не удалось сохранить');
    }
  };

  const shareMuseum = async (m: MuseumItem) => {
    try {
      const blob = await museumHiRes(m);
      if (!blob) throw new Error('png');
      const ok = await shareBlob(blob, `kartina-${m.id}.png`, m.title);
      if (!ok) {
        downloadBlob(blob, `kartina-${m.id}.png`);
        showToast('Здесь нет меню «Поделиться» — файл сохранён на устройство');
      }
    } catch {
      showToast('Не удалось поделиться');
    }
  };

  const deleteFromMuseum = async (m: MuseumItem) => {
    if (!window.confirm(`Убрать «${m.title}» из музея?`)) return;
    await sb.storage.from('album').remove([m.path]);
    const { error } = await sb.from('settings').delete().eq('key', m.key);
    if (error) return showToast('Не удалилось: ' + error.message);
    setMuseumSel(null);
    reloadCfg();
    showToast('Убрано из музея');
  };

  const startFromPhoto = async (p: Photo) => {
    if (!p.url || genBusy) return;
    setGenBusy(true);
    showToast(`Считаю ${gridRes}×${gridRes}… для больших сеток это пара секунд`);
    try {
      const { palette, target } = await pixelateImage(p.url, gridRes, colorsFor(gridRes), cropZoom, sharp);
      setActiveColorIdx(0);
      resetLocal();
      setZoom(1);
      await saveBoard({
        title: p.caption ? `📸 ${p.caption}` : `📸 Наше фото (${gridRes}×${gridRes})`,
        size: gridRes,
        palette,
        target,
        painted: Array(target.length).fill(-1),
        secret: secretMode,
      });
      showToast(`HD-картина ${gridRes}×${gridRes} готова! 🎨`);
    } catch {
      showToast('Не удалось превратить фото в пиксели');
    }
    setGenBusy(false);
  };

  const totalLeft = leftCounts.reduce((a, b) => a + b, 0);
  const solvedCount = board.target.length - totalLeft;
  const progressPct = Math.round((solvedCount / Math.max(1, board.target.length)) * 100);
  const activeLeftCount = leftCounts[activeColorIdx] ?? 0;

  useEffect(() => {
    const prev = prevProgressRef.current;
    if (prev >= 0 && prev < 100 && progressPct === 100) showToast('Готово! Какая красота ✨');
    prevProgressRef.current = progressPct;
  }, [progressPct]);

  // Свободный холст-каракуля
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [brushColor, setBrushColor] = useState(BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState(6);
  const [freeEraser, setFreeEraser] = useState(false);
  const [freeCanUndo, setFreeCanUndo] = useState(false);
  const freeHistoryRef = useRef<ImageData[]>([]);

  // Каракуля, режим 2: пиксель-арт «рисуй сам»
  const [doodleKind, setDoodleKind] = useState<'free' | 'pixel'>('pixel');
  const [padSize, setPadSize] = useState<PadSize>(16);
  const [padCells, setPadCells] = useState<(string | null)[]>(() => Array(16 * 16).fill(null));
  const [padColor, setPadColor] = useState(PIXEL_PALETTE[4]);
  const [padTool, setPadTool] = useState<'pencil' | 'eraser' | 'fill'>('pencil');
  const [padPx, setPadPx] = useState(720);
  const [padCanUndo, setPadCanUndo] = useState(false);
  const padCanvasRef = useRef<HTMLCanvasElement>(null);
  const padCellsRef = useRef<(string | null)[]>(Array(16 * 16).fill(null));
  const padHistoryRef = useRef<(string | null)[][]>([]);
  const padDrawingRef = useRef(false);
  const padLastRef = useRef<{ row: number; col: number } | null>(null);

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1A1128';
    ctx.fillRect(0, 0, c.width, c.height);
  };

  useEffect(() => {
    if (mode === 'doodle') clearCanvas();
  }, [mode]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * e.currentTarget.width,
      y: ((e.clientY - r.top) / r.height) * e.currentTarget.height,
    };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = e.currentTarget.getContext('2d')!;
    // снимок для кнопки «Отменить»
    freeHistoryRef.current.push(ctx.getImageData(0, 0, e.currentTarget.width, e.currentTarget.height));
    if (freeHistoryRef.current.length > 15) freeHistoryRef.current.shift();
    setFreeCanUndo(true);
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = freeEraser ? '#1A1128' : brushColor;
    ctx.lineWidth = brushSize * (e.currentTarget.width / 280); // размер в «единицах», не зависит от разрешения холста
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = e.currentTarget.getContext('2d')!;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const onUp = () => {
    drawingRef.current = false;
  };

  // ---------- Пиксель-арт «рисуй сам» ----------
  const setPad = (next: (string | null)[]) => {
    padCellsRef.current = next;
    setPadCells(next);
  };

  const padPushHistory = () => {
    padHistoryRef.current.push([...padCellsRef.current]);
    if (padHistoryRef.current.length > 40) padHistoryRef.current.shift();
    setPadCanUndo(true);
  };

  // если после касания ничего не изменилось — снимок в истории не нужен
  const padFinishStroke = () => {
    const top = padHistoryRef.current[padHistoryRef.current.length - 1];
    if (top && top.every((v, i) => v === padCellsRef.current[i])) padHistoryRef.current.pop();
    setPadCanUndo(padHistoryRef.current.length > 0);
  };

  const padUndo = () => {
    const prev = padHistoryRef.current.pop();
    if (prev) setPad(prev);
    setPadCanUndo(padHistoryRef.current.length > 0);
  };

  const padClear = () => {
    if (!padCellsRef.current.some(Boolean)) return;
    padPushHistory();
    setPad(Array(padSize * padSize).fill(null));
  };

  const changePadSize = (n: PadSize) => {
    if (n === padSize) return;
    if (padCellsRef.current.some(Boolean) && !window.confirm('Сменить сетку? Текущий рисунок очистится.')) return;
    padHistoryRef.current = [];
    setPadCanUndo(false);
    setPadSize(n);
    setPad(Array(n * n).fill(null));
  };

  const padCellAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * padSize);
    const row = Math.floor(((e.clientY - rect.top) / rect.height) * padSize);
    if (col < 0 || row < 0 || col >= padSize || row >= padSize) return null;
    return { row, col };
  };

  const padApply = (next: (string | null)[], row: number, col: number) => {
    const v = padTool === 'eraser' ? null : padColor;
    const i = row * padSize + col;
    if (next[i] === v) return false;
    next[i] = v;
    return true;
  };

  const padFloodFill = (start: number) => {
    const N = padSize;
    const cur = padCellsRef.current;
    const from = cur[start];
    if (from === padColor) return;
    const next = [...cur];
    const seen = new Uint8Array(N * N);
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      next[i] = padColor;
      const r = (i / N) | 0;
      const c = i % N;
      const push = (j: number) => {
        if (!seen[j] && cur[j] === from) {
          seen[j] = 1;
          stack.push(j);
        }
      };
      if (r > 0) push(i - N);
      if (r < N - 1) push(i + N);
      if (c > 0) push(i - 1);
      if (c < N - 1) push(i + 1);
    }
    setPad(next);
  };

  const onPadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const cell = padCellAt(e);
    if (!cell) return;
    padPushHistory();
    if (padTool === 'fill') {
      padFloodFill(cell.row * padSize + cell.col);
      padFinishStroke();
      return;
    }
    padDrawingRef.current = true;
    padLastRef.current = cell;
    const next = [...padCellsRef.current];
    if (padApply(next, cell.row, cell.col)) setPad(next);
  };

  const onPadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!padDrawingRef.current) return;
    const cell = padCellAt(e);
    if (!cell) {
      padLastRef.current = null;
      return;
    }
    const prev = padLastRef.current ?? cell;
    const next = [...padCellsRef.current];
    let changed = false;
    for (const [r, c] of lineCells(prev.row, prev.col, cell.row, cell.col)) {
      if (padApply(next, r, c)) changed = true;
    }
    padLastRef.current = cell;
    if (changed) setPad(next);
  };

  const onPadUp = () => {
    if (padDrawingRef.current) padFinishStroke();
    padDrawingRef.current = false;
    padLastRef.current = null;
  };

  // Подгоняем разрешение холста под экран (retina), чтобы клетки были резкими
  useEffect(() => {
    if (mode !== 'doodle') return;
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const update = () => {
      const w = canvas.getBoundingClientRect().width;
      if (!w) return;
      setPadPx(Math.max(240, Math.round(w * Math.min(window.devicePixelRatio || 1, 3))));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [mode]);

  useEffect(() => {
    if (mode !== 'doodle') return;
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== padPx || canvas.height !== padPx) {
      canvas.width = padPx;
      canvas.height = padPx;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const N = padSize;
    const k = canvas.clientWidth ? W / canvas.clientWidth : 1;
    const hair = Math.max(1, Math.round(k));
    const edge = (i: number) => Math.round((i * W) / N);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#1A1128';
    ctx.fillRect(0, 0, W, W);
    for (let r = 0; r < N; r++) {
      const y0 = edge(r);
      const h = edge(r + 1) - y0;
      for (let c = 0; c < N; c++) {
        const x0 = edge(c);
        const w = edge(c + 1) - x0;
        const v = padCells[r * N + c];
        if (v) {
          ctx.fillStyle = v;
          ctx.fillRect(x0, y0, w, h);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
        } else {
          ctx.fillStyle = (r + c) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.02)';
          ctx.fillRect(x0, y0, w, h);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        }
        ctx.lineWidth = hair;
        ctx.strokeRect(x0 + hair / 2, y0 + hair / 2, Math.max(0, w - hair), Math.max(0, h - hair));
      }
    }
  }, [mode, padCells, padSize, padPx]);

  // Готовая картинка пиксель-арта: клетка = квадрат scale×scale без сглаживания
  const renderPad = (scale: number) => {
    const N = padSize;
    const c = document.createElement('canvas');
    c.width = N * scale;
    c.height = N * scale;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#1A1128';
    ctx.fillRect(0, 0, c.width, c.height);
    padCellsRef.current.forEach((v, i) => {
      if (!v) return;
      ctx.fillStyle = v;
      ctx.fillRect((i % N) * scale, Math.floor(i / N) * scale, scale, scale);
    });
    return c;
  };

  const clearFree = () => {
    const c = canvasRef.current;
    if (!c) return;
    freeHistoryRef.current.push(c.getContext('2d')!.getImageData(0, 0, c.width, c.height));
    if (freeHistoryRef.current.length > 15) freeHistoryRef.current.shift();
    setFreeCanUndo(true);
    clearCanvas();
  };

  const undoFree = () => {
    const c = canvasRef.current;
    const prev = freeHistoryRef.current.pop();
    if (c && prev) c.getContext('2d')!.putImageData(prev, 0, 0);
    setFreeCanUndo(freeHistoryRef.current.length > 0);
  };

  const sendDoodleToHome = async () => {
    const kind = doodleKind;
    let canvas: HTMLCanvasElement;
    if (kind === 'pixel') {
      if (!padCellsRef.current.some(Boolean)) return showToast('Сначала нарисуй что-нибудь 🙂');
      canvas = renderPad(Math.max(8, Math.floor(360 / padSize)));
    } else {
      const c = canvasRef.current;
      if (!c) return;
      // на главной открытка небольшая — уменьшаем до 400 px
      canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 400;
      const sctx = canvas.getContext('2d')!;
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(c, 0, 0, 400, 400);
    }
    const mime = kind === 'pixel' ? 'image/png' : 'image/webp';
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), mime, 0.7));
    if (!blob) return showToast('Не получилось собрать картинку');

    const updatedAt = new Date().toISOString();
    const ext = blob.type === 'image/webp' ? 'webp' : 'png';
    const path = `doodle/latest.${ext}`;

    // Картинка уходит в Storage, а в таблице остаётся только путь — таблица остаётся лёгкой
    let payload: string;
    const up = await sb.storage.from('album').upload(path, blob, { contentType: blob.type, upsert: true, cacheControl: '60' });
    if (!up.error) {
      payload = JSON.stringify({ path, author: me, updatedAt, kind });
      void sb.storage.from('album').remove([ext === 'webp' ? 'doodle/latest.png' : 'doodle/latest.webp']);
    } else {
      // запасной путь, если загрузка в Storage не разрешена: как раньше, прямо в таблицу
      payload = JSON.stringify({ img: canvas.toDataURL(mime, 0.7), author: me, updatedAt, kind });
    }
    const { error } = await sb.from('settings').upsert({ key: 'doodle_card', value: payload });
    if (error) showToast('Не отправилось: ' + error.message);
    else showToast('Каракуля отправлена на главную 💌');
  };

  const saveDoodlePng = async () => {
    const c = doodleKind === 'pixel' ? renderPad(Math.max(8, Math.floor(1080 / padSize))) : canvasRef.current;
    const blob = c ? await canvasToBlob(c) : null;
    if (!blob) return showToast('Не получилось собрать картинку');
    downloadBlob(blob, doodleKind === 'pixel' ? `pixel-art-${padSize}x${padSize}.png` : 'karakula.png');
    showToast('Сохранено на устройство 💾');
  };

  return (
    <div className="grid gap-4">
      {toast && (
        <div className="rounded-2xl bg-plum px-4 py-2.5 text-center text-xs font-medium text-gold ring-1 ring-gold/30">
          {toast}
        </div>
      )}

      {/* Переключатель режимов */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          onClick={() => setMode('pixels')}
          className={`flex items-center gap-2 rounded-full px-4 py-2 ring-1 ring-white/15 transition ${
            mode === 'pixels' ? 'bg-lilac font-semibold text-ink' : 'text-lilac/80'
          }`}
        >
          <Grid3X3 size={16} />
          <span>По номерам (вдвоём)</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('doodle')}
          className={`flex items-center gap-2 rounded-full px-4 py-2 ring-1 ring-white/15 transition ${
            mode === 'doodle' ? 'bg-lilac font-semibold text-ink' : 'text-lilac/80'
          }`}
        >
          <Paintbrush size={16} />
          <span>Каракуля на главную</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('museum')}
          className={`flex items-center gap-2 rounded-full px-4 py-2 ring-1 ring-white/15 transition ${
            mode === 'museum' ? 'bg-lilac font-semibold text-ink' : 'text-lilac/80'
          }`}
        >
          <Landmark size={16} />
          <span>Музей{museum.length ? ` (${museum.length})` : ''}</span>
        </button>
      </div>

      {mode === 'pixels' ? (
        <>
          <section className={card + ' grid gap-3.5'}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate font-hand text-3xl text-gold">
                  {board.secret && progressPct < 85 ? '🕵️ Загаданное фото' : board.title}
                </h2>
                <p className="text-xs text-lilac/60">
                  Готово: {progressPct}% · {board.size}×{board.size} пикс.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {activeLeftCount > 0 && (
                  <button
                    type="button"
                    onClick={fillActiveColorAll}
                    title="Закрасить все клетки выбранного номера"
                    className="flex items-center gap-1 rounded-full bg-coral/20 px-2.5 py-1.5 text-xs font-semibold text-coral ring-1 ring-coral/40 hover:bg-coral/30"
                  >
                    <Wand2 size={13} />
                    <span>№{activeColorIdx + 1}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => commitNow(Array(board.target.length).fill(-1))}
                  title="Очистить клетки"
                  className="rounded-full p-2 text-lilac/70 ring-1 ring-white/15 hover:text-lilac"
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => commitNow([...board.target])}
                  title="Открыть полностью"
                  className="rounded-full px-3 py-1.5 text-xs text-gold ring-1 ring-gold/40 hover:bg-gold/10"
                >
                  Открыть
                </button>
              </div>
            </div>

            {/* Панель зума и размера кисти */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ink/50 px-3 py-2 text-xs ring-1 ring-white/10">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => changeZoom(-1)}
                  disabled={zoom === 1}
                  className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 disabled:opacity-35"
                  title="Отдалить"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="w-8 text-center font-semibold text-gold">{zoom}×</span>
                <button
                  type="button"
                  onClick={() => changeZoom(1)}
                  disabled={zoom === 8}
                  className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 disabled:opacity-35"
                  title="Приблизить цифры"
                >
                  <ZoomIn size={14} />
                </button>
                {zoom > 1 && (
                  <button
                    type="button"
                    onClick={() => setTool((t) => (t === 'pan' ? 'paint' : 'pan'))}
                    className={`ml-1 flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 transition ${
                      tool === 'pan' ? 'bg-gold text-ink font-semibold ring-gold' : 'text-lilac/80 ring-white/15'
                    }`}
                  >
                    <Hand size={12} />
                    <span>Двигать</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTool((t) => (t === 'fill' ? 'paint' : 'fill'))}
                  title="Залить область одним тапом"
                  className={`ml-1 flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 transition ${
                    tool === 'fill' ? 'bg-coral text-ink font-semibold ring-coral' : 'text-lilac/80 ring-white/15'
                  }`}
                >
                  <PaintBucket size={12} />
                  <span>Заливка</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  title="Показать/скрыть сетку"
                  className={`ml-1 flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 transition ${
                    showGrid ? 'bg-lilac/90 text-ink font-semibold ring-lilac' : 'text-lilac/80 ring-white/15'
                  }`}
                >
                  <Grid3X3 size={12} />
                  <span>Сетка</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-lilac/55">Кисть:</span>
                {BRUSHES.map(([rad, lbl]) => (
                  <button
                    key={rad}
                    type="button"
                    onClick={() => {
                      setBrushRadius(rad);
                      setTool('paint');
                    }}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                      brushRadius === rad && tool === 'paint'
                        ? 'bg-coral text-ink font-semibold'
                        : 'text-lilac/70 hover:text-lilac'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Палитра с номерами */}
            <div className="flex flex-wrap gap-1.5">
              {board.palette.map((hex, idx) => {
                const active = activeColorIdx === idx;
                const leftCount = leftCounts[idx] ?? 0;
                const light = isLightHex(hex);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveColorIdx(idx);
                      setTool((t) => (t === 'pan' ? 'paint' : t));
                    }}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition active:scale-95 ${
                      active ? 'scale-105 ring-2 ring-white shadow-md' : 'opacity-85 ring-1 ring-white/20'
                    } ${leftCount === 0 ? 'opacity-45' : ''}`}
                    style={{
                      backgroundColor: hex,
                      color: light ? '#1A1128' : '#FFFFFF',
                    }}
                  >
                    <span>№{idx + 1}</span>
                    <span className="opacity-80">({leftCount})</span>
                  </button>
                );
              })}
            </div>

            {/* HD Canvas сетка: разрешение подстраивается под экран (retina) */}
            <canvas
              ref={boardCanvasRef}
              onPointerDown={onBoardPointerDown}
              onPointerMove={onBoardPointerMove}
              onPointerUp={onBoardPointerUp}
              onPointerCancel={onBoardPointerUp}
              onPointerLeave={onBoardPointerLeave}
              style={{ touchAction: 'none', imageRendering: 'pixelated' }}
              className={`mx-auto aspect-square w-full max-w-[480px] rounded-2xl bg-[#140D20] ring-1 ring-white/15 select-none ${
                tool === 'pan' && zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
              }`}
            />

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              <button
                type="button"
                onClick={saveBoardPng}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-2 font-medium text-lilac ring-1 ring-white/15 hover:ring-gold"
              >
                <Download size={14} />
                <span>Сохранить</span>
              </button>
              <button
                type="button"
                onClick={shareBoardPng}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-2 font-medium text-lilac ring-1 ring-white/15 hover:ring-gold"
              >
                <Share2 size={14} />
                <span>Поделиться</span>
              </button>
              {progressPct === 100 && (
                <button
                  type="button"
                  disabled={museumBusy}
                  onClick={saveToMuseum}
                  className="flex items-center gap-1.5 rounded-full bg-gold px-3.5 py-2 font-semibold text-ink ring-1 ring-gold disabled:opacity-50"
                >
                  <Landmark size={14} />
                  <span>{museumBusy ? 'Кладу…' : 'В музей'}</span>
                </button>
              )}
            </div>
          </section>

          {/* Выбрать шаблон или фото из вашего альбома */}
          <section className={card + ' grid gap-3'}>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
              <Sparkles size={14} /> Милые шаблоны
            </p>
            <div className="flex flex-wrap gap-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveColorIdx(1);
                    resetLocal();
                    setZoom(1);
                    void saveBoard(buildFromTemplate(t));
                  }}
                  className="rounded-full bg-ink/60 px-3.5 py-2 text-xs font-medium text-lilac ring-1 ring-white/15 transition hover:ring-coral"
                >
                  {t.emoji} {t.label}
                </button>
              ))}
            </div>

            {photos.length > 0 && (
              <>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-coral">
                    <ImageIcon size={14} /> Сделать из нашего фото
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Кроп-приближение кадра перед конвертацией */}
                    <div className="flex rounded-full bg-ink/65 p-0.5 text-[11px] ring-1 ring-white/15" title="Приближение центра фото">
                      {([
                        [1, 'Весь'],
                        [1.35, 'Крупнее'],
                        [1.75, 'Портрет'],
                      ] as const).map(([zVal, zLbl]) => (
                        <button
                          key={zVal}
                          type="button"
                          onClick={() => setCropZoom(zVal)}
                          className={`rounded-full px-2 py-0.5 font-medium transition ${
                            cropZoom === zVal ? 'bg-gold text-ink font-semibold' : 'text-lilac/70'
                          }`}
                        >
                          {zLbl}
                        </button>
                      ))}
                    </div>

                    <div className="flex rounded-full bg-ink/65 p-0.5 text-[11px] ring-1 ring-white/15" title="Резкость при превращении фото">
                      {([
                        ['soft', 'Мягко'],
                        ['crisp', 'Чётко'],
                        ['max', 'Макс'],
                      ] as const).map(([lv, lbl]) => (
                        <button
                          key={lv}
                          type="button"
                          onClick={() => setSharp(lv)}
                          className={`rounded-full px-2 py-0.5 font-medium transition ${
                            sharp === lv ? 'bg-coral text-ink font-semibold' : 'text-lilac/70'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    <div className="flex rounded-full bg-ink/65 p-0.5 text-[11px] ring-1 ring-white/15">
                      {GRID_SIZES.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setGridRes(sz)}
                          className={`rounded-full px-2 py-0.5 font-medium transition ${
                            gridRes === sz ? 'bg-lilac text-ink font-semibold' : 'text-lilac/70'
                          }`}
                        >
                          {sz}×{sz}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSecretMode((s) => !s)}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ring-1 transition ${
                        secretMode ? 'bg-coral text-ink font-semibold ring-coral' : 'text-lilac/70 ring-white/15'
                      }`}
                    >
                      {secretMode ? <EyeOff size={12} /> : <Eye size={12} />}
                      <span>{secretMode ? 'Угадайка' : 'Открыто'}</span>
                    </button>
                  </div>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {photos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={genBusy || !p.url}
                      onClick={() => startFromPhoto(p)}
                      className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-ink ring-1 ring-white/15 transition hover:ring-gold disabled:opacity-40"
                    >
                      {p.url && <img src={p.url} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      ) : mode === 'museum' ? (
        <>
          <section className={card + ' grid gap-3.5'}>
            <div>
              <h2 className="font-hand text-3xl text-gold">Наш музей</h2>
              <p className="text-xs text-lilac/60">
                Все готовые картины по номерам. Нажми на картину — откроется крупно, оттуда можно сохранить или поделиться.
              </p>
            </div>
            {museum.length === 0 ? (
              <p className="rounded-2xl bg-ink/50 px-4 py-6 text-center text-sm text-lilac/70 ring-1 ring-white/10">
                Пока пусто. Дорисуйте картину до 100% и нажмите «В музей» 🖼️
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {museum.map((m) => {
                  const url = urlCache.get(m.path);
                  return (
                    <button key={m.key} type="button" onClick={() => setMuseumSel(m)} className="group grid gap-1.5 text-left">
                      <div className="aspect-square overflow-hidden rounded-2xl bg-ink ring-1 ring-white/15 transition group-hover:ring-gold">
                        {url && (
                          <img src={url} alt={m.title} style={{ imageRendering: 'pixelated' }} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <span className="truncate text-xs font-medium text-lilac">{m.title}</span>
                      <span className="text-[11px] text-lilac/50">
                        {m.size}×{m.size} · {fmtDate(m.at)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {museumSel && (
            <div
              className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4"
              onClick={() => setMuseumSel(null)}
            >
              <div
                className="grid max-h-full w-full max-w-[560px] gap-3 overflow-y-auto rounded-3xl bg-plum p-4 ring-1 ring-white/15"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-hand text-2xl text-gold">{museumSel.title}</h3>
                    <p className="text-xs text-lilac/60">
                      {museumSel.size}×{museumSel.size} · {museumSel.colors} цв. · {fmtDate(museumSel.at)}
                      {museumSel.by ? ` · ${museumSel.by}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMuseumSel(null)}
                    className="rounded-full p-2 text-lilac/70 ring-1 ring-white/15 hover:text-lilac"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="mx-auto aspect-square w-full overflow-hidden rounded-2xl bg-ink ring-1 ring-white/15">
                  {urlCache.get(museumSel.path) && (
                    <img
                      src={urlCache.get(museumSel.path)}
                      alt={museumSel.title}
                      style={{ imageRendering: 'pixelated' }}
                      className="h-full w-full object-contain"
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => downloadMuseum(museumSel)}
                    className="flex items-center gap-1.5 rounded-full bg-lilac px-3.5 py-2 font-semibold text-ink"
                  >
                    <Download size={14} />
                    <span>Сохранить</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => shareMuseum(museumSel)}
                    className="flex items-center gap-1.5 rounded-full px-3.5 py-2 font-medium text-lilac ring-1 ring-white/20 hover:ring-gold"
                  >
                    <Share2 size={14} />
                    <span>Поделиться</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFromMuseum(museumSel)}
                    className="flex items-center gap-1.5 rounded-full px-3.5 py-2 font-medium text-coral ring-1 ring-coral/40 hover:bg-coral/10"
                  >
                    <Trash2 size={14} />
                    <span>Убрать</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <section className={card + ' grid gap-3.5'}>
          <div>
            <h2 className="font-hand text-3xl text-coral">Оставь каракулю</h2>
            <p className="text-xs text-lilac/60">Появится открыткой на главном экране у вас обоих</p>
          </div>

          {/* Два режима */}
          <div className="flex w-fit rounded-full bg-ink/65 p-0.5 text-xs ring-1 ring-white/15">
            <button
              type="button"
              onClick={() => setDoodleKind('pixel')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                doodleKind === 'pixel' ? 'bg-lilac text-ink font-semibold' : 'text-lilac/70'
              }`}
            >
              <Grid3X3 size={13} />
              <span>Пиксель-арт</span>
            </button>
            <button
              type="button"
              onClick={() => setDoodleKind('free')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                doodleKind === 'free' ? 'bg-lilac text-ink font-semibold' : 'text-lilac/70'
              }`}
            >
              <Paintbrush size={13} />
              <span>Свободно</span>
            </button>
          </div>

          {/* --- Пиксель-арт: рисуешь сам по клеткам --- */}
          <div className={doodleKind === 'pixel' ? 'grid gap-3' : 'hidden'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full bg-ink/65 p-0.5 text-[11px] ring-1 ring-white/15" title="Размер сетки">
                {PAD_SIZES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => changePadSize(n)}
                    className={`rounded-full px-2 py-0.5 font-medium transition ${
                      padSize === n ? 'bg-gold text-ink font-semibold' : 'text-lilac/70'
                    }`}
                  >
                    {n}×{n}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 text-xs">
                {([
                  ['pencil', 'Карандаш', Paintbrush],
                  ['eraser', 'Ластик', Eraser],
                  ['fill', 'Заливка', PaintBucket],
                ] as const).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPadTool(id)}
                    title={label}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium ring-1 transition ${
                      padTool === id ? 'bg-coral text-ink font-semibold ring-coral' : 'text-lilac/80 ring-white/15'
                    }`}
                  >
                    <Icon size={13} />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={padUndo}
                  disabled={!padCanUndo}
                  title="Отменить"
                  className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 disabled:opacity-35"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  onClick={padClear}
                  title="Очистить"
                  className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 hover:text-coral"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <canvas
              ref={padCanvasRef}
              onPointerDown={onPadDown}
              onPointerMove={onPadMove}
              onPointerUp={onPadUp}
              onPointerCancel={onPadUp}
              style={{ touchAction: 'none', imageRendering: 'pixelated' }}
              className="mx-auto aspect-square w-full max-w-[400px] cursor-crosshair select-none rounded-2xl bg-[#1A1128] ring-2 ring-white/15"
            />

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {PIXEL_PALETTE.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    setPadColor(col);
                    setPadTool((t) => (t === 'eraser' ? 'pencil' : t));
                  }}
                  style={{ backgroundColor: col }}
                  className={`h-7 w-7 rounded-lg transition ${
                    padColor === col && padTool !== 'eraser' ? 'scale-110 ring-2 ring-white' : 'ring-1 ring-white/25'
                  }`}
                />
              ))}
              <label className="ml-1 grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-lg ring-1 ring-white/25" title="Свой цвет">
                <input
                  type="color"
                  value={padColor}
                  onChange={(e) => {
                    setPadColor(e.target.value);
                    setPadTool((t) => (t === 'eraser' ? 'pencil' : t));
                  }}
                  className="h-10 w-10 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>

          {/* --- Свободное рисование --- */}
          <div className={doodleKind === 'free' ? 'grid gap-3' : 'hidden'}>
            <div className="flex items-center justify-end gap-1 text-xs">
              <button
                type="button"
                onClick={() => setFreeEraser(false)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium ring-1 transition ${
                  !freeEraser ? 'bg-coral text-ink font-semibold ring-coral' : 'text-lilac/80 ring-white/15'
                }`}
              >
                <Paintbrush size={13} />
                <span>Кисть</span>
              </button>
              <button
                type="button"
                onClick={() => setFreeEraser(true)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium ring-1 transition ${
                  freeEraser ? 'bg-coral text-ink font-semibold ring-coral' : 'text-lilac/80 ring-white/15'
                }`}
              >
                <Eraser size={13} />
                <span>Ластик</span>
              </button>
              <button
                type="button"
                onClick={undoFree}
                disabled={!freeCanUndo}
                title="Отменить"
                className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 disabled:opacity-35"
              >
                <RotateCcw size={14} />
              </button>
              <button
                type="button"
                onClick={clearFree}
                title="Очистить всё"
                className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 hover:text-coral"
              >
                <Trash2 size={14} />
              </button>
            </div>

            <canvas
              ref={canvasRef}
              width={560}
              height={560}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              style={{ touchAction: 'none' }}
              className="mx-auto aspect-square w-full max-w-[400px] cursor-crosshair rounded-3xl bg-[#1A1128] ring-2 ring-white/15"
            />

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {PIXEL_PALETTE.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    setBrushColor(col);
                    setFreeEraser(false);
                  }}
                  style={{ backgroundColor: col }}
                  className={`h-8 w-8 rounded-full transition ${
                    brushColor === col && !freeEraser ? 'scale-110 ring-2 ring-white' : 'ring-1 ring-white/25'
                  }`}
                />
              ))}
              <label className="ml-1 grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full ring-1 ring-white/25" title="Свой цвет">
                <input
                  type="color"
                  value={brushColor}
                  onChange={(e) => {
                    setBrushColor(e.target.value);
                    setFreeEraser(false);
                  }}
                  className="h-11 w-11 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-ink/50 px-3 py-2 ring-1 ring-white/10">
              <span className="text-[11px] text-lilac/60">Размер</span>
              <input
                type="range"
                min={1}
                max={40}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="flex-1 accent-[#FF7A93]"
              />
              <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#1A1128] ring-1 ring-white/10">
                <span
                  className="rounded-full"
                  style={{
                    width: Math.max(2, brushSize * 1.1),
                    height: Math.max(2, brushSize * 1.1),
                    backgroundColor: freeEraser ? '#475569' : brushColor,
                  }}
                />
              </span>
              <span className="w-5 text-right text-xs font-semibold text-gold">{brushSize}</span>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
            <button
              type="button"
              onClick={saveDoodlePng}
              className="flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-lilac ring-1 ring-white/20 hover:ring-gold"
            >
              <Download size={16} />
              <span>Сохранить</span>
            </button>
            <button type="button" onClick={sendDoodleToHome} className={btn + ' flex items-center justify-center gap-2'}>
              <Send size={16} />
              <span>Отправить на главную</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}