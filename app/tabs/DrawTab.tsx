import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Grid3X3,
  Hand,
  Image as ImageIcon,
  Landmark,
  PaintBucket,
  Paintbrush,
  Pipette,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Upload,
  User,
  Users,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { PageGuide } from './PageGuide';
import { roomSocket, useLive } from '../shared/hooks';
import { type Photo } from '../shared/types';
import { btn, card } from '../shared/ui';
import { urlCache } from '../shared/utils';
import { downloadMedia, removeMedia, resolveUrls, signUrl, uploadMedia } from '../../lib/mediaStorage';
import { askConfirm } from '../components/Feedback';

type PixelBoard = {
  id: string;
  title: string;
  size: number;
  palette: string[];
  target: number[];
  painted: number[];
  secret?: boolean;
};

type DraftMeta = {
  id: string;
  title: string;
  size: number;
  pct: number;
  at: string;
  secret: boolean;
};

const ZOOMS = [1, 1.5, 2, 3, 4, 6, 8] as const;

const GRID_SIZES = [18, 48, 64, 128, 180, 220, 280, 360] as const;
type GridRes = (typeof GRID_SIZES)[number];

const MAX_DRAFTS = 8;
const AUTO_FINISH_LIMIT = 15;

const colorsFor = (size: number) => (size <= 18 ? 10 : size <= 48 ? 20 : size <= 64 ? 24 : 32);

const BRUSHES: [number, string][] = [
  [0, '1×1'],
  [1, '3×3'],
  [2, '5×5'],
  [3, '7×7'],
  [5, '11×11'],
];

const PAD_SIZES = [8, 10, 12, 16, 18, 24, 32, 48, 64] as const;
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
    id: `tpl_${t.id}`,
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
  bid: string;
  title: string;
  size: number;
  colors: number;
  path: string;
  by: string;
  at: string;
};

type SavedDoodle = {
  img?: string;
  path?: string;
  author?: string;
  updatedAt?: string;
  kind?: 'free' | 'pixel';
  padSize?: number;
  pal?: string[];
  cells?: string;
};

function parseSavedDoodle(raw?: string): SavedDoodle | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    return o && (typeof o.path === 'string' || typeof o.img === 'string') ? o : null;
  } catch {
    return null;
  }
}

function sampleSourceToPad(source: CanvasImageSource, w: number, h: number, size: number): (string | null)[] {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d')!;
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const out: (string | null)[] = Array(size * size).fill(null);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const x = Math.min(w - 1, Math.floor(((c + 0.5) / size) * w));
      const y = Math.min(h - 1, Math.floor(((r + 0.5) / size) * h));
      const i = (y * w + x) * 4;
      const red = data[i];
      const green = data[i + 1];
      const blue = data[i + 2];
      const alpha = data[i + 3];
      if (alpha < 40) continue;
      if (Math.abs(red - 0x1a) <= 14 && Math.abs(green - 0x11) <= 14 && Math.abs(blue - 0x28) <= 14) {
        continue;
      }
      out[r * size + c] = `#${[red, green, blue].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    }
  }
  return out;
}

const CELL_ALPHA = '0123456789abcdefghijklmnopqrstuvwxyz';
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

function encodePadCells(cells: (string | null)[]) {
  const pal = Array.from(new Set(cells.filter((c): c is string => Boolean(c))));
  const indices = cells.map((c) => (c ? pal.indexOf(c) : -1));
  return { pal, cells: encodeCells(indices) };
}

function decodePadCells(pal: string[], encoded: string, size: number): (string | null)[] {
  const idx = decodeCells(encoded);
  const total = size * size;
  const out: (string | null)[] = Array(total).fill(null);
  for (let i = 0; i < Math.min(total, idx.length); i++) {
    const k = idx[i];
    if (k >= 0 && k < pal.length) out[i] = pal[k];
  }
  return out;
}

function mergePadThreeWay(
  base: (string | null)[] | null,
  local: (string | null)[],
  remote: (string | null)[]
): (string | null)[] {
  if (remote.length !== local.length) return local;
  if (!base || base.length !== local.length) {
    return local.map((v, i) => v ?? remote[i]);
  }
  return local.map((v, i) => (v === base[i] && remote[i] !== base[i] ? remote[i] : v));
}

function packDone(painted: number[], target: number[]): string {
  const bytes = new Uint8Array((target.length + 7) >> 3);
  for (let i = 0; i < target.length; i++) {
    if (target[i] >= 0 && painted[i] === target[i]) bytes[i >> 3] |= 1 << (i & 7);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192) as unknown as number[]);
  }
  return btoa(bin);
}

function unpackDone(b64: string, target: number[]): number[] {
  const out: number[] = new Array(target.length).fill(-1);
  let bin = '';
  try {
    bin = atob(b64);
  } catch {
    return out;
  }
  for (let i = 0; i < target.length; i++) {
    const byte = bin.charCodeAt(i >> 3);
    if (byte && (byte >> (i & 7)) & 1) out[i] = target[i];
  }
  return out;
}

function calcPct(target: number[], painted: number[]) {
  let total = 0;
  let done = 0;
  for (let i = 0; i < target.length; i++) {
    if (target[i] < 0) continue;
    total++;
    if (painted[i] === target[i]) done++;
  }
  return total ? Math.round((done / total) * 100) : 0;
}

function hashBoard(target: number[], size: number) {
  let h = 5381;
  for (let i = 0; i < target.length; i++) h = ((h * 33) ^ (target[i] + 2)) >>> 0;
  return `${h.toString(36)}${size}`;
}

function normalizeBoard(o: any): PixelBoard | null {
  if (!o || !Array.isArray(o.palette)) return null;
  let target: number[];
  let painted: number[] | null = null;
  if (typeof o.t === 'string') {
    target = decodeCells(o.t);
    if (typeof o.d === 'string') painted = unpackDone(o.d, target);
    else if (typeof o.p === 'string') painted = decodeCells(o.p);
  } else if (Array.isArray(o.target) && Array.isArray(o.painted)) {
    target = o.target;
    painted = o.painted;
  } else {
    return null;
  }
  if (!painted || painted.length !== target.length) painted = Array(target.length).fill(-1);
  const size = o.size ?? Math.round(Math.sqrt(target.length));
  return {
    id: typeof o.id === 'string' && o.id ? o.id : `lg_${hashBoard(target, size)}`,
    title: o.title ?? '',
    size,
    palette: o.palette,
    target,
    painted,
    secret: !!o.secret,
  };
}

function serializeBoard(b: PixelBoard, painted?: number[]): string {
  const base: Record<string, unknown> = {
    v: 3,
    id: b.id,
    title: b.title,
    size: b.size,
    palette: b.palette,
    secret: !!b.secret,
    t: encodeCells(b.target),
  };
  if (painted) base.d = packDone(painted, b.target);
  return JSON.stringify(base);
}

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
  let objUrl = '';
  try {
    const r = await fetch(url, { mode: 'cors', cache: 'reload' });
    if (!r.ok) throw new Error('fetch ' + r.status);
    objUrl = URL.createObjectURL(await r.blob());
  } catch {
    throw new Error('load');
  }
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('load'));
    img.src = objUrl;
  });
  URL.revokeObjectURL(objUrl);

  await new Promise<void>((r) => setTimeout(r, 0));

  const baseSide = Math.min(img.width, img.height);
  const cropSide = baseSide / Math.max(1, cropZoom);
  const sx = (img.width - cropSide) / 2;
  const sy = Math.max(0, (img.height - cropSide) * 0.44);

  const small = downsampleProgressive(img, sx, sy, cropSide, size);
  const raw = small.getContext('2d')!.getImageData(0, 0, size, size).data;
  const total = size * size;
  const rgb = new Float32Array(total * 3);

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
    for (let ch = 0; ch < 3; ch++) {
      let v = (rgb[i * 3 + ch] - lo) * scale;
      v = Math.max(0, Math.min(255, v));
      v = 255 * Math.pow(v / 255, 0.86);
      rgb[i * 3 + ch] = v;
    }
    const avg = (rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3;
    for (let ch = 0; ch < 3; ch++) {
      const sat = avg + (rgb[i * 3 + ch] - avg) * 1.22;
      rgb[i * 3 + ch] = Math.max(0, Math.min(255, sat));
    }
  }

  const tiny = size <= 24;
  const [shA, shB] = sharp === 'soft' ? [0.2, 0.45] : sharp === 'max' ? [0.45, 1.3] : [0.32, 0.8];
  sharpenBuffer(rgb, size, size, tiny ? shA * 0.65 : shA);
  microContrast(rgb, size, size, tiny ? shB * 0.4 : shB);

  const lab = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) rgbToLab(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], lab, i * 3);

  const WL = 1.25;
  const cap = Math.max(2, maxColors);
  const cen = new Float32Array(cap * 3);
  let K = 0;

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
    if (farD <= 2) break;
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
    const { data } = await sb
      .from('settings')
      .select('key, value')
      .or('key.eq.doodle_card,key.eq.doodle_shared,key.like.doodle_user:*,key.like.museum_*,key.like.pixel_dm_*');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);

  const [boardRaw, reloadBoard] = useLive('pixel_board', async () => {
    const { data } = await sb.from('settings').select('value').eq('key', 'pixel_art_board').maybeSingle();
    return (data?.value as string) || '';
  }, '' as string);

  const [progRaw, reloadProg] = useLive('pixel_progress', async () => {
    const { data } = await sb.from('settings').select('value').eq('key', 'pixel_art_progress').maybeSingle();
    return (data?.value as string) || '';
  }, '' as string);

  const [photos] = useLive<Photo[]>('photos', async () => {
    const { data } = await sb.from('photos').select('*').eq('kind', 'image').order('created_at', { ascending: false }).limit(24);
    const rows = (data || []) as Photo[];
    const need = rows.filter((r) => !urlCache.has(r.path)).map((r) => r.path);
    if (need.length) await resolveUrls(need).catch(() => {});
    rows.forEach((r) => { r.url = urlCache.get(r.path); });
    return rows;
  }, []);

  const [mode, setMode] = useState<'pixels' | 'doodle' | 'museum'>('pixels');
  const [activeColorIdx, setActiveColorIdx] = useState(0);
  const [gridRes, setGridRes] = useState<GridRes>(220);
  const [cropZoom, setCropZoom] = useState<1 | 1.35 | 1.75>(1);
  const [secretMode, setSecretMode] = useState(false);
  const [sharp, setSharp] = useState<SharpLevel>('crisp');
  const [museumSel, setMuseumSel] = useState<MuseumItem | null>(null);
  const [museumBusy, setMuseumBusy] = useState(false);
  const [, bumpUrls] = useState(0);
  const [genBusy, setGenBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [confirmHeaderAction, setConfirmHeaderAction] = useState<'reset' | 'reveal' | null>(null);
  const customPhotoInputRef = useRef<HTMLInputElement>(null);

  const [timelapseActive, setTimelapseActive] = useState(false);
  const [timelapsePct, setTimelapsePct] = useState(0);
  const timelapseCanvasRef = useRef<HTMLCanvasElement>(null);
  const timelapseRafRef = useRef<number | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tool, setTool] = useState<'paint' | 'pan' | 'fill'>('paint');
  const [brushRadius, setBrushRadius] = useState<number>(1);
  const [showGrid, setShowGrid] = useState(true);
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const [locateHighlight, setLocateHighlight] = useState<{ row: number; col: number } | null>(null);
  const [pxSize, setPxSize] = useState(800);

  const boardCanvasRef = useRef<HTMLCanvasElement>(null);
  const [localPainted, setLocalPainted] = useState<number[] | null>(null);
  const paintedRef = useRef<number[] | null>(null);
  const pendingRef = useRef(false);
  const replaceRef = useRef(false);
  const strokeColorRef = useRef(0);
  const lastCellRef = useRef<{ row: number; col: number } | null>(null);
  const swipingRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const activePointersRef = useRef(new Map< number, { x: number; y: number } >());
  const pinchRef = useRef<{
    dist: number;
    nx: number;
    ny: number;
    zoom: number;
    pan: { x: number; y: number };
  } | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;

  const showToast = (m: string) => {
    setToast(m);
    setTimeout(() => setToast((c) => (c === m ? '' : c)), 2800);
  };

  useEffect(() => {
    if (!confirmHeaderAction) return;
    const t = setTimeout(() => setConfirmHeaderAction(null), 3000);
    return () => clearTimeout(t);
  }, [confirmHeaderAction]);

  useEffect(() => {
    if (!locateHighlight) return;
    const t = setTimeout(() => setLocateHighlight(null), 1600);
    return () => clearTimeout(t);
  }, [locateHighlight]);

  const board = useMemo<PixelBoard>(() => {
    try {
      const nb = normalizeBoard(JSON.parse(boardRaw || ''));
      if (nb) return nb;
    } catch {}
    return buildFromTemplate(TEMPLATES[0]);
  }, [boardRaw]);

  const boardRef = useRef(board);
  boardRef.current = board;

  const remotePainted = useMemo<number[]>(() => {
    try {
      const o = JSON.parse(progRaw || '');
      if (o && o.id === board.id && typeof o.d === 'string') return unpackDone(o.d, board.target);
    } catch {}
    return board.painted;
  }, [progRaw, board]);

  useEffect(() => {
    try {
      const o = JSON.parse(progRaw || '');
      if (o && typeof o.id === 'string' && o.id !== boardRef.current.id) void reloadBoard();
    } catch {}
  }, [progRaw]); // eslint-disable-line

  useEffect(() => {
    if (!swipingRef.current && !pendingRef.current) {
      paintedRef.current = null;
      setLocalPainted(null);
    }
  }, [boardRaw, progRaw]);

  useEffect(() => {
    if (zoom <= 1) {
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

  const effectivePainted = localPainted ?? remotePainted;

  const changeZoom = (dir: 1 | -1) => {
    let idx = 0;
    for (let i = 0; i < ZOOMS.length; i++) {
      if (ZOOMS[i] <= zoom + 0.01) idx = i;
    }
    const nz = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, idx + dir))];
    if (Math.abs(nz - zoom) < 0.01) return;
    const cx = pan.x + 0.5 / zoom;
    const cy = pan.y + 0.5 / zoom;
    const maxPan = 1 - 1 / nz;
    setPan({
      x: Math.max(0, Math.min(maxPan, cx - 0.5 / nz)),
      y: Math.max(0, Math.min(maxPan, cy - 0.5 / nz)),
    });
    setZoom(nz);
  };

  const leftCounts = useMemo(() => {
    const arr: number[] = new Array(board.palette.length).fill(0);
    for (let i = 0; i < board.target.length; i++) {
      const t = board.target[i];
      if (t >= 0 && t < arr.length && effectivePainted[i] !== t) arr[t]++;
    }
    return arr;
  }, [board, effectivePainted]);

  const sortedPaletteIndices = useMemo(() => {
    const unfinished: number[] = [];
    const finished: number[] = [];
    for (let i = 0; i < board.palette.length; i++) {
      if ((leftCounts[i] ?? 0) > 0) unfinished.push(i);
      else finished.push(i);
    }
    return [...unfinished, ...finished];
  }, [board.palette.length, leftCounts]);

  // Автопереход на следующий незакрашенный цвет, когда текущий полностью готов
  useEffect(() => {
    if (leftCounts.length === 0) return;
    if ((leftCounts[activeColorIdx] ?? 0) > 0) return;
    const nextIdx =
      leftCounts.findIndex((c, i) => i > activeColorIdx && c > 0) !== -1
        ? leftCounts.findIndex((c, i) => i > activeColorIdx && c > 0)
        : leftCounts.findIndex((c) => c > 0);
    if (nextIdx !== -1 && nextIdx !== activeColorIdx) {
      setActiveColorIdx(nextIdx);
    }
  }, [leftCounts, activeColorIdx]);

  const locateNextCell = (colorIdx: number) => {
    const N = board.size;
    const cx = (pan.x + 0.5 / zoom) * N;
    const cy = (pan.y + 0.5 / zoom) * N;
    let bestRow = -1;
    let bestCol = -1;
    let bestDist = Infinity;

    for (let i = 0; i < board.target.length; i++) {
      if (board.target[i] !== colorIdx || effectivePainted[i] === colorIdx) continue;
      const r = (i / N) | 0;
      const c = i % N;
      const d = (r + 0.5 - cy) ** 2 + (c + 0.5 - cx) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestRow = r;
        bestCol = c;
      }
    }

    if (bestRow < 0) return;
    const targetZoom = Math.max(zoom, N >= 128 ? 6 : N >= 48 ? 4 : 3);
    const maxPan = 1 - 1 / targetZoom;
    setZoom(targetZoom);
    setPan({
      x: Math.max(0, Math.min(maxPan, (bestCol + 0.5) / N - 0.5 / targetZoom)),
      y: Math.max(0, Math.min(maxPan, (bestRow + 0.5) / N - 0.5 / targetZoom)),
    });
    setLocateHighlight({ row: bestRow, col: bestCol });
  };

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
    const k = canvas.clientWidth ? W / canvas.clientWidth : 1;
    const cellPx = (W * zoom) / N;
    const cellCss = cellPx / k;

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

    const hairline = Math.max(1, Math.round(k));
    const drawCellGrid = showGrid && cellCss >= 6;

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
            if (cellCss < 14) continue;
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

    if (locateHighlight) {
      const lx0 = ex(locateHighlight.col);
      const ly0 = ey(locateHighlight.row);
      const lx1 = ex(locateHighlight.col + 1);
      const ly1 = ey(locateHighlight.row + 1);
      const pad = Math.max(4, Math.round(4 * k));
      ctx.lineWidth = Math.max(3, Math.round(2.5 * k));
      ctx.strokeStyle = '#FFD58A';
      ctx.strokeRect(lx0 - pad, ly0 - pad, lx1 - lx0 + pad * 2, ly1 - ly0 + pad * 2);
    }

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
  }, [mode, board, effectivePainted, activeColorIdx, zoom, pan, pxSize, showGrid, hover, locateHighlight, tool, brushRadius]);

  const saveProgress = async (b: PixelBoard, painted: number[], merge = true) => {
    let out = painted;
    if (merge) {
      try {
        const { data } = await sb.from('settings').select('value').eq('key', 'pixel_art_progress').maybeSingle();
        const o = JSON.parse((data?.value as string) || '');
        if (o && o.id === b.id && typeof o.d === 'string') {
          const remote = unpackDone(o.d, b.target);
          out = painted.map((v, i) => (v >= 0 ? v : remote[i]));
        }
      } catch {}
    }
    const { error } = await sb
      .from('settings')
      .upsert({ key: 'pixel_art_progress', value: JSON.stringify({ id: b.id, d: packDone(out, b.target) }) });
    if (error) showToast('Не сохранилось: ' + error.message);
    else roomSocket.broadcastSync('pixel_progress');
  };

  const flushNow = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const p = paintedRef.current;
    if (!p || !pendingRef.current) return;
    const replace = replaceRef.current;
    await saveProgress(boardRef.current, p, !replace);
    if (paintedRef.current === p) {
      pendingRef.current = false;
      replaceRef.current = false;
    }
  };

  const flushNowRef = useRef(flushNow);
  flushNowRef.current = flushNow;

  useEffect(() => {
    return () => {
      void flushNowRef.current();
    };
  }, []);

  const commit = (next: number[]) => {
    paintedRef.current = next;
    pendingRef.current = true;
    setLocalPainted(next);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void flushNow();
    }, 1500);
  };

  const commitNow = (next: number[], replace = false) => {
    paintedRef.current = next;
    pendingRef.current = true;
    if (replace) replaceRef.current = true;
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
    replaceRef.current = false;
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

  const autoFinishColor = (next: number[], colorIdx: number): number => {
    const tgt = board.target;
    const rem: number[] = [];
    for (let i = 0; i < tgt.length; i++) {
      if (tgt[i] === colorIdx && next[i] !== colorIdx) {
        rem.push(i);
        if (rem.length > AUTO_FINISH_LIMIT) return 0;
      }
    }
    if (rem.length === 0) return 0;
    for (const i of rem) next[i] = colorIdx;
    return rem.length;
  };

  const notifyAutoFinished = (next: number[], colorIdx: number, count: number) => {
    if (count <= 0) return;
    const hasMore = next.some((v, i) => board.target[i] >= 0 && v !== board.target[i]);
    if (hasMore) showToast(`✨ Последние ${count} кл. №${colorIdx + 1} докрасились сами`);
  };

  const getBase = () => paintedRef.current ?? remotePainted;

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
    if (changed) {
      const autoFilled = autoFinishColor(next, color);
      commitNow(next);
      notifyAutoFinished(next, color, autoFilled);
    }
  };

  const onBoardPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Жест двумя пальцами: зум и перемещение холста без смены инструмента
    if (activePointersRef.current.size === 2) {
      swipingRef.current = false;
      panStartRef.current = null;
      lastCellRef.current = null;
      void flushNow();

      const pts = Array.from(activePointersRef.current.values());
      const rect = e.currentTarget.getBoundingClientRect();
      const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const nx = ((pts[0].x + pts[1].x) / 2 - rect.left) / rect.width;
      const ny = ((pts[0].y + pts[1].y) / 2 - rect.top) / rect.height;
      pinchRef.current = {
        dist,
        nx,
        ny,
        zoom: zoomRef.current,
        pan: { ...panRef.current },
      };
      return;
    }

    if (activePointersRef.current.size > 2) return;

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
    const useColor = isUnpainted && targetColor !== activeColorIdx ? targetColor : activeColorIdx;
    if (useColor !== activeColorIdx) setActiveColorIdx(useColor);
    strokeColorRef.current = useColor;
    lastCellRef.current = { row: cell.row, col: cell.col };

    const next = [...base];
    if (paintInto(next, cell.row, cell.col, useColor)) {
      const autoFilled = autoFinishColor(next, useColor);
      commit(next);
      notifyAutoFinished(next, useColor, autoFilled);
    }
  };

  const onBoardPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const rect = e.currentTarget.getBoundingClientRect();
      const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const nx = ((pts[0].x + pts[1].x) / 2 - rect.left) / rect.width;
      const ny = ((pts[0].y + pts[1].y) / 2 - rect.top) / rect.height;

      const start = pinchRef.current;
      const rawZoom = start.zoom * (dist / start.dist);
      const nz = Math.max(1, Math.min(8, Number(rawZoom.toFixed(2))));
      const bx = start.pan.x + start.nx / start.zoom;
      const by = start.pan.y + start.ny / start.zoom;
      const maxPan = 1 - 1 / nz;

      setZoom(nz);
      setPan({
        x: Math.max(0, Math.min(maxPan, bx - nx / nz)),
        y: Math.max(0, Math.min(maxPan, by - ny / nz)),
      });
      return;
    }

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
    if (changed) {
      const autoFilled = autoFinishColor(next, strokeColorRef.current);
      commit(next);
      notifyAutoFinished(next, strokeColorRef.current, autoFilled);
    }
  };

  const onBoardPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    swipingRef.current = false;
    panStartRef.current = null;
    lastCellRef.current = null;
    void flushNow();
  };

  const onBoardPointerLeave = () => {
    setHover(null);
  };

  const fillActiveColorAll = () => {
    const colorIdx = activeColorIdx < board.palette.length ? activeColorIdx : 0;
    const next = getBase().map((v, i) => (board.target[i] === colorIdx ? colorIdx : v));
    commitNow(next);
  };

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
            bid: typeof o.bid === 'string' ? o.bid : '',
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

  const drafts = useMemo(() => {
    const out: (DraftMeta & { key: string })[] = [];
    for (const [k, v] of Object.entries(cfg as Record<string, string>)) {
      if (!k.startsWith('pixel_dm_')) continue;
      try {
        const o = JSON.parse(v);
        if (!o || typeof o.id !== 'string') continue;
        out.push({
          key: k,
          id: o.id,
          title: o.title ?? 'Картина',
          size: Number(o.size) || 0,
          pct: Number(o.pct) || 0,
          at: o.at ?? '',
          secret: !!o.secret,
        });
      } catch {}
    }
    return out.filter((d) => d.id !== board.id).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  }, [cfg, board.id]);

  const unfinishedDrafts = useMemo(() => drafts.filter((d) => d.pct > 0 && d.pct < 100), [drafts]);

  const fetchDraft = async (id: string): Promise<PixelBoard | null> => {
    const { data } = await sb.from('settings').select('value').eq('key', `pixel_dd_${id}`).maybeSingle();
    if (!data?.value) return null;
    try {
      return normalizeBoard(JSON.parse(data.value as string));
    } catch {
      return null;
    }
  };

  const stashCurrent = async () => {
    await flushNow();
    const b = boardRef.current;
    const painted = getBase();
    if (!painted.some((v) => v >= 0) && !cfg[`pixel_dm_${b.id}`]) return;
    const meta: DraftMeta = {
      id: b.id,
      title: b.title,
      size: b.size,
      pct: calcPct(b.target, painted),
      at: new Date().toISOString(),
      secret: !!b.secret,
    };
    const { error } = await sb.from('settings').upsert([
      { key: `pixel_dd_${b.id}`, value: serializeBoard(b, painted) },
      { key: `pixel_dm_${b.id}`, value: JSON.stringify(meta) },
    ]);
    if (error) {
      showToast('Не удалось сохранить черновик: ' + error.message);
      return;
    }
    const stale = drafts.filter((d) => d.id !== b.id).slice(MAX_DRAFTS - 1);
    if (stale.length) {
      await sb
        .from('settings')
        .delete()
        .in('key', stale.flatMap((d) => [`pixel_dm_${d.id}`, `pixel_dd_${d.id}`]));
    }
    await reloadCfg();
    roomSocket.broadcastSync('settings');
  };

  const activate = async (nb: PixelBoard, color = 0): Promise<boolean> => {
    setActiveColorIdx(color);
    resetLocal();
    setZoom(1);
    setShowGrid(true);
    const { error } = await sb.from('settings').upsert([
      { key: 'pixel_art_board', value: serializeBoard(nb) },
      { key: 'pixel_art_progress', value: JSON.stringify({ id: nb.id, d: packDone(nb.painted, nb.target) }) },
    ]);
    if (error) {
      showToast('Не сохранилось: ' + error.message);
      return false;
    }
    await Promise.all([reloadBoard(), reloadProg()]);
    roomSocket.broadcastSync('pixel_board');
    roomSocket.broadcastSync('pixel_progress');
    return true;
  };

  const openBoard = async (id: string, fallback: PixelBoard | null, color = 0) => {
    if (genBusy || id === boardRef.current.id) return;
    setGenBusy(true);
    try {
      await stashCurrent();
      const nb = (await fetchDraft(id)) ?? fallback;
      if (!nb) {
        showToast('Черновик не найден');
        return;
      }
      await activate(nb, color);
    } finally {
      setGenBusy(false);
    }
  };

  const deleteDraft = async (d: { id: string }) => {
    await sb.from('settings').delete().in('key', [`pixel_dm_${d.id}`, `pixel_dd_${d.id}`]);
    await reloadCfg();
    roomSocket.broadcastSync('settings');
  };

  const boardFromMuseumPng = async (m: MuseumItem): Promise<PixelBoard> => {
    const data = await downloadMedia(m.path);
    const bmp = await createImageBitmap(data, { colorSpaceConversion: 'none' });
    const N = bmp.width;
    const cv = document.createElement('canvas');
    cv.width = N;
    cv.height = N;
    const cx = cv.getContext('2d')!;
    cx.drawImage(bmp, 0, 0);
    bmp.close?.();
    const px = cx.getImageData(0, 0, N, N).data;

    const hexes: string[] = [];
    const seen = new Map<string, number>();
    const raw: number[] = [];
    for (let i = 0; i < N * N; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      if (r === 20 && g === 13 && b === 32) { raw.push(-1); continue; }
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      let k = seen.get(hex);
      if (k === undefined) { k = hexes.length; hexes.push(hex); seen.set(hex, k); }
      raw.push(k);
    }
    const lum = (h: string) => parseInt(h.slice(1, 3), 16) * 0.299 + parseInt(h.slice(3, 5), 16) * 0.587 + parseInt(h.slice(5, 7), 16) * 0.114;
    const order = hexes.map((_, i) => i).sort((a, b) => lum(hexes[a]) - lum(hexes[b]));
    const remap = new Map(order.map((old, ni) => [old, ni]));
    const palette = order.map((o) => hexes[o]);
    const target = raw.map((v) => (v < 0 ? -1 : remap.get(v)!));
    return {
      id: m.bid || `mu_${m.id}`,
      title: m.title,
      size: N,
      palette,
      target,
      painted: [...target],
      secret: false,
    };
  };

  const openFromMuseum = async (m: MuseumItem, fresh: boolean) => {
    if (genBusy) return;
    setGenBusy(true);
    try {
      let base: PixelBoard | null = null;
      if (m.bid && m.bid === boardRef.current.id) base = boardRef.current;
      else if (m.bid) base = await fetchDraft(m.bid);
      if (!base) base = await boardFromMuseumPng(m);

      const nb: PixelBoard = {
        ...base,
        painted: fresh ? Array(base.target.length).fill(-1) : [...base.target],
        secret: false,
      };
      if (nb.id !== boardRef.current.id) await stashCurrent();
      if (await activate(nb)) {
        if (!fresh) setShowGrid(false);
        setMuseumSel(null);
        setMode('pixels');
        showToast(fresh ? 'Картина открыта для раскраски заново 🎨' : 'Картина открыта на холсте 🖼️');
      }
    } catch {
      showToast('Не удалось открыть картину');
    }
    setGenBusy(false);
  };

  useEffect(() => {
    if (mode !== 'museum') return;
    const need = museum.map((m) => m.path).filter((p) => !urlCache.has(p));
    if (!need.length) return;
    let alive = true;
    (async () => {
      await resolveUrls(need).catch(() => {});
      if (alive) bumpUrls((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [mode, museum]);

  const stopTimelapse = useCallback(() => {
    if (timelapseRafRef.current !== null) {
      cancelAnimationFrame(timelapseRafRef.current);
      timelapseRafRef.current = null;
    }
    setTimelapseActive(false);
    setTimelapsePct(0);
  }, []);

  useEffect(() => {
    stopTimelapse();
  }, [museumSel, stopTimelapse]);

  useEffect(() => {
    return () => stopTimelapse();
  }, [stopTimelapse]);

  const startTimelapse = async (m: MuseumItem) => {
    if (timelapseActive) {
      stopTimelapse();
      return;
    }
    try {
      const data = await downloadMedia(m.path);
      const bmp = await createImageBitmap(data);
      const N = bmp.width;
      const off = document.createElement('canvas');
      off.width = N;
      off.height = N;
      const octx = off.getContext('2d')!;
      octx.drawImage(bmp, 0, 0);
      bmp.close?.();

      const imgData = octx.getImageData(0, 0, N, N).data;
      const groups = new Map<string, { lum: number; cells: [number, number][] }>();
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const i = (y * N + x) * 4;
          const r = imgData[i];
          const g = imgData[i + 1];
          const b = imgData[i + 2];
          if (r === 20 && g === 13 && b === 32) continue;
          const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          let entry = groups.get(hex);
          if (!entry) {
            entry = { lum: r * 0.299 + g * 0.587 + b * 0.114, cells: [] };
            groups.set(hex, entry);
          }
          entry.cells.push([x, y]);
        }
      }

      const orderedSteps: { hex: string; x: number; y: number }[] = [];
      Array.from(groups.entries())
        .sort((a, b) => a[1].lum - b[1].lum)
        .forEach(([hex, { cells }]) => {
          for (const [x, y] of cells) orderedSteps.push({ hex, x, y });
        });

      setTimelapseActive(true);
      setTimelapsePct(0);

      requestAnimationFrame(() => {
        const canvas = timelapseCanvasRef.current;
        if (!canvas) return;
        const scale = Math.max(2, Math.floor(720 / Math.max(1, N)));
        canvas.width = N * scale;
        canvas.height = N * scale;
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#140D20';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const total = orderedSteps.length;
        if (total === 0) {
          setTimelapsePct(100);
          return;
        }
        const durationMs = 3400;
        const t0 = performance.now();
        let cursor = 0;

        const tick = (now: number) => {
          const progress = Math.min(1, (now - t0) / durationMs);
          const targetIdx = Math.floor(progress * total);
          while (cursor < targetIdx) {
            const s = orderedSteps[cursor++];
            ctx.fillStyle = s.hex;
            ctx.fillRect(s.x * scale, s.y * scale, scale, scale);
          }
          setTimelapsePct(Math.round(progress * 100));
          if (progress < 1) {
            timelapseRafRef.current = requestAnimationFrame(tick);
          } else {
            timelapseRafRef.current = null;
          }
        };

        timelapseRafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      showToast('Не удалось запустить таймлапс');
      setTimelapseActive(false);
    }
  };

  const saveToMuseum = async () => {
    if (museumBusy) return;
    setMuseumBusy(true);
    try {
      const b = boardRef.current;
      const blob = await canvasToBlob(renderBoardCanvas(b.size, b.palette, b.target, 1));
      if (!blob) throw new Error('png');
      const existing = museum.find((m) =>
        m.bid ? m.bid === b.id : m.title === b.title && m.size === b.size
      );
      const id = existing?.id ?? Date.now().toString(36);
      const oldPath = existing?.path;
      const path = await uploadMedia(oldPath?.startsWith('b2:') ? oldPath.slice(3) : `museum/${id}.png`, blob, 'image/png');
      urlCache.delete(path);
      const meta = {
        id,
        bid: b.id,
        title: b.title,
        size: b.size,
        colors: b.palette.length,
        path,
        by: existing?.by ?? me,
        at: existing?.at ?? new Date().toISOString(),
      };
      const { error } = await sb.from('settings').upsert({ key: `museum_${id}`, value: JSON.stringify(meta) });
      if (error) throw error;
      if (oldPath && !oldPath.startsWith('b2:')) void removeMedia([oldPath]);
      await reloadCfg();
      roomSocket.broadcastSync('settings');
      notifyPartner(me, `🖼️ <b>Новая картина в музее:</b> ${esc(b.title)} (${b.size}×${b.size})`);
      showToast(existing ? 'Картина в музее обновлена 🖼️' : 'Картина в музее 🖼️');
    } catch (e: any) {
      showToast('Не вышло: ' + (e?.message || 'ошибка'));
    }
    setMuseumBusy(false);
  };

  const museumHiRes = async (m: MuseumItem) => {
    const data = await downloadMedia(m.path);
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
      if (!blob) return showToast('Не получилось собрать картинку');
      downloadBlob(blob, `kartina-${m.id}.png`);
      showToast('Сохранено на устройство 💾');
    } catch {
      showToast('Не удалось сохранить');
    }
  };

  const shareMuseum = async (m: MuseumItem) => {
    try {
      const blob = await museumHiRes(m);
      if (!blob) return showToast('Не получилось собрать картинку');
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
    if (!(await askConfirm({ title: `Убрать «${m.title}» из музея?`, ok: 'Убрать', danger: true }))) return;
    await removeMedia([m.path]);
    const { error } = await sb.from('settings').delete().eq('key', m.key);
    if (error) return showToast('Не удалилось: ' + error.message);
    setMuseumSel(null);
    await reloadCfg();
    roomSocket.broadcastSync('settings');
    showToast('Убрано из музея');
  };

  const photoBoardId = (p: Photo) =>
    `ph_${p.id}_${gridRes}_${String(cropZoom).replace('.', 'p')}_${sharp}`.replace(/[^A-Za-z0-9_-]/g, '-');

  const startFromSource = async (
    id: string,
    sourceUrl: string,
    boardTitle: string,
    notifyLabel: string
  ) => {
    if (genBusy) return;
    if (id === boardRef.current.id) {
      showToast('Эта картина уже на холсте');
      return;
    }
    setGenBusy(true);
    try {
      await stashCurrent();

      let nb: PixelBoard | null = await fetchDraft(id);
      if (!nb) {
        const m = museum.find((x) => x.bid === id);
        if (m) nb = await boardFromMuseumPng(m);
      }
      const resumed = !!nb;

      if (!nb) {
        showToast(`Считаю ${gridRes}×${gridRes}… для больших сеток это пара секунд`);
        const { palette, target } = await pixelateImage(sourceUrl, gridRes, colorsFor(gridRes), cropZoom, sharp);
        nb = {
          id,
          title: boardTitle,
          size: gridRes,
          palette,
          target,
          painted: Array(target.length).fill(-1),
          secret: secretMode,
        };
      }

      if (!(await activate({ ...nb, secret: secretMode }))) return;

      if (resumed) {
        showToast('Нашёл сохранённую картину — открыл с прогрессом ✨');
      } else {
        notifyPartner(
          me,
          `🧩 <b>Новая картина по номерам:</b> ${secretMode ? '🕵️ Загаданное фото' : esc(notifyLabel)} (${gridRes}×${gridRes})`
        );
        showToast(`HD-картина ${gridRes}×${gridRes} готова! 🎨`);
      }
    } catch {
      showToast('Не удалось превратить фото в пиксели');
    } finally {
      setGenBusy(false);
    }
  };

  const startFromPhoto = (p: Photo) => {
    if (!p.url) return;
    const title = p.caption ? `📸 ${p.caption}` : `📸 Наше фото (${gridRes}×${gridRes})`;
    void startFromSource(photoBoardId(p), p.url, title, title);
  };

  const handleLocalFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 28) || 'Фото';
    const id = `loc_${cleanName}_${file.size}_${gridRes}_${String(cropZoom).replace('.', 'p')}_${sharp}`.replace(
      /[^A-Za-z0-9_-]/g,
      '-'
    );
    const title = `📱 ${cleanName}`;
    const objUrl = URL.createObjectURL(file);
    try {
      await startFromSource(id, objUrl, title, title);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  };

  const totalLeft = leftCounts.reduce((a, b) => a + b, 0);
  const paintableTotal = useMemo(() => board.target.filter((v) => v >= 0).length, [board.target]);
  const solvedCount = paintableTotal - totalLeft;
  const isComplete = paintableTotal > 0 && totalLeft === 0;
  const rawPct = Math.round((solvedCount / Math.max(1, paintableTotal)) * 100);
  const progressPct = isComplete ? 100 : Math.min(99, rawPct);
  const activeLeftCount = leftCounts[activeColorIdx] ?? 0;

  const alreadyInMuseum = useMemo(
    () => museum.some((m) => (m.bid ? m.bid === board.id : m.title === board.title && m.size === board.size)),
    [museum, board.id, board.title, board.size]
  );

  const [celebrating, setCelebrating] = useState(false);
  const [celebrateKey, setCelebrateKey] = useState(0);
  const prevBoardIdRef = useRef(board.id);
  const prevCompleteRef = useRef(isComplete);
  const celebrateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const confettiParticles = useMemo(() => {
    const colors = ['#FFD58A', '#FF7A93', '#E6D8FF', '#6EE7B7', '#FFFFFF'];
    const shapes = ['dot', 'star', 'heart'] as const;
    return Array.from({ length: 34 }, (_, i) => {
      const angle = (i / 34) * Math.PI * 2 + ((i % 3) - 1) * 0.18;
      const dist = 65 + ((i * 37) % 115);
      const tx = Math.round(Math.cos(angle) * dist);
      const ty = Math.round(Math.sin(angle) * dist - 25 + ((i * 19) % 55));
      return {
        id: i,
        color: colors[i % colors.length],
        shape: shapes[i % shapes.length],
        tx,
        ty,
        rot: ((i * 73) % 360) - 180,
        delay: (i % 8) * 35,
        dur: 1500 + ((i * 131) % 900),
        size: 6 + (i % 5) * 1.5,
      };
    });
  }, []);

  const triggerCelebration = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setTool('paint');
    setShowGrid(false);
    setCelebrateKey((k) => k + 1);
    setCelebrating(true);
    try {
      navigator.vibrate?.([25, 45, 70]);
    } catch {}
    if (celebrateTimerRef.current) clearTimeout(celebrateTimerRef.current);
    celebrateTimerRef.current = setTimeout(() => {
      setCelebrating(false);
      celebrateTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current) clearTimeout(celebrateTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (board.id !== prevBoardIdRef.current) {
      prevBoardIdRef.current = board.id;
      prevCompleteRef.current = isComplete;
      setCelebrating(false);
      if (celebrateTimerRef.current) {
        clearTimeout(celebrateTimerRef.current);
        celebrateTimerRef.current = null;
      }
      return;
    }
    if (!prevCompleteRef.current && isComplete) {
      triggerCelebration();
      showToast('✨ Картина закончена! Какая красота!');
    }
    prevCompleteRef.current = isComplete;
  }, [board.id, isComplete, triggerCelebration]);

  const sharedDoodle = useMemo(
    () => parseSavedDoodle(cfg.doodle_shared || cfg.doodle_card),
    [cfg.doodle_shared, cfg.doodle_card]
  );

  const myDoodle = useMemo(
    () => parseSavedDoodle(cfg[`doodle_user:${me}`]),
    [cfg, me]
  );

  const partnerDoodle = useMemo(() => {
    const entry = Object.entries(cfg).find(
      ([k]) => k.startsWith('doodle_user:') && k !== `doodle_user:${me}`
    );
    return entry ? parseSavedDoodle(entry[1]) : null;
  }, [cfg, me]);

  const [doodleSlot, setDoodleSlot] = useState<'shared' | 'mine'>('shared');
  const [liveSyncing, setLiveSyncing] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const syncPendingRef = useRef(false);
  const liveSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLoadedDoodleKeyRef = useRef<string>('');
  const [brushColor, setBrushColor] = useState(BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState(4);
  const [freeEraser, setFreeEraser] = useState(false);
  const [freeCanUndo, setFreeCanUndo] = useState(false);
  const freeHistoryRef = useRef<ImageData[]>([]);
  const freeInitializedRef = useRef(false);

  const [doodleKind, setDoodleKind] = useState<'free' | 'pixel'>('pixel');
  const [padSize, setPadSize] = useState<PadSize>(16);
  const [padCells, setPadCells] = useState<(string | null)[]>(() => Array(16 * 16).fill(null));
  const [padColor, setPadColor] = useState(PIXEL_PALETTE[4]);
  const [padTool, setPadTool] = useState<'pencil' | 'eraser' | 'fill' | 'eyedropper'>('pencil');
  const [padMirror, setPadMirror] = useState(false);
  const [padPx, setPadPx] = useState(720);
  const [padCanUndo, setPadCanUndo] = useState(false);
  const padCanvasRef = useRef<HTMLCanvasElement>(null);
  const padCellsRef = useRef<(string | null)[]>(Array(16 * 16).fill(null));
  const basePadCellsRef = useRef<(string | null)[] | null>(null);
  const padHistoryRef = useRef<(string | null)[][]>([]);
  const padDrawingRef = useRef(false);
  const padLastRef = useRef<{ row: number; col: number } | null>(null);

  const doodleKindRef = useRef(doodleKind);
  doodleKindRef.current = doodleKind;
  const doodleSlotRef = useRef(doodleSlot);
  doodleSlotRef.current = doodleSlot;
  const padSizeRef = useRef(padSize);
  padSizeRef.current = padSize;

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1A1128';
    ctx.fillRect(0, 0, c.width, c.height);
    freeInitializedRef.current = true;
  };

  const setPad = (next: (string | null)[]) => {
    padCellsRef.current = next;
    setPadCells(next);
  };

  const renderPad = useCallback((scale: number, cellsOverride?: (string | null)[]) => {
    const N = padSizeRef.current;
    const source = cellsOverride ?? padCellsRef.current;
    const c = document.createElement('canvas');
    c.width = N * scale;
    c.height = N * scale;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#1A1128';
    ctx.fillRect(0, 0, c.width, c.height);
    source.forEach((v, i) => {
      if (!v) return;
      ctx.fillStyle = v;
      ctx.fillRect((i % N) * scale, Math.floor(i / N) * scale, scale, scale);
    });
    return c;
  }, []);

  const uploadDoodle = useCallback(
    async (target: 'mine' | 'shared', silent = false) => {
      const kind = doodleKindRef.current;
      const curPadSize = padSizeRef.current;
      let canvas: HTMLCanvasElement;
      let mergedPad = padCellsRef.current;

      if (kind === 'pixel') {
        if (target === 'shared' && silent) {
          try {
            const { data } = await sb.from('settings').select('value').eq('key', 'doodle_shared').maybeSingle();
            const remote = parseSavedDoodle((data?.value as string) || '');
            if (
              remote &&
              remote.kind === 'pixel' &&
              Number(remote.padSize) === curPadSize &&
              Array.isArray(remote.pal) &&
              typeof remote.cells === 'string'
            ) {
              const remoteCells = decodePadCells(remote.pal, remote.cells, curPadSize);
              mergedPad = mergePadThreeWay(basePadCellsRef.current, padCellsRef.current, remoteCells);
              setPad(mergedPad);
            }
          } catch {}
        }

        if (!mergedPad.some(Boolean)) {
          if (!silent) showToast('Сначала нарисуй что-нибудь 🙂');
          return;
        }
        canvas = renderPad(Math.max(8, Math.floor(360 / curPadSize)), mergedPad);
      } else {
        const c = canvasRef.current;
        if (!c) return;
        canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 600;
        const sctx = canvas.getContext('2d')!;
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(c, 0, 0, 600, 600);
      }

      if (silent) setLiveSyncing(true);
      try {
        const mime = kind === 'pixel' ? 'image/png' : 'image/webp';
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), mime, 0.78));
        if (!blob) {
          if (!silent) showToast('Не получилось собрать картинку');
          return;
        }

        const updatedAt = new Date().toISOString();
        const ext = blob.type === 'image/webp' ? 'webp' : 'png';
        const baseName = target === 'mine' ? `doodle/user_${me}` : 'doodle/shared';
        const path = `${baseName}.${ext}`;
        const pixelMeta = kind === 'pixel' ? { padSize: curPadSize, ...encodePadCells(mergedPad) } : {};

        let payload: string;
        let stored: string | null = null;
        try {
          stored = await uploadMedia(path, blob, blob.type);
        } catch {}
        if (stored) {
          urlCache.delete(stored);
          payload = JSON.stringify({ path: stored, author: me, updatedAt, kind, ...pixelMeta });
          void removeMedia([`b2:${baseName}.${ext === 'webp' ? 'png' : 'webp'}`]);
        } else {
          payload = JSON.stringify({ img: canvas.toDataURL(mime, 0.78), author: me, updatedAt, kind, ...pixelMeta });
        }

        const dbKey = target === 'mine' ? `doodle_user:${me}` : 'doodle_shared';
        lastLoadedDoodleKeyRef.current = `${target}:${updatedAt}`;
        if (kind === 'pixel') basePadCellsRef.current = [...mergedPad];
        const { error } = await sb.from('settings').upsert({ key: dbKey, value: payload });
        if (error) {
          if (!silent) showToast('Не отправилось: ' + error.message);
        } else {
          await reloadCfg();
          roomSocket.broadcastSync('settings');
          if (!silent) {
            setDoodleSlot(target);
            notifyPartner(
              me,
              target === 'mine'
                ? '💌 <b>Прилетела новая личная каракуля</b> на главную!'
                : '🎨 <b>Обновилась общая каракуля</b> на главной!'
            );
            showToast(
              target === 'mine'
                ? 'Личная каракуля отправлена на главную 💌'
                : 'Общая каракуля обновлена на главной 🎨'
            );
          }
        }
      } finally {
        syncPendingRef.current = false;
        if (silent) setLiveSyncing(false);
      }
    },
    [me, reloadCfg, renderPad]
  );

  const scheduleSharedSync = useCallback(() => {
    if (doodleSlotRef.current !== 'shared') return;
    syncPendingRef.current = true;
    if (liveSyncTimerRef.current) clearTimeout(liveSyncTimerRef.current);
    liveSyncTimerRef.current = setTimeout(() => {
      liveSyncTimerRef.current = null;
      void uploadDoodle('shared', true);
    }, 900);
  }, [uploadDoodle]);

  useEffect(() => {
    return () => {
      if (liveSyncTimerRef.current) clearTimeout(liveSyncTimerRef.current);
    };
  }, []);

  const loadDoodleIntoEditor = useCallback(
    async (targetDoodle: SavedDoodle | null, cacheKey: string, toastMsg?: string) => {
      lastLoadedDoodleKeyRef.current = cacheKey;

      if (!targetDoodle) {
        const curSz = padSizeRef.current;
        const empty = Array(curSz * curSz).fill(null);
        setPad(empty);
        basePadCellsRef.current = [...empty];
        padHistoryRef.current = [];
        setPadCanUndo(false);
        clearCanvas();
        freeHistoryRef.current = [];
        setFreeCanUndo(false);
        return;
      }

      if (
        targetDoodle.kind === 'pixel' &&
        Array.isArray(targetDoodle.pal) &&
        typeof targetDoodle.cells === 'string'
      ) {
        const rawSz = Number(targetDoodle.padSize) || 16;
        const validSz = (PAD_SIZES.includes(rawSz as PadSize) ? rawSz : 16) as PadSize;
        const decoded = decodePadCells(targetDoodle.pal, targetDoodle.cells, validSz);
        setDoodleKind('pixel');
        setPadSize(validSz);
        setPad(decoded);
        basePadCellsRef.current = [...decoded];
        padHistoryRef.current = [];
        setPadCanUndo(false);
        if (toastMsg) showToast(toastMsg);
        return;
      }

      let src = targetDoodle.img || '';
      if (targetDoodle.path) {
        const signed = await signUrl(targetDoodle.path, targetDoodle.updatedAt || '').catch(() => undefined);
        if (signed) src = signed;
      }
      if (!src) return;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (targetDoodle.kind === 'pixel') {
          const rawSz = Number(targetDoodle.padSize) || padSizeRef.current || 16;
          const validSz = (PAD_SIZES.includes(rawSz as PadSize) ? rawSz : 16) as PadSize;
          const sampled = sampleSourceToPad(img, img.width, img.height, validSz);
          setDoodleKind('pixel');
          setPadSize(validSz);
          setPad(sampled);
          basePadCellsRef.current = [...sampled];
          padHistoryRef.current = [];
          setPadCanUndo(false);
          if (toastMsg) showToast(toastMsg);
          return;
        }

        const c = canvasRef.current;
        if (!c) return;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#1A1128';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        freeInitializedRef.current = true;
        setDoodleKind('free');
        freeHistoryRef.current = [];
        setFreeCanUndo(false);
        if (toastMsg) showToast(toastMsg);
      };
      img.src = src;
    },
    []
  );

  useEffect(() => {
    if (mode !== 'doodle') return;
    if (drawingRef.current || padDrawingRef.current || syncPendingRef.current) return;
    const activeDoodle = doodleSlot === 'shared' ? sharedDoodle : myDoodle;
    const key = `${doodleSlot}:${activeDoodle?.updatedAt || 'empty'}`;
    if (key !== lastLoadedDoodleKeyRef.current) {
      const fromPartner =
        doodleSlot === 'shared' && activeDoodle?.author && activeDoodle.author !== me;
      void loadDoodleIntoEditor(
        activeDoodle,
        key,
        fromPartner ? 'Партнёр обновил общую каракулю ♥' : undefined
      );
    }
  }, [mode, doodleSlot, sharedDoodle, myDoodle, me, loadDoodleIntoEditor]);

  const switchDoodleSlot = (slot: 'shared' | 'mine') => {
    if (liveSyncTimerRef.current) {
      clearTimeout(liveSyncTimerRef.current);
      liveSyncTimerRef.current = null;
      syncPendingRef.current = false;
    }
    setDoodleSlot(slot);
    const target = slot === 'shared' ? sharedDoodle : myDoodle;
    const key = `${slot}:${target?.updatedAt || 'empty'}`;
    void loadDoodleIntoEditor(
      target,
      key,
      target
        ? slot === 'shared'
          ? 'Загружена общая каракуля 🎨'
          : 'Загружена твоя каракуля ✨'
        : undefined
    );
  };

  const switchDoodleKind = (nextKind: 'free' | 'pixel') => {
    if (nextKind === doodleKind) return;
    if (nextKind === 'free') {
      const c = canvasRef.current;
      if (c) {
        if (padCellsRef.current.some(Boolean)) {
          const pxCanvas = renderPad(Math.max(8, Math.floor(c.width / padSizeRef.current)));
          const ctx = c.getContext('2d')!;
          ctx.imageSmoothingEnabled = false;
          ctx.fillStyle = '#1A1128';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(pxCanvas, 0, 0, c.width, c.height);
          freeInitializedRef.current = true;
        } else if (!freeInitializedRef.current) {
          clearCanvas();
        }
      }
    }
    setDoodleKind(nextKind);
  };

  const freeToPixelGrid = () => {
    const c = canvasRef.current;
    if (!c) return;
    padPushHistory();
    const sampled = sampleSourceToPad(c, c.width, c.height, padSize);
    setPad(sampled);
    setDoodleKind('pixel');
    scheduleSharedSync();
    showToast(`Перенесено в сетку ${padSize}×${padSize} ✨`);
  };

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * e.currentTarget.width,
      y: ((e.clientY - r.top) / r.height) * e.currentTarget.height,
    };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!freeInitializedRef.current) clearCanvas();
    drawingRef.current = true;
    const ctx = e.currentTarget.getContext('2d')!;
    freeHistoryRef.current.push(ctx.getImageData(0, 0, e.currentTarget.width, e.currentTarget.height));
    if (freeHistoryRef.current.length > 15) freeHistoryRef.current.shift();
    setFreeCanUndo(true);
    const { x, y } = getPos(e);
    const rect = e.currentTarget.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = freeEraser ? '#1A1128' : brushColor;
    ctx.lineWidth = brushSize * (e.currentTarget.width / (rect.width || e.currentTarget.width));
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
    if (!drawingRef.current) return;
    drawingRef.current = false;
    scheduleSharedSync();
  };

  const padPushHistory = () => {
    padHistoryRef.current.push([...padCellsRef.current]);
    if (padHistoryRef.current.length > 40) padHistoryRef.current.shift();
    setPadCanUndo(true);
  };

  const padFinishStroke = () => {
    const top = padHistoryRef.current[padHistoryRef.current.length - 1];
    if (top && top.every((v, i) => v === padCellsRef.current[i])) padHistoryRef.current.pop();
    setPadCanUndo(padHistoryRef.current.length > 0);
  };

  const padUndo = () => {
    const prev = padHistoryRef.current.pop();
    if (prev) {
      setPad(prev);
      scheduleSharedSync();
    }
    setPadCanUndo(padHistoryRef.current.length > 0);
  };

  const padClear = () => {
    if (!padCellsRef.current.some(Boolean)) return;
    padPushHistory();
    setPad(Array(padSize * padSize).fill(null));
    scheduleSharedSync();
  };

  const changePadSize = async (n: PadSize) => {
    if (n === padSize) return;
    if (padCellsRef.current.some(Boolean) && !(await askConfirm({ title: 'Сменить сетку?', text: 'Текущий рисунок очистится.', ok: 'Сменить', danger: true }))) return;
    padHistoryRef.current = [];
    setPadCanUndo(false);
    setPadSize(n);
    const empty = Array(n * n).fill(null);
    basePadCellsRef.current = [...empty];
    setPad(empty);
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
    let changed = false;
    const i = row * padSize + col;
    if (next[i] !== v) {
      next[i] = v;
      changed = true;
    }
    if (padMirror) {
      const mCol = padSize - 1 - col;
      const mi = row * padSize + mCol;
      if (next[mi] !== v) {
        next[mi] = v;
        changed = true;
      }
    }
    return changed;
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

    if (padTool === 'eyedropper') {
      const picked = padCellsRef.current[cell.row * padSize + cell.col];
      if (picked) {
        setPadColor(picked);
        showToast(`Цвет ${picked.toUpperCase()} выбран`);
      } else {
        showToast('Пустая клетка — цвет не выбран');
      }
      setPadTool('pencil');
      return;
    }

    padPushHistory();
    if (padTool === 'fill') {
      padFloodFill(cell.row * padSize + cell.col);
      padFinishStroke();
      scheduleSharedSync();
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
    if (!padDrawingRef.current) return;
    padFinishStroke();
    padDrawingRef.current = false;
    padLastRef.current = null;
    scheduleSharedSync();
  };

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

    if (padMirror) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 213, 138, 0.5)';
      ctx.lineWidth = Math.max(1.5, Math.round(1.5 * k));
      ctx.setLineDash([Math.round(5 * k), Math.round(4 * k)]);
      ctx.beginPath();
      ctx.moveTo(W / 2, 0);
      ctx.lineTo(W / 2, W);
      ctx.stroke();
      ctx.restore();
    }
  }, [mode, padCells, padSize, padPx, padMirror]);

  const clearFree = () => {
    const c = canvasRef.current;
    if (!c) return;
    freeHistoryRef.current.push(c.getContext('2d')!.getImageData(0, 0, c.width, c.height));
    if (freeHistoryRef.current.length > 15) freeHistoryRef.current.shift();
    setFreeCanUndo(true);
    clearCanvas();
    scheduleSharedSync();
  };

  const undoFree = () => {
    const c = canvasRef.current;
    const prev = freeHistoryRef.current.pop();
    if (c && prev) {
      c.getContext('2d')!.putImageData(prev, 0, 0);
      scheduleSharedSync();
    }
    setFreeCanUndo(freeHistoryRef.current.length > 0);
  };

  const saveDoodlePng = async () => {
    const c = doodleKind === 'pixel' ? renderPad(Math.max(8, Math.floor(1080 / padSize))) : canvasRef.current;
    const blob = c ? await canvasToBlob(c) : null;
    if (!blob) return showToast('Не получилось собрать картинку');
    downloadBlob(blob, doodleKind === 'pixel' ? `pixel-art-${padSize}x${padSize}.png` : 'karakula.png');
    showToast('Сохранено на устройство 💾');
  };

  return (
    <div className="grid min-w-0 gap-4">
      {toast && (
        <div className="rounded-2xl bg-plum px-4 py-2.5 text-center text-xs font-medium text-gold ring-1 ring-gold/30">
          {toast}
        </div>
      )}

      <PageGuide page="draw" />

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
          <style>{`
            @keyframes k-sheen {
              0% { transform: translateX(-135%) skewX(-22deg); opacity: 0; }
              20% { opacity: 1; }
              80% { opacity: 1; }
              100% { transform: translateX(235%) skewX(-22deg); opacity: 0; }
            }
            @keyframes k-confetti {
              0% {
                transform: translate(-50%, -50%) scale(0.3) rotate(0deg);
                opacity: 0;
              }
              15% {
                opacity: 1;
              }
              75% {
                opacity: 1;
              }
              100% {
                transform: translate(calc(-50% + var(--tx)), calc(-50% + var(--ty) + 38px)) scale(1) rotate(var(--rot));
                opacity: 0;
              }
            }
            @keyframes k-finish-pop {
              0% { transform: translateY(14px) scale(0.92); opacity: 0; }
              65% { transform: translateY(-2px) scale(1.02); opacity: 1; }
              100% { transform: translateY(0) scale(1); opacity: 1; }
            }
          `}</style>

          <section className={card + ' grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 sm:gap-3'}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate font-hand text-3xl text-gold">
                  {board.secret && progressPct < 85 ? '🕵️ Загаданное фото' : board.title}
                </h2>
                <p className="text-xs text-lilac/60">
                  {isComplete ? (
                    <span className="font-medium text-gold">✨ Картина закончена · 100% · {board.size}×{board.size} пикс.</span>
                  ) : (
                    <>Готово: {progressPct}% · {board.size}×{board.size} пикс.</>
                  )}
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
                  onClick={() => {
                    if (confirmHeaderAction === 'reset') {
                      setConfirmHeaderAction(null);
                      commitNow(Array(board.target.length).fill(-1), true);
                      showToast('Клетки очищены');
                    } else {
                      setConfirmHeaderAction('reset');
                    }
                  }}
                  title="Очистить клетки"
                  className={`flex items-center gap-1 rounded-full text-xs ring-1 transition ${
                    confirmHeaderAction === 'reset'
                      ? 'bg-coral px-2.5 py-1.5 font-semibold text-ink ring-coral'
                      : 'p-2 text-lilac/70 ring-white/15 hover:text-lilac'
                  }`}
                >
                  <RotateCcw size={14} />
                  {confirmHeaderAction === 'reset' && <span>Сбросить?</span>}
                </button>
                {!isComplete && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmHeaderAction === 'reveal') {
                        setConfirmHeaderAction(null);
                        commitNow([...board.target]);
                      } else {
                        setConfirmHeaderAction('reveal');
                      }
                    }}
                    title="Открыть полностью"
                    className={`rounded-full px-3 py-1.5 text-xs ring-1 transition ${
                      confirmHeaderAction === 'reveal'
                        ? 'bg-gold font-semibold text-ink ring-gold'
                        : 'text-gold ring-gold/40 hover:bg-gold/10'
                    }`}
                  >
                    {confirmHeaderAction === 'reveal' ? 'Точно открыть?' : 'Открыть'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ink/50 px-2.5 py-2 text-xs ring-1 ring-white/10 sm:px-3">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => changeZoom(-1)}
                  disabled={zoom <= 1}
                  className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 disabled:opacity-35"
                  title="Отдалить"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="w-8 text-center font-semibold tabular-nums text-gold">
                  {Number.isInteger(zoom) ? `${zoom}×` : `${zoom.toFixed(1)}×`}
                </span>
                <button
                  type="button"
                  onClick={() => changeZoom(1)}
                  disabled={zoom >= 8}
                  className="rounded-full p-1.5 text-lilac/80 ring-1 ring-white/15 disabled:opacity-35"
                  title="Приблизить цифры (или щипком двумя пальцами)"
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  type="button"
                  disabled={zoom <= 1}
                  onClick={() => setTool((t) => (t === 'pan' ? 'paint' : 'pan'))}
                  title="Двигать холст мышью (на телефоне можно двумя пальцами)"
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 transition disabled:opacity-35 ${
                    tool === 'pan' && zoom > 1 ? 'bg-gold text-ink font-semibold ring-gold' : 'text-lilac/80 ring-white/15'
                  }`}
                >
                  <Hand size={12} />
                  <span className="hidden sm:inline">Двигать</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTool((t) => (t === 'fill' ? 'paint' : 'fill'))}
                  title="Залить область одним тапом"
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 transition ${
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
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 transition ${
                    showGrid ? 'bg-lilac/90 text-ink font-semibold ring-lilac' : 'text-lilac/80 ring-white/15'
                  }`}
                >
                  <Grid3X3 size={12} />
                  <span>Сетка</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs text-lilac/55">Кисть:</span>
                {BRUSHES.map(([rad, lbl]) => (
                  <button
                    key={rad}
                    type="button"
                    onClick={() => {
                      setBrushRadius(rad);
                      setTool('paint');
                    }}
                    className={`rounded-full px-2 py-0.5 text-xs font-medium transition ${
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

            <div className="grid min-w-0 grid-flow-col grid-rows-2 auto-cols-max gap-1.5 overflow-x-auto py-1 sm:flex sm:flex-wrap sm:overflow-visible">
              {sortedPaletteIndices.map((idx) => {
                const hex = board.palette[idx];
                const active = activeColorIdx === idx;
                const leftCount = leftCounts[idx] ?? 0;
                const done = leftCount === 0;
                const light = isLightHex(hex);
                return (
                  <button
                    key={idx}
                    type="button"
                    title={
                      done
                        ? `№${idx + 1} готов`
                        : active
                          ? 'Нажми ещё раз, чтобы найти ближайшую клетку'
                          : `Выбрать цвет №${idx + 1}`
                    }
                    onClick={() => {
                      if (active && !done) {
                        locateNextCell(idx);
                      } else {
                        setActiveColorIdx(idx);
                      }
                      setTool((t) => (t === 'pan' ? 'paint' : t));
                    }}
                    className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition active:scale-95 ${
                      active ? 'ring-2 ring-white shadow-md' : 'opacity-90 ring-1 ring-white/20'
                    } ${done ? 'opacity-40' : ''}`}
                    style={{
                      backgroundColor: hex,
                      color: light ? '#1A1128' : '#FFFFFF',
                    }}
                  >
                    <span>№{idx + 1}</span>
                    {done ? (
                      <Check size={11} strokeWidth={3} />
                    ) : (
                      <>
                        <span className="opacity-80">({leftCount})</span>
                        {active && <Crosshair size={11} className="ml-0.5 opacity-85" />}
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex w-full min-w-0 justify-center">
              <div
                className={`relative mx-auto aspect-square w-full max-w-[min(100%,40dvh)] overflow-hidden rounded-2xl bg-[#140D20] transition-shadow duration-700 sm:max-w-[460px] ${
                  isComplete
                    ? 'ring-2 ring-gold/65 shadow-[0_0_26px_rgba(255,213,138,0.22)]'
                    : 'ring-1 ring-white/15'
                }`}
              >
                <canvas
                  ref={boardCanvasRef}
                  onPointerDown={onBoardPointerDown}
                  onPointerMove={onBoardPointerMove}
                  onPointerUp={onBoardPointerUp}
                  onPointerCancel={onBoardPointerUp}
                  onPointerLeave={onBoardPointerLeave}
                  style={{ touchAction: 'none', imageRendering: 'pixelated' }}
                  className={`block h-full w-full select-none ${
                    tool === 'pan' && zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
                  }`}
                />

                {celebrating && (
                  <div key={celebrateKey} className="pointer-events-none absolute inset-0 overflow-hidden">
                    <div
                      style={{
                        background:
                          'linear-gradient(115deg, transparent 25%, rgba(255, 213, 138, 0.42) 50%, transparent 75%)',
                        animation: 'k-sheen 1.15s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                      }}
                      className="absolute inset-y-0 left-0 w-2/3"
                    />

                    {confettiParticles.map((p) => (
                      <span
                        key={p.id}
                        style={
                          {
                            '--tx': `${p.tx}px`,
                            '--ty': `${p.ty}px`,
                            '--rot': `${p.rot}deg`,
                            color: p.color,
                            fontSize: `${p.size * 1.6}px`,
                            animation: `k-confetti ${p.dur}ms cubic-bezier(0.16, 1, 0.3, 1) ${p.delay}ms forwards`,
                          } as React.CSSProperties
                        }
                        className="absolute left-1/2 top-1/2 select-none leading-none drop-shadow-[0_0_6px_rgba(255,213,138,0.5)]"
                      >
                        {p.shape === 'heart' ? '♥' : p.shape === 'star' ? '✦' : '●'}
                      </span>
                    ))}

                    <div
                      style={{ animation: 'k-finish-pop 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                      className="pointer-events-auto absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl bg-[#1A1128]/90 px-3.5 py-2.5 ring-1 ring-gold/50 backdrop-blur-md shadow-xl"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-hand text-xl leading-tight text-gold">✨ Картина закончена!</p>
                        <p className="truncate text-xs text-lilac/75">
                          Все {paintableTotal} клеток на месте
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={museumBusy}
                          onClick={() => {
                            setCelebrating(false);
                            void saveToMuseum();
                          }}
                          className="flex items-center gap-1 rounded-full bg-gold px-3 py-1.5 text-xs font-semibold text-ink active:scale-95 disabled:opacity-50"
                        >
                          <Landmark size={13} />
                          <span>{alreadyInMuseum ? 'Обновить' : 'В музей'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCelebrating(false)}
                          aria-label="Закрыть"
                          className="rounded-full p-1 text-lilac/60 hover:text-lilac"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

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
              {isComplete && (
                <>
                  <button
                    type="button"
                    disabled={museumBusy}
                    onClick={saveToMuseum}
                    className="flex items-center gap-1.5 rounded-full bg-gold px-3.5 py-2 font-semibold text-ink ring-1 ring-gold disabled:opacity-50"
                  >
                    <Landmark size={14} />
                    <span>{museumBusy ? 'Кладу…' : alreadyInMuseum ? 'Обновить в музее' : 'В музей'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerCelebration}
                    title="Повторить анимацию завершения"
                    className="rounded-full p-2 text-gold ring-1 ring-gold/40 hover:bg-gold/10 active:scale-95"
                  >
                    <Sparkles size={14} />
                  </button>
                </>
              )}
            </div>
          </section>

          <section className={card + ' grid min-w-0 gap-3'}>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
              <Sparkles size={14} /> Милые шаблоны
            </p>
            <div className="flex flex-wrap gap-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={genBusy}
                  onClick={() => {
                    const nb = buildFromTemplate(t);
                    void openBoard(nb.id, nb, 1);
                  }}
                  className="rounded-full bg-ink/60 px-3.5 py-2 text-xs font-medium text-lilac ring-1 ring-white/15 transition hover:ring-coral disabled:opacity-50"
                >
                  {t.emoji} {t.label}
                </button>
              ))}
            </div>

            {unfinishedDrafts.length > 0 && (
              <>
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-lilac/70">
                  <Paintbrush size={14} /> Незаконченные
                </p>
                <div className="flex flex-wrap gap-2">
                  {unfinishedDrafts.map((d) => (
                    <div key={d.key} className="flex items-center rounded-full bg-ink/60 ring-1 ring-white/15">
                      <button
                        type="button"
                        disabled={genBusy}
                        onClick={() => void openBoard(d.id, null)}
                        className="py-2 pl-3.5 pr-2 text-xs font-medium text-lilac hover:text-gold disabled:opacity-50"
                      >
                        {d.secret ? '🕵️ Загаданное фото' : d.title} · {d.pct}%
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteDraft(d)}
                        title="Удалить черновик"
                        className="pr-2.5 text-lilac/60 hover:text-coral"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="mt-2 grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-coral">
                  <ImageIcon size={14} /> Сделать из фото
                </p>
                <button
                  type="button"
                  onClick={() => setSecretMode((s) => !s)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ring-1 transition ${
                    secretMode ? 'bg-coral text-ink font-semibold ring-coral' : 'text-lilac/75 ring-white/15'
                  }`}
                >
                  {secretMode ? <EyeOff size={12} /> : <Eye size={12} />}
                  <span>{secretMode ? 'Угадайка' : 'Открыто'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <div className="flex items-center gap-1">
                  <span className="text-lilac/60">Кадр:</span>
                  <div className="flex rounded-full bg-ink/65 p-0.5 ring-1 ring-white/15">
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
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-lilac/60">Резкость:</span>
                  <div className="flex rounded-full bg-ink/65 p-0.5 ring-1 ring-white/15">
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
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-lilac/60">Сетка:</span>
                  <div className="flex flex-wrap rounded-full bg-ink/65 p-0.5 ring-1 ring-white/15">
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
                </div>
              </div>

              <input
                ref={customPhotoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLocalFilePick}
                className="hidden"
              />

              <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  disabled={genBusy}
                  onClick={() => customPhotoInputRef.current?.click()}
                  className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-gold/45 bg-ink/60 text-gold transition hover:border-gold hover:bg-gold/10 disabled:opacity-40"
                >
                  <Upload size={16} />
                  <span className="text-xs font-semibold leading-none">С фото</span>
                </button>

                {photos.map((p) => (
                  <button aria-label="Рисовать по этому фото"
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
            </div>
          </section>
        </>
      ) : mode === 'museum' ? (
        <>
          <section className={card + ' grid min-w-0 gap-3.5'}>
            <div>
              <h2 className="font-hand text-3xl text-gold">Наш музей</h2>
              <p className="text-xs text-lilac/60">
                Все готовые картины по номерам. Нажми на картину — можно открыть её на холсте, посмотреть таймлапс, сохранить или поделиться.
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
                    <button aria-label={`Открыть «${m.title}»`} key={m.key} type="button" onClick={() => setMuseumSel(m)} className="group grid min-w-0 gap-1.5 text-left">
                      <div className="aspect-square overflow-hidden rounded-2xl bg-ink ring-1 ring-white/15 transition group-hover:ring-gold">
                        {url && (
                          <img src={url} alt={m.title} style={{ imageRendering: 'pixelated' }} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <span className="truncate text-xs font-medium text-lilac">{m.title}</span>
                      <span className="text-xs text-lilac/60">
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
              className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-3 backdrop-blur-sm"
              style={{
                paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
                paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
              }}
              onClick={() => setMuseumSel(null)}
            >
              <div
                className="grid w-full max-w-[520px] gap-3 overflow-y-auto rounded-3xl bg-plum p-4 ring-1 ring-white/15"
                style={{
                  maxHeight: 'calc(100dvh - 1.5rem - env(safe-area-inset-top) - env(safe-area-inset-bottom))',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-hand text-2xl text-gold">{museumSel.title}</h3>
                    <p className="text-xs text-lilac/60">
                      {museumSel.size}×{museumSel.size} · {museumSel.colors} цв. · {fmtDate(museumSel.at)}
                      {museumSel.by ? ` · ${museumSel.by === me ? 'Ты' : 'Партнёр'}` : ''}
                    </p>
                  </div>
                  <button aria-label="Закрыть"
                    type="button"
                    onClick={() => setMuseumSel(null)}
                    className="shrink-0 rounded-full p-2 text-lilac/70 ring-1 ring-white/15 hover:text-lilac"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="relative mx-auto aspect-square w-full max-w-[min(100%,48dvh)] overflow-hidden rounded-2xl bg-ink ring-1 ring-white/15">
                  {timelapseActive ? (
                    <>
                      <canvas
                        ref={timelapseCanvasRef}
                        style={{ imageRendering: 'pixelated' }}
                        className="h-full w-full object-contain"
                      />
                      <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-full bg-black/75 px-3 py-1.5 text-xs text-gold">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full bg-gold transition-all duration-75"
                            style={{ width: `${timelapsePct}%` }}
                          />
                        </div>
                        <span className="tabular-nums font-semibold">{timelapsePct}%</span>
                      </div>
                    </>
                  ) : (
                    urlCache.get(museumSel.path) && (
                      <img
                        src={urlCache.get(museumSel.path)}
                        alt={museumSel.title}
                        style={{ imageRendering: 'pixelated' }}
                        className="h-full w-full object-contain"
                      />
                    )
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <button
                    type="button"
                    disabled={genBusy}
                    onClick={() => void openFromMuseum(museumSel, false)}
                    className="flex items-center gap-1.5 rounded-full bg-lilac px-3.5 py-2 font-semibold text-ink disabled:opacity-50"
                  >
                    <Paintbrush size={14} />
                    <span>Открыть</span>
                  </button>
                  <button
                    type="button"
                    disabled={genBusy}
                    onClick={() => void openFromMuseum(museumSel, true)}
                    className="flex items-center gap-1.5 rounded-full px-3.5 py-2 font-medium text-lilac ring-1 ring-white/20 hover:ring-gold disabled:opacity-50"
                  >
                    <RotateCcw size={14} />
                    <span>Заново</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startTimelapse(museumSel)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 font-semibold transition ${
                      timelapseActive ? 'bg-coral text-ink' : 'bg-gold text-ink'
                    }`}
                  >
                    {timelapseActive ? <Square size={13} className="fill-ink" /> : <Play size={13} className="fill-ink" />}
                    <span>{timelapseActive ? 'Стоп' : 'Таймлапс'}</span>
                  </button>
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
        <section className={card + ' grid min-w-0 gap-3.5'}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-hand text-3xl text-coral">Оставь каракулю</h2>
              <p className="text-xs text-lilac/60">
                {doodleSlot === 'shared'
                  ? 'Общий холст синхронизируется между вами автоматически в реальном времени'
                  : 'Личный рисунок — появится в твоей карточке на главной после отправки'}
              </p>
            </div>
            {doodleSlot === 'shared' && (
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-400/30">
                <span className={`h-2 w-2 rounded-full bg-emerald-400 ${liveSyncing ? 'animate-ping' : ''}`} />
                <span>{liveSyncing ? 'Синхрон…' : 'Live'}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => switchDoodleSlot('shared')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium ring-1 transition ${
                doodleSlot === 'shared'
                  ? 'bg-gold text-ink font-semibold ring-gold'
                  : 'bg-ink/60 text-lilac/80 ring-white/15'
              }`}
            >
              <Users size={13} />
              <span>Общая (вдвоём)</span>
            </button>
            <button
              type="button"
              onClick={() => switchDoodleSlot('mine')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium ring-1 transition ${
                doodleSlot === 'mine'
                  ? 'bg-coral text-ink font-semibold ring-coral'
                  : 'bg-ink/60 text-lilac/80 ring-white/15'
              }`}
            >
              <User size={13} />
              <span>Моя личная</span>
            </button>
            {partnerDoodle && (
              <button
                type="button"
                onClick={() =>
                  void loadDoodleIntoEditor(
                    partnerDoodle,
                    `partner:${partnerDoodle.updatedAt || '1'}`,
                    'Загружен рисунок от партнёра ♥'
                  )
                }
                className="flex items-center gap-1 rounded-full bg-ink/60 px-3 py-1.5 text-coral ring-1 ring-coral/35 transition hover:bg-coral/10"
              >
                <RotateCcw size={12} />
                <span>Открыть рисунок партнёра ♥</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex w-fit rounded-full bg-ink/65 p-0.5 text-xs ring-1 ring-white/15">
              <button
                type="button"
                onClick={() => switchDoodleKind('pixel')}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                  doodleKind === 'pixel' ? 'bg-lilac text-ink font-semibold' : 'text-lilac/70'
                }`}
              >
                <Grid3X3 size={13} />
                <span>Пиксель-арт</span>
              </button>
              <button
                type="button"
                onClick={() => switchDoodleKind('free')}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                  doodleKind === 'free' ? 'bg-lilac text-ink font-semibold' : 'text-lilac/70'
                }`}
              >
                <Paintbrush size={13} />
                <span>Свободно</span>
              </button>
            </div>

            {doodleKind === 'free' && (
              <button
                type="button"
                onClick={freeToPixelGrid}
                className="flex items-center gap-1.5 rounded-full bg-ink/65 px-3 py-1.5 text-xs font-medium text-gold ring-1 ring-gold/35 transition hover:bg-gold/10"
                title="Перенести рисунок в пиксельную сетку"
              >
                <RefreshCw size={12} />
                <span>В пиксели</span>
              </button>
            )}
          </div>

          <div className={doodleKind === 'pixel' ? 'grid min-w-0 gap-3' : 'hidden'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-ink/65 p-0.5 text-xs ring-1 ring-white/15" title="Размер сетки">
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

              <div className="flex flex-wrap items-center gap-1 text-xs">
                {([
                  ['pencil', 'Карандаш', Paintbrush],
                  ['eraser', 'Ластик', Eraser],
                  ['fill', 'Заливка', PaintBucket],
                  ['eyedropper', 'Пипетка', Pipette],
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
                  onClick={() => setPadMirror((m) => !m)}
                  title="Зеркальная симметрия по горизонтали"
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium ring-1 transition ${
                    padMirror ? 'bg-gold text-ink font-semibold ring-gold' : 'text-lilac/80 ring-white/15'
                  }`}
                >
                  <FlipHorizontal2 size={13} />
                  <span className="hidden sm:inline">Зеркало</span>
                </button>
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

            <div className="w-full min-w-0">
              <canvas
                ref={padCanvasRef}
                onPointerDown={onPadDown}
                onPointerMove={onPadMove}
                onPointerUp={onPadUp}
                onPointerCancel={onPadUp}
                style={{ touchAction: 'none', imageRendering: 'pixelated' }}
                className="mx-auto block aspect-square w-full max-w-[min(100%,60dvh)] cursor-crosshair select-none rounded-2xl bg-[#1A1128] ring-2 ring-white/15 sm:max-w-[600px]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {PIXEL_PALETTE.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    setPadColor(col);
                    setPadTool((t) => (t === 'eraser' || t === 'eyedropper' ? 'pencil' : t));
                  }}
                  style={{ backgroundColor: col }}
                  className={`h-7 w-7 rounded-lg transition ${
                    padColor === col && padTool !== 'eraser' && padTool !== 'eyedropper'
                      ? 'scale-110 ring-2 ring-white'
                      : 'ring-1 ring-white/25'
                  }`}
                />
              ))}
              <label className="ml-1 grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-lg ring-1 ring-white/25" title="Свой цвет">
                <input
                  type="color"
                  value={padColor}
                  onChange={(e) => {
                    setPadColor(e.target.value);
                    setPadTool((t) => (t === 'eraser' || t === 'eyedropper' ? 'pencil' : t));
                  }}
                  className="h-10 w-10 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>

          <div className={doodleKind === 'free' ? 'grid min-w-0 gap-3' : 'hidden'}>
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

            <div className="w-full min-w-0">
              <canvas
                ref={canvasRef}
                width={800}
                height={800}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                style={{ touchAction: 'none' }}
                className="mx-auto block aspect-square w-full max-w-[min(100%,60dvh)] cursor-crosshair rounded-3xl bg-[#1A1128] ring-2 ring-white/15 sm:max-w-[600px]"
              />
            </div>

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
              <span className="text-xs text-lilac/60">Размер</span>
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

          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={saveDoodlePng}
              className="flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-lilac ring-1 ring-white/20 hover:ring-gold"
            >
              <Download size={16} />
              <span>Сохранить</span>
            </button>
            <button
              type="button"
              onClick={() => void uploadDoodle('mine', false)}
              className="flex items-center justify-center gap-2 rounded-full bg-coral px-4 py-2.5 text-sm font-semibold text-ink shadow-sm transition active:scale-95"
            >
              <User size={16} />
              <span>Отправить как мою</span>
            </button>
            <button
              type="button"
              onClick={() => void uploadDoodle('shared', false)}
              className={btn + ' flex items-center justify-center gap-2 !bg-gold !text-ink'}
            >
              <Users size={16} />
              <span>В общую</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}