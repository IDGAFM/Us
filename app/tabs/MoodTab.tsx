import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  BatteryCharging,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CornerUpLeft,
  Heart,
  Mic,
  Pencil,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { VoicePill } from '../components/VoicePill';
import { PageGuide } from './PageGuide';
import { roomSocket, useLive } from '../shared/hooks';
import { formatSec, startCircleRecorder, startVoiceRecorder, type RecordedMedia } from '../shared/recorder';
import { type Mood, type VibeEntry, type VibeMap } from '../shared/types';
import { FX_ASSETS, type FxAsset } from '../shared/fxAssets';
import { btn, card, inp } from '../shared/ui';
import { urlCache } from '../shared/utils';
import { removeMedia, resolveUrls, uploadMedia } from '../../lib/mediaStorage';

type LiveVibeMap = Record<string, VibeEntry>;

type FilterId = 'none' | 'soft' | 'win98' | 'halftone' | 'dreamy' | 'overexp' | 'flash';

type MaskId = 'none' | 'glasses_star' | 'kiss_me' | 'oval_glasses' | 'mario';

type VibeGroup = 'all' | 'love' | 'cozy' | 'mood' | 'together';
type FeedFilter = 'all' | 'loved' | 'partner';

type Pt = { x: number; y: number };

type FaceGeometry = {
  leftEye: Pt;
  rightEye: Pt;
  noseTip: Pt;
  forehead: Pt;
  chin: Pt;
  mouth: Pt;
  leftCheek: Pt;
  rightCheek: Pt;
  anchors: Pt[]; // точки на коже для «поцелуев»
  oval: Pt[]; // контур лица
  angle: number;
  eyeDist: number;
  yaw: number; // поворот головы, примерно -0.6..0.6
  smiling: boolean;
};

type Grade = { b: number; c: number; s: number; gray?: number; sepia?: number };

type Look = {
  grade?: Grade;
  tint?: string;
  glow?: number;
  smooth?: number;
  bloom?: number;
  vignette?: number;
  grain?: number;
  grainPasses?: number;
  leak?: boolean;
  pixelate?: boolean;
  dots?: boolean;
  frame?: 'win98';
};

// Цвет считаем сами по пикселям (ctx.filter в Safari/iOS не работает)
const LOOKS: Record<FilterId, Look> = {
  none: {},
  soft: { grade: { b: 1.04, c: 1.03, s: 1.1 } },
  win98: {
    grade: { b: 1.04, c: 1.12, s: 0.85, sepia: 0.12 },
    tint: 'rgba(150, 200, 170, 0.12)',
    pixelate: true,
    frame: 'win98',
  },
  halftone: {
    grade: { b: 1.2, c: 0.78, s: 1, gray: 0.4 },
    tint: 'rgba(110, 125, 210, 0.3)',
    dots: true,
  },
  dreamy: {
    grade: { b: 1.12, c: 0.92, s: 1.08 },
    tint: 'rgba(255, 200, 215, 0.1)',
    glow: 0.5,
    smooth: 0.6,
    bloom: 0.35,
  },
  overexp: {
    grade: { b: 1.3, c: 0.86, s: 0.95 },
    glow: 0.45,
    bloom: 0.75,
  },
  flash: {
    grade: { b: 1.1, c: 1.25, s: 1.35 },
    tint: 'rgba(255, 110, 110, 0.1)',
    grain: 0.5,
    grainPasses: 3,
    vignette: 0.18,
  },
};

// Список эффектов для карусели как в TikTok: эффект = цветокор + маска
const EFFECTS: { id: string; label: string; filter: FilterId; mask: MaskId }[] = [
  { id: 'none', label: 'Без эффекта', filter: 'none', mask: 'none' },
  { id: 'glasses', label: 'Glasses', filter: 'soft', mask: 'glasses_star' },
  { id: 'kiss_me', label: 'kiss me', filter: 'soft', mask: 'kiss_me' },
  { id: 'my_computer', label: 'My Computer', filter: 'win98', mask: 'none' },
  { id: 'dreamy', label: 'Дымка', filter: 'dreamy', mask: 'none' },
  { id: 'overexp', label: 'Пересвет', filter: 'overexp', mask: 'none' },
  { id: 'tipsy', label: 'Tipsy', filter: 'flash', mask: 'none' },
  { id: 'halftone', label: 'Halftone', filter: 'halftone', mask: 'oval_glasses' },
  { id: 'nerd', label: 'Очки', filter: 'soft', mask: 'oval_glasses' },
  { id: 'mario', label: 'Mario', filter: 'soft', mask: 'mario' },
];

export const EMOJI = ['❤️', '🥰', '😘', '🥺', '🤗', '😴', '😢', '🔥', '💭'];
export const QUICK_TAGS = [
  'Скучаю 🥺',
  'Обнимаю 🤗',
  'Думаю о тебе 💭',
  'Хорошего дня ✨',
  'Устал(а) 😴',
  'Люблю ❤️',
];

const VIBE_GROUPS: { id: VibeGroup; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'love', label: '💕 Нежность' },
  { id: 'cozy', label: '🧸 Уют' },
  { id: 'mood', label: '🔋 Состояние' },
  { id: 'together', label: '🎮 Вместе' },
];

const VIBE_ITEMS: { label: string; group: Exclude<VibeGroup, 'all'> }[] = [
  { label: '🫂 Хочу обнимашек', group: 'love' },
  { label: '🥺 Хочу тебя рядом', group: 'love' },
  { label: '⏳ Почему время так тянется', group: 'love' },
  { label: '💭 Думаю о тебе', group: 'love' },
  { label: '💋 Срочно нужен поцелуй', group: 'love' },
  { label: '💔 Безумно скучаю', group: 'love' },
  { label: '🛌 Хочу уснуть вместе', group: 'cozy' },
  { label: '🫂 Просто полежать рядом', group: 'cozy' },
  { label: '😴 Вырубаюсь', group: 'cozy' },
  { label: '🍵 Пью чай и чиллю', group: 'cozy' },
  { label: '🥟 Завернулся в плед', group: 'cozy' },
  { label: '🪫 Устал(а)', group: 'mood' },
  { label: '🔇 Батарейка на нуле', group: 'mood' },
  { label: '🍜 Хочу вкусняшку', group: 'mood' },
  { label: '💻 В делах, но на связи', group: 'mood' },
  { label: '✨ На отличном вайбе', group: 'mood' },
  { label: '🎮 Готов играть', group: 'together' },
  { label: '🎬 Залипнуть в кино', group: 'together' },
  { label: '💬 Хочу поболтать', group: 'together' },
  { label: '📞 Созвонимся?', group: 'together' },
  { label: '🎧 Залипаю в музыку', group: 'together' },
];

export const VIBE_MODES = VIBE_ITEMS.map((item) => item.label) as unknown as readonly string[];

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startMsg) / 86400000);
  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

function agoLabel(iso?: string) {
  if (!iso) return '';
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'только что';
  if (mins < 60) return `${mins} мин назад`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ч назад`;
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function batteryGradient(pct: number) {
  if (pct <= 20) return 'from-rose-500 to-coral';
  if (pct <= 55) return 'from-coral to-gold';
  return 'from-gold via-emerald-400 to-teal-300';
}

function parseMoodReply(body: string): { quote?: string; text: string } {
  const match = body.match(/^↩ «([^»]+)»\n([\s\S]*)$/);
  if (!match) return { text: body };
  return { quote: match[1], text: match[2] };
}

let landmarkerPromise: Promise<any> | null = null;
function getFaceLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
      const vision = await dynamicImport(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm'
      );
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      return await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
      });
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getGrainCanvas() {
  if (cachedGrainCanvas || typeof document === 'undefined') return cachedGrainCanvas;
  const gc = document.createElement('canvas');
  gc.width = 128;
  gc.height = 128;
  const gctx = gc.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 28;
    }
    gctx.putImageData(img, 0, 0);
  }
  cachedGrainCanvas = gc;
  return gc;
}

const OVAL_IDX = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150,
  136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
// точки на коже: лоб, скулы, щёки, челюсть
const KISS_IDX = [151, 108, 337, 116, 345, 50, 280, 205, 425, 138, 367];
const KISS_SPEC: { s: number; r: number }[] = [
  { s: 0.36, r: -0.35 },
  { s: 0.3, r: 0.5 },
  { s: 0.32, r: -0.2 },
  { s: 0.4, r: 0.45 },
  { s: 0.38, r: -0.5 },
  { s: 0.36, r: 0.25 },
  { s: 0.34, r: -0.3 },
  { s: 0.32, r: 0.6 },
  { s: 0.34, r: -0.55 },
  { s: 0.3, r: 0.3 },
  { s: 0.3, r: -0.2 },
];
const KISS_ORDER = [3, 4, 5, 6, 0, 2, 1, 7, 8, 9, 10];

// true — рисуем для фото/превью: всё сразу видно, без анимации
let fxFrozen = false;

function defaultFaceGeometry(w: number, h: number): FaceGeometry {
  const d = w * 0.24;
  const ex = w * 0.5;
  const ey = h * 0.44;
  const L = (x: number, y: number): Pt => ({ x: ex + x * d, y: ey + y * d });
  const oval = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2 - Math.PI / 2;
    return L(Math.cos(a) * 1.15, 0.5 + Math.sin(a) * 1.45);
  });
  return {
    leftEye: L(-0.5, 0),
    rightEye: L(0.5, 0),
    noseTip: L(0, 0.55),
    forehead: L(0, -0.8),
    chin: L(0, 1.7),
    mouth: L(0, 1.15),
    leftCheek: L(-0.7, 0.65),
    rightCheek: L(0.7, 0.65),
    anchors: [
      L(0, -0.75),
      L(-0.45, -0.62),
      L(0.45, -0.62),
      L(-0.85, 0.3),
      L(0.85, 0.3),
      L(-0.6, 0.55),
      L(0.6, 0.55),
      L(-0.5, 0.9),
      L(0.5, 0.9),
      L(-0.7, 1.2),
      L(0.7, 1.2),
    ],
    oval,
    angle: 0,
    eyeDist: d,
    yaw: 0,
    smiling: false,
  };
}

function extractFaceGeometry(
  result: any,
  offsetX: number,
  offsetY: number,
  drawW: number,
  drawH: number,
  mirror: boolean
): FaceGeometry | null {
  const lm = result?.faceLandmarks?.[0];
  if (!lm || lm.length < 468) return null;

  const toPt = (idx: number): Pt => {
    const p = lm[idx];
    const nx = mirror ? 1 - p.x : p.x;
    return { x: offsetX + nx * drawW, y: offsetY + p.y * drawH };
  };
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });

  const e1 = mid(toPt(33), toPt(133));
  const e2 = mid(toPt(362), toPt(263));
  const [leftEye, rightEye] = e1.x <= e2.x ? [e1, e2] : [e2, e1];
  const c1 = toPt(50);
  const c2 = toPt(280);
  const [leftCheek, rightCheek] = c1.x <= c2.x ? [c1, c2] : [c2, c1];

  const noseTip = toPt(1);
  const angle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const eyeDist = Math.max(24, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));
  const em = mid(leftEye, rightEye);
  const yawRaw = ((noseTip.x - em.x) * Math.cos(angle) + (noseTip.y - em.y) * Math.sin(angle)) / eyeDist;

  const cats = result?.faceBlendshapes?.[0]?.categories || [];
  const smileScore =
    (cats.find((c: any) => c.categoryName === 'mouthSmileLeft')?.score || 0) +
    (cats.find((c: any) => c.categoryName === 'mouthSmileRight')?.score || 0);

  return {
    leftEye,
    rightEye,
    noseTip,
    forehead: toPt(10),
    chin: toPt(152),
    mouth: toPt(13),
    leftCheek,
    rightCheek,
    anchors: KISS_IDX.map(toPt),
    oval: OVAL_IDX.map(toPt),
    angle,
    eyeDist,
    yaw: Math.max(-0.6, Math.min(0.6, yawRaw)),
    smiling: smileScore > 0.75,
  };
}

function smoothFace(prev: FaceGeometry | null, next: FaceGeometry): FaceGeometry {
  if (!prev || prev.anchors.length !== next.anchors.length || prev.oval.length !== next.oval.length) return next;
  const k = 0.45;
  const lerp = (a: number, b: number) => a + (b - a) * k;
  const lp = (a: Pt, b: Pt): Pt => ({ x: lerp(a.x, b.x), y: lerp(a.y, b.y) });
  return {
    leftEye: lp(prev.leftEye, next.leftEye),
    rightEye: lp(prev.rightEye, next.rightEye),
    noseTip: lp(prev.noseTip, next.noseTip),
    forehead: lp(prev.forehead, next.forehead),
    chin: lp(prev.chin, next.chin),
    mouth: lp(prev.mouth, next.mouth),
    leftCheek: lp(prev.leftCheek, next.leftCheek),
    rightCheek: lp(prev.rightCheek, next.rightCheek),
    anchors: next.anchors.map((p, i) => lp(prev.anchors[i], p)),
    oval: next.oval.map((p, i) => lp(prev.oval[i], p)),
    angle: lerp(prev.angle, next.angle),
    eyeDist: lerp(prev.eyeDist, next.eyeDist),
    yaw: lerp(prev.yaw, next.yaw),
    smiling: next.smiling,
  };
}

function mapFace(f: FaceGeometry, fn: (p: Pt) => Pt, k: number): FaceGeometry {
  return {
    ...f,
    leftEye: fn(f.leftEye),
    rightEye: fn(f.rightEye),
    noseTip: fn(f.noseTip),
    forehead: fn(f.forehead),
    chin: fn(f.chin),
    mouth: fn(f.mouth),
    leftCheek: fn(f.leftCheek),
    rightCheek: fn(f.rightCheek),
    anchors: f.anchors.map(fn),
    oval: f.oval.map(fn),
    eyeDist: f.eyeDist * k,
  };
}

const scaleFace = (f: FaceGeometry, k: number) => mapFace(f, (p) => ({ x: p.x * k, y: p.y * k }), k);

// переводим координаты лица из «полного кадра» в область камеры внутри рамки
function remapFace(
  f: FaceGeometry,
  srcW: number,
  srcH: number,
  w: number,
  h: number,
  R: { x: number; y: number; w: number; h: number }
) {
  const k = Math.max(R.w / srcW, R.h / srcH) / Math.max(w / srcW, h / srcH);
  const cx = R.x + R.w / 2;
  const cy = R.y + R.h / 2;
  return mapFace(f, (p) => ({ x: cx + (p.x - w / 2) * k, y: cy + (p.y - h / 2) * k }), k);
}

const mkCanvas = () => document.createElement('canvas');
const eyeMidOf = (f: FaceGeometry): Pt => ({
  x: (f.leftEye.x + f.rightEye.x) / 2,
  y: (f.leftEye.y + f.rightEye.y) / 2,
});

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ───── цвет по пикселям ─────
function gradeRegion(ctx: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }, g: Grade) {
  const x = Math.max(0, Math.floor(R.x));
  const y = Math.max(0, Math.floor(R.y));
  const w = Math.min(ctx.canvas.width - x, Math.ceil(R.w));
  const h = Math.min(ctx.canvas.height - y, Math.ceil(R.h));
  if (w <= 0 || h <= 0) return;
  const img = ctx.getImageData(x, y, w, h);
  const d = img.data;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) lut[i] = ((i / 255) * g.b - 0.5) * g.c * 255 + 127.5;
  const gray = g.gray || 0;
  const sepia = g.sepia || 0;
  for (let i = 0; i < d.length; i += 4) {
    let r = lut[d[i]];
    let gg = lut[d[i + 1]];
    let b = lut[d[i + 2]];
    if (g.s !== 1 || gray) {
      const l = 0.299 * r + 0.587 * gg + 0.114 * b;
      const s = g.s * (1 - gray);
      r = l + (r - l) * s;
      gg = l + (gg - l) * s;
      b = l + (b - l) * s;
    }
    if (sepia) {
      const sr = 0.393 * r + 0.769 * gg + 0.189 * b;
      const sg = 0.349 * r + 0.686 * gg + 0.168 * b;
      const sb = 0.272 * r + 0.534 * gg + 0.131 * b;
      r += (sr - r) * sepia;
      gg += (sg - gg) * sepia;
      b += (sb - b) * sepia;
    }
    d[i] = r;
    d[i + 1] = gg;
    d[i + 2] = b;
  }
  ctx.putImageData(img, x, y);
}

// ───── размытие без ctx.filter: уменьшили и растянули ─────
let blurS: HTMLCanvasElement | null = null;
let blurL: HTMLCanvasElement | null = null;
function makeBlur(ctx: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }, shrink: number) {
  const sw = Math.max(4, Math.round(R.w / shrink));
  const sh = Math.max(4, Math.round(R.h / shrink));
  const lw = Math.max(3, Math.round(sw / 2));
  const lh = Math.max(3, Math.round(sh / 2));
  blurS = blurS || mkCanvas();
  blurL = blurL || mkCanvas();
  blurS.width = sw;
  blurS.height = sh;
  blurL.width = lw;
  blurL.height = lh;
  const s = blurS.getContext('2d')!;
  const l = blurL.getContext('2d')!;
  s.imageSmoothingEnabled = true;
  s.imageSmoothingQuality = 'high';
  l.imageSmoothingEnabled = true;
  l.imageSmoothingQuality = 'high';
  s.drawImage(ctx.canvas, R.x, R.y, R.w, R.h, 0, 0, sw, sh);
  l.drawImage(blurS, 0, 0, lw, lh);
  s.clearRect(0, 0, sw, sh);
  s.drawImage(blurL, 0, 0, sw, sh);
  return blurS;
}

let skinMask: HTMLCanvasElement | null = null;
let skinSoft: HTMLCanvasElement | null = null;
let skinLayer: HTMLCanvasElement | null = null;
function smoothSkin(
  ctx: CanvasRenderingContext2D,
  R: { x: number; y: number; w: number; h: number },
  face: FaceGeometry,
  amount: number
) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const blur = makeBlur(ctx, R, 4);
  skinMask = skinMask || mkCanvas();
  skinSoft = skinSoft || mkCanvas();
  skinLayer = skinLayer || mkCanvas();
  skinMask.width = W;
  skinMask.height = H;
  skinLayer.width = W;
  skinLayer.height = H;
  const m = skinMask.getContext('2d')!;
  m.fillStyle = '#fff';
  m.beginPath();
  face.oval.forEach((p, i) => (i ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y)));
  m.closePath();
  m.fill();

  const sw = Math.max(6, Math.round(W / 10));
  const sh = Math.max(6, Math.round(H / 10));
  skinSoft.width = sw;
  skinSoft.height = sh;
  const s = skinSoft.getContext('2d')!;
  s.imageSmoothingQuality = 'high';
  s.drawImage(skinMask, 0, 0, sw, sh);

  const l = skinLayer.getContext('2d')!;
  l.imageSmoothingEnabled = true;
  l.imageSmoothingQuality = 'high';
  l.drawImage(blur, R.x, R.y, R.w, R.h);
  l.globalCompositeOperation = 'destination-in';
  l.drawImage(skinSoft, 0, 0, sw, sh, 0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = amount;
  ctx.drawImage(skinLayer, 0, 0);
  ctx.restore();
}

// ───── Win98 ─────
const WIN98 = { x: 0.035, y: 0.215, w: 0.93, h: 0.685 };
function contentRect(L: Look, w: number, h: number) {
  if (L.frame === 'win98') return { x: WIN98.x * w, y: WIN98.y * h, w: WIN98.w * w, h: WIN98.h * h };
  return { x: 0, y: 0, w, h };
}

let pixCanvas: HTMLCanvasElement | null = null;
function drawPixelated(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  R: { x: number; y: number; w: number; h: number },
  mirror: boolean
) {
  const tw = 72;
  const th = Math.max(8, Math.round((tw * R.h) / R.w));
  pixCanvas = pixCanvas || mkCanvas();
  pixCanvas.width = tw;
  pixCanvas.height = th;
  const p = pixCanvas.getContext('2d');
  if (!p) return;
  const cover = Math.max(tw / srcW, th / srcH);
  const dw = srcW * cover;
  const dh = srcH * cover;
  if (mirror) {
    p.translate(tw, 0);
    p.scale(-1, 1);
  }
  p.drawImage(source, (tw - dw) / 2, (th - dh) / 2, dw, dh);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pixCanvas, R.x, R.y, R.w, R.h);
  ctx.restore();
}

function drawWin98Chrome(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const u = w / 320;
  const cx = WIN98.x * w;
  const cy = WIN98.y * h;
  const cw = WIN98.w * w;
  const ch = WIN98.h * h;
  const FONT = `'MS Sans Serif', Tahoma, Arial, sans-serif`;

  const bevel = (x: number, y: number, bw: number, bh: number, raised: boolean) => {
    const t = Math.max(1, u * 2);
    ctx.fillStyle = raised ? '#ffffff' : '#808080';
    ctx.fillRect(x, y, bw, t);
    ctx.fillRect(x, y, t, bh);
    ctx.fillStyle = raised ? '#808080' : '#ffffff';
    ctx.fillRect(x, y + bh - t, bw, t);
    ctx.fillRect(x + bw - t, y, t, bh);
  };

  ctx.save();
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(0, 0, w, cy);
  ctx.fillRect(0, cy + ch, w, h - cy - ch);
  ctx.fillRect(0, cy, cx, ch);
  ctx.fillRect(cx + cw, cy, w - cx - cw, ch);
  bevel(0, 0, w, h, true);

  const tx = 4 * u;
  const ty = 4 * u;
  const tw = w - 8 * u;
  const th = 34 * u;
  const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0);
  tg.addColorStop(0, '#0a0ab4');
  tg.addColorStop(1, '#1a8ae0');
  ctx.fillStyle = tg;
  ctx.fillRect(tx, ty, tw, th);

  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(tx + 6 * u, ty + 7 * u, 22 * u, 17 * u);
  ctx.fillStyle = '#3a7bd5';
  ctx.fillRect(tx + 9 * u, ty + 10 * u, 16 * u, 10 * u);
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(tx + 11 * u, ty + 24 * u, 12 * u, 4 * u);

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(18 * u)}px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('My Computer', tx + 36 * u, ty + th / 2 + u);

  const bw = 28 * u;
  const bh = 26 * u;
  const by = ty + 4 * u;
  const closeX = tx + tw - 4 * u - bw;
  const maxX = closeX - bw - 4 * u;
  const minX = maxX - bw;
  for (const bx of [minX, maxX, closeX]) {
    ctx.fillStyle = '#c0c0c0';
    ctx.fillRect(bx, by, bw, bh);
    bevel(bx, by, bw, bh, true);
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(minX + 8 * u, by + bh - 9 * u, 11 * u, 3 * u);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = Math.max(1, u * 1.5);
  ctx.strokeRect(maxX + 8 * u, by + 7 * u, 12 * u, 11 * u);
  ctx.fillRect(maxX + 8 * u, by + 7 * u, 12 * u, 3 * u);
  ctx.lineWidth = Math.max(1.5, u * 2.5);
  ctx.beginPath();
  ctx.moveTo(closeX + 8 * u, by + 7 * u);
  ctx.lineTo(closeX + bw - 8 * u, by + bh - 7 * u);
  ctx.moveTo(closeX + bw - 8 * u, by + 7 * u);
  ctx.lineTo(closeX + 8 * u, by + bh - 7 * u);
  ctx.stroke();

  ctx.font = `${Math.round(18 * u)}px ${FONT}`;
  ctx.fillStyle = '#000';
  let mx = 12 * u;
  const my = ty + th + 15 * u;
  for (const item of ['File', 'Edit', 'View', 'Help']) {
    ctx.fillText(item, mx, my);
    const first = ctx.measureText(item[0]).width;
    ctx.fillRect(mx, my + 9 * u, first, Math.max(1, u * 1.2));
    mx += ctx.measureText(item).width + 24 * u;
  }

  bevel(cx - 2 * u, cy - 2 * u, cw + 4 * u, ch + 4 * u, false);

  const sy = cy + ch + 5 * u;
  const sh = h - sy - 5 * u;
  bevel(4 * u, sy, w * 0.58, sh, false);
  bevel(4 * u + w * 0.58 + 3 * u, sy, w - 8 * u - w * 0.58 - 3 * u, sh, false);
  ctx.fillStyle = '#000';
  ctx.font = `${Math.round(17 * u)}px ${FONT}`;
  ctx.fillText('1 object(s)', 12 * u, sy + sh / 2 + u);

  ctx.strokeStyle = '#808080';
  ctx.lineWidth = Math.max(1, u * 1.5);
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(w - 6 * u - i * 5 * u, h - 6 * u);
    ctx.lineTo(w - 6 * u, h - 6 * u - i * 5 * u);
    ctx.stroke();
  }
  ctx.restore();
}

const dotTiles = new Map<number, HTMLCanvasElement>();
function getDotTile(cell: number) {
  let t = dotTiles.get(cell);
  if (t) return t;
  t = mkCanvas();
  t.width = cell;
  t.height = cell;
  const c = t.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, cell, cell);
  c.fillStyle = 'rgb(70, 80, 140)';
  c.beginPath();
  c.arc(cell / 2, cell / 2, cell * 0.28, 0, Math.PI * 2);
  c.fill();
  dotTiles.set(cell, t);
  return t;
}

// ───── МАСКИ ─────
const easeOutBack = (p: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};

// Пиксельная звёздочка с мордочкой
const STAR_PIXELS = [
  '......#......',
  '.....#W#.....',
  '.....#W#.....',
  '....#WWW#....',
  '....#WWW#....',
  '####WWWWW####',
  '#WWWWWWWWWWW#',
  '.#WWEWWWEWW#.',
  '..#WEWWWEW#..',
  '..#WWEEEWW#..',
  '.#WWWWWWWWW#.',
  '#WWWW###WWWW#',
  '#WWW#...#WWW#',
  '.###.....###.',
];

function drawPixelStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, px: number, rot: number) {
  const cols = STAR_PIXELS[0].length;
  const rows = STAR_PIXELS.length;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const x0 = (-cols * px) / 2;
  const y0 = (-rows * px) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = STAR_PIXELS[r][c];
      if (ch === '.') continue;
      ctx.fillStyle = ch === 'W' ? '#ffffff' : '#101010';
      ctx.fillRect(x0 + c * px, y0 + r * px, px + 0.6, px + 0.6);
    }
  }
  ctx.restore();
}

// Значок «злюсь» 💢 — четыре дуги-полумесяца
function drawAnger(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(206, 72, 68, 0.95)';
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * s * 0.16, sy * s);
      ctx.quadraticCurveTo(sx * s * 0.12, sy * s * 0.12, sx * s, sy * s * 0.16);
      ctx.quadraticCurveTo(sx * s * 0.6, sy * s * 0.6, sx * s * 0.16, sy * s);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// ───── картинки-спрайты для масок ─────
const fxImgCache = new Map<string, HTMLImageElement>();
function fxImage(a: FxAsset): HTMLImageElement | null {
  let im = fxImgCache.get(a.src);
  if (!im) {
    im = new Image();
    im.src = a.src;
    fxImgCache.set(a.src, im);
  }
  return im.complete && im.naturalWidth > 0 ? im : null;
}
if (typeof window !== 'undefined') {
  [
    FX_ASSETS.glasses,
    FX_ASSETS.oval,
    FX_ASSETS.anger,
    FX_ASSETS.star,
    FX_ASSETS.cap,
    FX_ASSETS.mustache,
    ...FX_ASSETS.kiss,
  ].forEach(fxImage);
}

// Рисуем спрайт так, чтобы его якорь (ax, ay) оказался в точке (cx, cy), ширина — wTarget
function drawSprite(
  ctx: CanvasRenderingContext2D,
  a: FxAsset,
  cx: number,
  cy: number,
  wTarget: number,
  rot: number,
  opts?: { smooth?: boolean; alpha?: number; blend?: GlobalCompositeOperation }
): boolean {
  const im = fxImage(a);
  if (!im) return false;
  const k = wTarget / a.w;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.imageSmoothingEnabled = opts?.smooth !== false;
  ctx.imageSmoothingQuality = 'high';
  if (opts?.alpha != null) ctx.globalAlpha = Math.max(0, Math.min(1, opts.alpha));
  if (opts?.blend) ctx.globalCompositeOperation = opts.blend;
  ctx.drawImage(im, -a.ax * k, -a.ay * k, a.w * k, a.h * k);
  ctx.restore();
  return true;
}

// Очки-картинка: центр между линзами ставим между глазами, масштаб по расстоянию между глазами
function drawGlassesSprite(ctx: CanvasRenderingContext2D, face: FaceGeometry, a: FxAsset, mul: number, shadow: boolean) {
  if (!fxImage(a)) return false;
  const d = face.eyeDist;
  const mid = eyeMidOf(face);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(face.angle);
  ctx.translate(face.yaw * d * 0.2, d * 0.03);
  ctx.scale(1 - Math.abs(face.yaw) * 0.3, 1);
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = d * 0.07;
    ctx.shadowOffsetY = d * 0.035;
  }
  const k = (d / a.ref) * mul;
  drawSprite(ctx, a, 0, 0, a.w * k, 0);
  ctx.restore();
  return true;
}

function drawBoldGlasses(ctx: CanvasRenderingContext2D, face: FaceGeometry) {
  if (drawGlassesSprite(ctx, face, FX_ASSETS.glasses, 1.2, true)) return;
  const d = face.eyeDist;
  const mid = eyeMidOf(face);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(face.angle);
  ctx.translate(face.yaw * d * 0.2, 0);
  ctx.scale(1 - Math.abs(face.yaw) * 0.3, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const lw = d * 0.86;
  const lh = d * 0.7;
  const rad = d * 0.17;
  const thick = d * 0.085;
  const ly = d * 0.02 - lh / 2;

  // дужки уходят за уши
  ctx.strokeStyle = '#0b0b0d';
  ctx.lineWidth = thick * 0.75;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * (d * 0.5 + lw / 2 - thick * 0.3), -lh * 0.2);
    ctx.lineTo(dir * (d * 0.5 + lw / 2 + d * 0.4), -lh * 0.16 + d * 0.04);
    ctx.stroke();
  }

  // тень оправы на лице
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = d * 0.07;
  ctx.shadowOffsetY = d * 0.035;
  ctx.strokeStyle = '#0b0b0d';
  ctx.lineWidth = thick;
  for (const dir of [-1, 1]) {
    const lx = dir * d * 0.5 - lw / 2;
    ctx.beginPath();
    rr(ctx, lx, ly, lw, lh, rad);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // переносица
  ctx.lineWidth = thick * 0.8;
  ctx.beginPath();
  ctx.moveTo(-(d * 0.5 - lw / 2) + thick * 0.3, -d * 0.05);
  ctx.quadraticCurveTo(0, -d * 0.17, d * 0.5 - lw / 2 - thick * 0.3, -d * 0.05);
  ctx.stroke();

  for (const dir of [-1, 1]) {
    const lx = dir * d * 0.5 - lw / 2;
    // блик на стекле
    ctx.save();
    ctx.beginPath();
    rr(ctx, lx + thick * 0.4, ly + thick * 0.4, lw - thick * 0.8, lh - thick * 0.8, rad * 0.7);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.moveTo(lx + lw * 0.16, ly);
    ctx.lineTo(lx + lw * 0.38, ly);
    ctx.lineTo(lx + lw * 0.1, ly + lh);
    ctx.lineTo(lx - lw * 0.12, ly + lh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // светлая кромка сверху оправы
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(1, thick * 0.12);
    ctx.beginPath();
    ctx.moveTo(lx + rad * 0.8, ly - thick * 0.28);
    ctx.lineTo(lx + lw - rad * 0.8, ly - thick * 0.28);
    ctx.stroke();

    // металлическая «заклёпка» на внешнем углу
    const rx = dir * d * 0.5 + dir * (lw / 2 - rad * 0.15);
    const ry = ly + rad * 0.15;
    const st = d * 0.048;
    ctx.fillStyle = '#e9e9f0';
    ctx.strokeStyle = '#8d8d98';
    ctx.lineWidth = Math.max(1, d * 0.008);
    ctx.beginPath();
    ctx.moveTo(rx, ry - st);
    ctx.lineTo(rx + st, ry);
    ctx.lineTo(rx, ry + st);
    ctx.lineTo(rx - st, ry);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawOvalGlasses(ctx: CanvasRenderingContext2D, face: FaceGeometry) {
  if (drawGlassesSprite(ctx, face, FX_ASSETS.oval, 1.05, false)) return;
  const d = face.eyeDist;
  const mid = eyeMidOf(face);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(face.angle);
  ctx.translate(face.yaw * d * 0.2, 0);
  ctx.scale(1 - Math.abs(face.yaw) * 0.3, 1);
  ctx.lineCap = 'round';
  const lw = d * 0.84;
  const lh = d * 0.52;
  ctx.strokeStyle = '#161826';
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = Math.max(2, d * 0.045);
  for (const dir of [-1, 1]) {
    const tilt = -dir * 0.17;
    const cx = dir * d * 0.5;
    ctx.beginPath();
    ctx.ellipse(cx, d * 0.05, lw / 2, lh / 2, tilt, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(1.5, d * 0.022);
    ctx.beginPath();
    ctx.ellipse(cx, d * 0.05, lw / 2 - d * 0.08, lh / 2 - d * 0.08, tilt, Math.PI * 1.05, Math.PI * 1.42);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(cx + dir * (lw / 2 - d * 0.02), -d * 0.03);
    ctx.lineTo(cx + dir * (lw / 2 + d * 0.32), -d * 0.09);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-d * 0.5 + lw / 2 - d * 0.02, 0);
  ctx.quadraticCurveTo(0, -d * 0.1, d * 0.5 - lw / 2 + d * 0.02, 0);
  ctx.stroke();
  ctx.restore();
}

// Отпечаток помады (форма «бантик Купидона» + нижняя губа)
function lipPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.bezierCurveTo(-w * 0.32, -h * 0.52, -w * 0.14, -h * 0.55, -w * 0.05, -h * 0.3);
  ctx.quadraticCurveTo(0, -h * 0.22, w * 0.05, -h * 0.3);
  ctx.bezierCurveTo(w * 0.14, -h * 0.55, w * 0.32, -h * 0.52, w / 2, 0);
  ctx.bezierCurveTo(w * 0.34, h * 0.78, -w * 0.34, h * 0.78, -w / 2, 0);
  ctx.closePath();
}

function drawKiss(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number, alpha: number) {
  const w = s;
  const h = s * 0.6;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  ctx.globalCompositeOperation = 'multiply';
  ctx.shadowColor = 'rgba(170, 20, 40, 0.55)';
  ctx.shadowBlur = w * 0.14;
  const g = ctx.createRadialGradient(0, h * 0.1, w * 0.05, 0, h * 0.1, w * 0.62);
  g.addColorStop(0, 'rgba(178, 22, 40, 0.92)');
  g.addColorStop(1, 'rgba(214, 52, 66, 0.8)');
  ctx.fillStyle = g;
  lipPath(ctx, w, h);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  // фактура губ: тонкие вертикальные штрихи
  ctx.save();
  lipPath(ctx, w, h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(80, 0, 14, 0.28)';
  ctx.lineWidth = Math.max(0.6, w * 0.012);
  for (let i = -6; i <= 6; i++) {
    const px = i * w * 0.075;
    ctx.beginPath();
    ctx.moveTo(px, -h * 0.5);
    ctx.quadraticCurveTo(px * 1.08, 0, px * 1.15, h * 0.8);
    ctx.stroke();
  }
  ctx.restore();

  // щель между губами
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(70, 0, 12, 0.6)';
  ctx.lineWidth = Math.max(1, w * 0.04);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, h * 0.02);
  ctx.quadraticCurveTo(0, h * 0.14, w * 0.44, h * 0.02);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 190, 200, 0.3)';
  ctx.lineWidth = Math.max(0.8, w * 0.02);
  ctx.beginPath();
  ctx.moveTo(-w * 0.36, h * 0.1);
  ctx.quadraticCurveTo(0, h * 0.22, w * 0.36, h * 0.1);
  ctx.stroke();
  ctx.restore();
}

function drawKissMe(ctx: CanvasRenderingContext2D, face: FaceGeometry, t: number) {
  const d = face.eyeDist;
  const n = KISS_ORDER.length;
  const step = 0.28;
  const hold = 2.4;
  const fade = 0.5;
  const showEnd = n * step + 0.25 + hold;
  const ct = fxFrozen ? 0 : t % (showEnd + fade);
  KISS_ORDER.forEach((ai, order) => {
    const a = face.anchors[ai];
    const spec = KISS_SPEC[ai];
    if (!a || !spec) return;
    const p = fxFrozen ? 1 : Math.min(1, Math.max(0, (ct - order * step) / 0.22));
    if (p <= 0) return;
    let alpha = 1;
    if (!fxFrozen && ct > showEnd) alpha = 1 - (ct - showEnd) / fade;
    const sc = easeOutBack(p);
    // ближе к краю лица отпечаток чуть сжимается — как будто поворачивается
    const fa = alpha * Math.min(1, p * 1.4);
    const asset = FX_ASSETS.kiss[ai % FX_ASSETS.kiss.length];
    const wk = spec.s * d * 1.35 * sc;
    if (!drawSprite(ctx, asset, a.x, a.y, wk, spec.r + face.angle, { alpha: 0.92 * fa, blend: 'multiply' })) {
      drawKiss(ctx, a.x, a.y, spec.s * d * 1.3 * sc, spec.r + face.angle, fa);
    }
  });
}

function drawArMask(ctx: CanvasRenderingContext2D, mask: MaskId, face: FaceGeometry) {
  if (mask === 'none') return;
  const t = fxFrozen ? 0.4 : performance.now() / 1000;
  const d = face.eyeDist;
  const mid = eyeMidOf(face);
  ctx.save();

  if (mask === 'glasses_star') {
    // звёздочка у подбородка: качается и подпрыгивает
    const bob = Math.sin(t * 4) * d * 0.025;
    const wob = Math.sin(t * 3) * 0.1;
    if (!drawSprite(ctx, FX_ASSETS.star, face.chin.x, face.chin.y + d * 0.14 + bob, d * 0.72, face.angle + wob, { smooth: false })) {
      drawPixelStar(ctx, face.chin.x, face.chin.y + d * 0.14 + bob, d * 0.046, face.angle + wob);
    }

    drawBoldGlasses(ctx, face);

    // значок злости пульсирует у виска
    const pulse = 1 + Math.sin(t * 7) * 0.1;
    ctx.save();
    ctx.translate(mid.x, mid.y);
    ctx.rotate(face.angle);
    if (!drawSprite(ctx, FX_ASSETS.anger, d * 1.36, -d * 0.55, d * 0.74 * pulse, 0.18)) {
      drawAnger(ctx, d * 1.36, -d * 0.55, d * 0.33 * pulse, 0.18);
    }
    ctx.restore();
  } else if (mask === 'kiss_me') {
    drawKissMe(ctx, face, t);
  } else if (mask === 'oval_glasses') {
    drawOvalGlasses(ctx, face);
  } else if (mask === 'mario') {
    // усы между носом и ртом
    const mc = {
      x: face.noseTip.x + (face.mouth.x - face.noseTip.x) * 0.55,
      y: face.noseTip.y + (face.mouth.y - face.noseTip.y) * 0.55,
    };
    drawSprite(ctx, FX_ASSETS.mustache, mc.x, mc.y, d * 1.15, face.angle, { smooth: false });
    // кепка: козырёк ложится на лоб
    const down = { x: -Math.sin(face.angle), y: Math.cos(face.angle) };
    const hop = Math.sin(t * 5) * d * 0.015;
    drawSprite(
      ctx,
      FX_ASSETS.cap,
      face.forehead.x + down.x * d * 0.4,
      face.forehead.y + down.y * d * 0.4 + hop,
      d * 2.1,
      face.angle,
      { smooth: false }
    );
  }

  ctx.restore();
}

function drawStyledFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  w: number,
  h: number,
  filterId: FilterId,
  maskId: MaskId,
  mirror: boolean,
  face: FaceGeometry | null
) {
  const L = LOOKS[filterId] || LOOKS.none;
  const R = contentRect(L, w, h);
  const coverScale = Math.max(R.w / srcW, R.h / srcH);
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const offsetX = R.x + (R.w - drawW) / 2;
  const offsetY = R.y + (R.h - drawH) / 2;
  const mirrorX = 2 * R.x + R.w;

  const faceFull = face || defaultFaceGeometry(w, h);
  const faceR = L.frame ? remapFace(faceFull, srcW, srcH, w, h, R) : faceFull;
  const tracked = face ? faceR : null;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  if (L.frame) {
    ctx.beginPath();
    ctx.rect(R.x, R.y, R.w, R.h);
    ctx.clip();
  }

  if (L.pixelate) {
    drawPixelated(ctx, source, srcW, srcH, R, mirror);
  } else {
    ctx.save();
    if (mirror) {
      ctx.translate(mirrorX, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  if (L.grade) gradeRegion(ctx, R, L.grade);
  if (L.smooth && tracked) smoothSkin(ctx, R, tracked, L.smooth);

  if (L.glow) {
    const bl = makeBlur(ctx, R, 5);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = L.glow;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bl, R.x, R.y, R.w, R.h);
    ctx.restore();
  }

  if (L.bloom) {
    const bc = tracked ? tracked.noseTip : { x: w * 0.5, y: h * 0.45 };
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bg = ctx.createRadialGradient(bc.x, bc.y, w * 0.04, bc.x, bc.y, w * 0.75);
    bg.addColorStop(0, `rgba(255, 255, 255, ${L.bloom})`);
    bg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (L.tint) {
    ctx.save();
    ctx.fillStyle = L.tint;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (L.vignette) {
    ctx.save();
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(10, 6, 18, ${L.vignette})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (L.grain) {
    const gc = getGrainCanvas();
    if (gc) {
      ctx.save();
      ctx.globalAlpha = L.grain;
      ctx.globalCompositeOperation = 'overlay';
      const pat = ctx.createPattern(gc, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        for (let i = 0; i < (L.grainPasses || 1); i++) ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  if (L.dots) {
    const cell = Math.max(2, Math.round(w / 110));
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.5;
    const dp = ctx.createPattern(getDotTile(cell), 'repeat');
    if (dp) {
      ctx.fillStyle = dp;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  drawArMask(ctx, maskId, faceR);

  ctx.restore();
  if (L.frame === 'win98') drawWin98Chrome(ctx, w, h);
  ctx.restore();
}

async function renderSourceToWebpBlob(
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  filterId: FilterId,
  maskId: MaskId,
  mirror: boolean,
  face: FaceGeometry | null
): Promise<Blob> {
  const size = 640;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  fxFrozen = true;
  try {
    drawStyledFrame(ctx, source, srcW, srcH, size, size, filterId, maskId, mirror, face);
  } finally {
    fxFrozen = false;
  }
  return new Promise((res) => c.toBlob((b) => res(b || new Blob()), 'image/webp', 0.85));
}

export function MoodTab({ me }: { me: string }) {
  const [, bumpUrls] = useState(0);
  const rm = useReducedMotion();

  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const [moods, reload] = useLive<Mood[]>('moods', async () => {
    const { data } = await sb.from('moods').select('*').order('created_at', { ascending: false }).limit(100);
    return (data || []) as Mood[];
  }, []);

  const [cfg, reloadCfg] = useLive('settings', async () => {
    const { data } = await sb.from('settings').select('key, value').eq('key', 'vibe_check');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);

  const vibeMap = useMemo<LiveVibeMap>(() => {
    try {
      const o = JSON.parse(cfg.vibe_check || '{}');
      return o && typeof o === 'object' ? (o as VibeMap) : {};
    } catch {
      return {};
    }
  }, [cfg.vibe_check]);

  const myVibe: VibeEntry = vibeMap[me] || { battery: 75, mode: VIBE_ITEMS[7].label, updatedAt: '' };
  const partnerVibeEntry = Object.entries(vibeMap).find(([uid]) => uid !== me);
  const partnerVibe: VibeEntry | null = partnerVibeEntry ? partnerVibeEntry[1] : null;

  // Версия для сброса кэша картинок: берём только строки, а не новые объекты/массивы
  const vibeVer = myVibe.updatedAt || partnerVibe?.updatedAt || '1';
  const signedKeyRef = useRef('');

  useEffect(() => {
    const paths = [
      myVibe.photoPath,
      myVibe.videoPath,
      myVibe.voicePath,
      partnerVibe?.photoPath,
      partnerVibe?.videoPath,
      partnerVibe?.voicePath,
    ].filter((p): p is string => Boolean(p));

    if (!paths.length) return;
    const key = paths.join('|') + '@' + vibeVer;
    if (signedKeyRef.current === key) return;
    signedKeyRef.current = key;
    let alive = true;
    (async () => {
      paths.forEach((p) => urlCache.delete(p));
      await resolveUrls(paths, vibeVer).catch(() => {});
      if (alive) bumpUrls((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [
    myVibe.photoPath,
    myVibe.videoPath,
    myVibe.voicePath,
    myVibe.updatedAt,
    partnerVibe?.photoPath,
    partnerVibe?.videoPath,
    partnerVibe?.voicePath,
    partnerVibe?.updatedAt,
    vibeVer,
  ]);

  const [batteryDraft, setBatteryDraft] = useState(myVibe.battery);
  const [vibeUploading, setVibeUploading] = useState(false);
  const [vibeGroup, setVibeGroup] = useState<VibeGroup>('all');
  const [showAllModes, setShowAllModes] = useState(false);
  const [previewData, setPreviewData] = useState<{
    url: string;
    kind: 'image' | 'video';
    caption?: string;
    who: string;
  } | null>(null);

  const [editingCaption, setEditingCaption] = useState(false);
  const [inlineCaptionDraft, setInlineCaptionDraft] = useState(myVibe.caption || '');

  // Тёплый импульс партнёру
  const [pulseCooldown, setPulseCooldown] = useState(false);
  const [pulseBurst, setPulseBurst] = useState(0);

  const sendWarmPulse = () => {
    if (pulseCooldown) return;
    try {
      navigator.vibrate?.([25, 45, 35]);
    } catch {}
    setPulseCooldown(true);
    setPulseBurst((n) => n + 1);
    notifyPartner(me, '💓 <b>Тебе прилетел тёплый импульс!</b> Подумал(а) о тебе прямо сейчас ✨');
    showToast('Импульс нежности отправлен партнёру 💓');
    setTimeout(() => setPulseCooldown(false), 6000);
  };

  // Камера: режим фото или видео-кружок
  const [camOpen, setCamOpen] = useState(false);
  const [camMode, setCamMode] = useState<'photo' | 'circle'>('photo');
  const [timerSec, setTimerSec] = useState<0 | 3>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [circleRecording, setCircleRecording] = useState(false);
  const [circleElapsed, setCircleElapsed] = useState(0);
  const circleRecRef = useRef<Awaited<ReturnType<typeof startCircleRecorder>> | null>(null);

  // Голосовое в вайб-чек
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceElapsed, setVoiceElapsed] = useState(0);
  const voiceRecRef = useRef<Awaited<ReturnType<typeof startVoiceRecorder>> | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [effectId, setEffectId] = useState<string>('none');
  const activeFx = EFFECTS.find((e) => e.id === effectId) || EFFECTS[0];
  const filterId = activeFx.filter;
  const maskId = activeFx.mask;
  const carouselRef = useRef<HTMLDivElement>(null);
  const carouselTimerRef = useRef<number | null>(null);
  const thumbRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const [photoCaptionDraft, setPhotoCaptionDraft] = useState('');
  const [camError, setCamError] = useState<string | null>(null);
  const [faceTracked, setFaceTracked] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackFileRef = useRef<HTMLInputElement>(null);
  const latestFaceRef = useRef<FaceGeometry | null>(null);
  const filterRef = useRef<FilterId>(filterId);
  const maskRef = useRef<MaskId>(maskId);
  const facingRef = useRef<'user' | 'environment'>(facingMode);

  filterRef.current = filterId;
  maskRef.current = maskId;
  facingRef.current = facingMode;

  useEffect(() => {
    setBatteryDraft(myVibe.battery);
  }, [myVibe.battery]);

  useEffect(() => {
    if (!editingCaption) {
      setInlineCaptionDraft(myVibe.caption || '');
    }
  }, [myVibe.caption, editingCaption]);

  const clearCountdown = () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
  };

  const stopCamera = () => {
    clearCountdown();
    circleRecRef.current?.cancel();
    circleRecRef.current = null;
    setCircleRecording(false);
    setCircleElapsed(0);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!camOpen) {
      stopCamera();
      latestFaceRef.current = null;
      setFaceTracked(false);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let landmarker: any = null;
    let lastDetectTs = 0;
    let lastThumbTs = 0;
    let lastTrackedState = false;

    setCamError(null);
    setPhotoCaptionDraft(myVibe.caption || '');

    getFaceLandmarker()
      .then((lm) => {
        if (!cancelled) landmarker = lm;
      })
      .catch(() => {});

    const renderLoop = () => {
      if (cancelled) return;
      const vid = videoRef.current;
      const canvas = liveCanvasRef.current;

      if (vid && canvas && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        const w = canvas.width;
        const h = canvas.height;
        const srcW = vid.videoWidth;
        const srcH = vid.videoHeight;
        const mirror = facingRef.current === 'user';

        const now = performance.now();
        if (landmarker && now - lastDetectTs > 32) {
          lastDetectTs = now;
          try {
            const res = landmarker.detectForVideo(vid, now);
            const coverScale = Math.max(w / srcW, h / srcH);
            const drawW = srcW * coverScale;
            const drawH = srcH * coverScale;
            const offsetX = (w - drawW) / 2;
            const offsetY = (h - drawH) / 2;
            const geo = extractFaceGeometry(res, offsetX, offsetY, drawW, drawH, mirror);
            if (geo) {
              latestFaceRef.current = smoothFace(latestFaceRef.current, geo);
              if (!lastTrackedState) {
                lastTrackedState = true;
                setFaceTracked(true);
              }
            } else if (lastTrackedState) {
              lastTrackedState = false;
              setFaceTracked(false);
            }
          } catch {}
        }

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          drawStyledFrame(
            ctx,
            vid,
            srcW,
            srcH,
            w,
            h,
            filterRef.current,
            maskRef.current,
            mirror,
            latestFaceRef.current
          );
        }

        // живые превью эффектов в карусели
        if (now - lastThumbTs > 350) {
          lastThumbTs = now;
          const tf = latestFaceRef.current ? scaleFace(latestFaceRef.current, 72 / w) : null;
          fxFrozen = true;
          try {
            for (const fx of EFFECTS) {
              const tc = thumbRefs.current[fx.id];
              const tctx = tc?.getContext('2d', { willReadFrequently: true });
              if (tc && tctx) drawStyledFrame(tctx, vid, srcW, srcH, 72, 72, fx.filter, fx.mask, mirror, tf);
            }
          } finally {
            fxFrozen = false;
          }
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Браузер не поддерживает камеру на этой странице');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        rafId = requestAnimationFrame(renderLoop);
      } catch (err: any) {
        if (!cancelled) {
          setCamError(err?.message || 'Не удалось открыть камеру');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [camOpen, facingMode]);

  useEffect(() => {
    return () => {
      stopCamera();
      voiceRecRef.current?.cancel();
    };
  }, []);

  const saveVibe = async (patch: Partial<VibeEntry>, notify = false) => {
    const nextBattery = patch.battery ?? myVibe.battery;
    const nextMode = patch.mode ?? myVibe.mode;
    const nextPhoto = 'photoPath' in patch ? patch.photoPath : myVibe.photoPath;
    const nextVideo = 'videoPath' in patch ? patch.videoPath : myVibe.videoPath;
    const nextCaption = 'caption' in patch ? patch.caption : myVibe.caption;
    const nextVoice = 'voicePath' in patch ? patch.voicePath : myVibe.voicePath;
    const nextVoiceDur = 'voiceDur' in patch ? patch.voiceDur : myVibe.voiceDur;

    const next: LiveVibeMap = {
      ...vibeMap,
      [me]: {
        battery: nextBattery,
        mode: nextMode,
        photoPath: nextPhoto,
        videoPath: nextVideo,
        caption: nextCaption,
        voicePath: nextVoice,
        voiceDur: nextVoiceDur,
        updatedAt: new Date().toISOString(),
      },
    };
    const { error } = await sb.from('settings').upsert({ key: 'vibe_check', value: JSON.stringify(next) });
    if (!error) {
      await reloadCfg();
      roomSocket.broadcastSync('settings');
      if (notify) {
        try {
          navigator.vibrate?.(14);
        } catch {}
        notifyPartner(
          me,
          `📡 <b>Вайб-чек обновился</b>\nСтатус: <b>${esc(nextMode)}</b> · 🔋 ${nextBattery}%`
        );
        showToast('Статус обновлён ✨');
      }
    } else {
      showToast('Не сохранилось: ' + error.message);
    }
  };

  const uploadVibeBlob = async (blob: Blob) => {
    setVibeUploading(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = await uploadMedia(`vibe/${safeUid}.webp`, blob, 'image/webp');
      if (myVibe.videoPath) await removeMedia([myVibe.videoPath]);
      if (myVibe.photoPath && myVibe.photoPath !== path) void removeMedia([myVibe.photoPath]);
      urlCache.delete(path);
      const cleanCap = photoCaptionDraft.trim();
      await saveVibe({
        photoPath: path,
        videoPath: undefined,
        battery: batteryDraft,
        caption: cleanCap || undefined,
      });
      notifyPartner(
        me,
        cleanCap
          ? `📸 <b>Прилетело новое живое фото</b> в вайб-чеке:\n«${esc(cleanCap)}»`
          : '📸 <b>Прилетело новое живое фото</b> в вайб-чеке!'
      );
      showToast('Живое фото отправлено 📸');
      setCamOpen(false);
    } catch (err: any) {
      showToast('Не удалось отправить фото: ' + (err?.message || 'ошибка'));
    }
    setVibeUploading(false);
  };

  const uploadCircleMedia = async (rec: RecordedMedia) => {
    setVibeUploading(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = await uploadMedia(`vibe/circle_${safeUid}.${rec.ext}`, rec.blob, rec.mimeType);
      if (myVibe.photoPath) await removeMedia([myVibe.photoPath]);
      if (myVibe.videoPath && myVibe.videoPath !== path) void removeMedia([myVibe.videoPath]);
      urlCache.delete(path);
      const cleanCap = photoCaptionDraft.trim();
      await saveVibe({
        videoPath: path,
        photoPath: undefined,
        battery: batteryDraft,
        caption: cleanCap || undefined,
      });
      notifyPartner(
        me,
        cleanCap
          ? `🎥 <b>Прилетел видео-кружочек</b> в вайб-чеке (${rec.duration} сек):\n«${esc(cleanCap)}»`
          : `🎥 <b>Прилетел видео-кружочек</b> в вайб-чеке (${rec.duration} сек)!`
      );
      showToast('Кружочек отправлен 🎥');
      setCamOpen(false);
    } catch (err: any) {
      showToast('Не удалось отправить кружочек: ' + (err?.message || 'ошибка'));
    }
    setVibeUploading(false);
  };

  const toggleCircleRecord = async () => {
    if (vibeUploading) return;
    if (circleRecording) {
      const ctrl = circleRecRef.current;
      circleRecRef.current = null;
      setCircleRecording(false);
      setCircleElapsed(0);
      const res = await ctrl?.stop();
      if (res) await uploadCircleMedia(res);
      return;
    }

    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    try {
      setCircleElapsed(0);
      const ctrl = await startCircleRecorder(
        canvas,
        8,
        (sec) => setCircleElapsed(sec),
        (autoRes) => {
          circleRecRef.current = null;
          setCircleRecording(false);
          setCircleElapsed(0);
          if (autoRes) void uploadCircleMedia(autoRes);
        }
      );
      circleRecRef.current = ctrl;
      setCircleRecording(true);
    } catch (err: any) {
      showToast(err?.message || 'Не удалось начать запись кружочка');
    }
  };

  const uploadVibeVoice = async (rec: RecordedMedia) => {
    setVibeUploading(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = await uploadMedia(`vibe/voice_${safeUid}.${rec.ext}`, rec.blob, rec.mimeType);
      if (myVibe.voicePath && myVibe.voicePath !== path) void removeMedia([myVibe.voicePath]);
      urlCache.delete(path);
      await saveVibe({
        voicePath: path,
        voiceDur: rec.duration,
        battery: batteryDraft,
      });
      notifyPartner(me, `🎙️ <b>Новое голосовое в вайб-чеке</b> (${rec.duration} сек)`);
      showToast('Голосовое отправлено 🎙️');
    } catch (err: any) {
      showToast('Не удалось отправить голосовое: ' + (err?.message || 'ошибка'));
    }
    setVibeUploading(false);
  };

  const toggleVibeVoice = async () => {
    if (vibeUploading) return;
    if (voiceRecording) {
      const ctrl = voiceRecRef.current;
      voiceRecRef.current = null;
      setVoiceRecording(false);
      setVoiceElapsed(0);
      const res = await ctrl?.stop();
      if (res) await uploadVibeVoice(res);
      return;
    }

    try {
      setVoiceElapsed(0);
      const ctrl = await startVoiceRecorder(
        12,
        (sec) => setVoiceElapsed(sec),
        (autoRes) => {
          voiceRecRef.current = null;
          setVoiceRecording(false);
          setVoiceElapsed(0);
          if (autoRes) void uploadVibeVoice(autoRes);
        }
      );
      voiceRecRef.current = ctrl;
      setVoiceRecording(true);
    } catch (err: any) {
      showToast(err?.message || 'Не удалось получить доступ к микрофону');
    }
  };

  const removeVibeVoice = async () => {
    if (!myVibe.voicePath || vibeUploading) return;
    setVibeUploading(true);
    try {
      await removeMedia([myVibe.voicePath]);
      await saveVibe({ voicePath: undefined, voiceDur: undefined });
      showToast('Голосовое убрано');
    } finally {
      setVibeUploading(false);
    }
  };

  const captureFromCamera = async () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight || vibeUploading) return;
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 180);
    try {
      navigator.vibrate?.(20);
    } catch {}

    const scaledFace = latestFaceRef.current ? scaleFace(latestFaceRef.current, 640 / 320) : null;

    const blob = await renderSourceToWebpBlob(
      vid,
      vid.videoWidth,
      vid.videoHeight,
      filterId,
      maskId,
      facingMode === 'user',
      scaledFace
    );
    await uploadVibeBlob(blob);
  };

  const pickEffect = (id: string) => {
    setEffectId(id);
    carouselRef.current
      ?.querySelector(`[data-fx="${id}"]`)
      ?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  const onCarouselScroll = () => {
    if (carouselTimerRef.current) window.clearTimeout(carouselTimerRef.current);
    carouselTimerRef.current = window.setTimeout(() => {
      const box = carouselRef.current;
      if (!box) return;
      const mid = box.scrollLeft + box.clientWidth / 2;
      let best: string | null = null;
      let bestDist = Infinity;
      box.querySelectorAll<HTMLElement>('[data-fx]').forEach((el) => {
        const dist = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = el.dataset.fx || null;
        }
      });
      if (best) setEffectId(best);
    }, 80);
  };

  useEffect(() => {
    if (!camOpen) return;
    const id = requestAnimationFrame(() => {
      carouselRef.current
        ?.querySelector(`[data-fx="${effectId}"]`)
        ?.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camOpen]);

  const triggerCameraAction = () => {
    if (vibeUploading) return;
    if (countdown !== null) {
      clearCountdown();
      return;
    }
    if (circleRecording) {
      void toggleCircleRecord();
      return;
    }
    if (timerSec === 0) {
      if (camMode === 'photo') void captureFromCamera();
      else void toggleCircleRecord();
      return;
    }
    let left = timerSec;
    setCountdown(left);
    countdownTimerRef.current = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearCountdown();
        if (camMode === 'photo') void captureFromCamera();
        else void toggleCircleRecord();
      } else {
        setCountdown(left);
      }
    }, 1000);
  };

  const onFallbackFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || vibeUploading) return;
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('load'));
      img.src = objectUrl;
    });
    const blob = await renderSourceToWebpBlob(
      img,
      img.naturalWidth || 640,
      img.naturalHeight || 640,
      filterId,
      maskId,
      false,
      null
    );
    URL.revokeObjectURL(objectUrl);
    await uploadVibeBlob(blob);
  };

  const removeLiveMedia = async () => {
    if ((!myVibe.photoPath && !myVibe.videoPath) || vibeUploading) return;
    setVibeUploading(true);
    const toRemove = [myVibe.photoPath, myVibe.videoPath].filter((x): x is string => Boolean(x));
    await removeMedia(toRemove);
    await saveVibe({ photoPath: undefined, videoPath: undefined, caption: undefined });
    setEditingCaption(false);
    setVibeUploading(false);
    showToast('Медиа из статуса убрано');
  };

  const saveInlineCaption = async () => {
    const clean = inlineCaptionDraft.trim();
    setEditingCaption(false);
    if (clean === (myVibe.caption || '')) return;
    await saveVibe({ caption: clean || undefined });
    if (clean) {
      notifyPartner(me, `✍️ <b>Подпись в вайб-чеке:</b>\n«${esc(clean)}»`);
      showToast('Подпись обновлена ✍️');
    }
  };

  // Поток настроений
  const [emoji, setEmoji] = useState('🥰');
  const [body, setBody] = useState('');
  const [replyQuote, setReplyQuote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [lovedIds, setLovedIds] = useState<string[]>([]);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [confirmDelMoodId, setConfirmDelMoodId] = useState<string | null>(null);
  const [burstMoodId, setBurstMoodId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('mood-loved') || '[]');
      if (Array.isArray(saved)) setLovedIds(saved);
    } catch {}
  }, []);

  const setLovedPersisted = (updater: (prev: string[]) => string[]) => {
    setLovedIds((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('mood-loved', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const toggleLove = (id: string, forceLove = false) => {
    try {
      navigator.vibrate?.(15);
    } catch {}
    setLovedPersisted((prev) => {
      const exists = prev.includes(id);
      if (forceLove) return exists ? prev : [...prev, id];
      return exists ? prev.filter((x) => x !== id) : [...prev, id];
    });
    if (forceLove || !lovedIds.includes(id)) {
      setBurstMoodId(id);
      setTimeout(() => setBurstMoodId((cur) => (cur === id ? null : cur)), 650);
    }
  };

  const handleBubbleTap = (id: string) => {
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.id === id && now - lastTapRef.current.at < 320) {
      lastTapRef.current = null;
      toggleLove(id, true);
    } else {
      lastTapRef.current = { id, at: now };
    }
  };

  const startReplyTo = (m: Mood) => {
    const parsed = parseMoodReply(m.body);
    const snippet = parsed.text.replace(/\s+/g, ' ').trim().slice(0, 64);
    setReplyQuote(snippet);
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => composerRef.current?.focus(), 120);
  };

  const applyTag = (tag: string) => {
    setBody((prev) => {
      const clean = prev.trim();
      if (!clean) return tag;
      if (clean.includes(tag)) return clean;
      return `${clean} · ${tag}`;
    });
  };

  const send = async () => {
    const txt = body.trim();
    if (!txt || sending) return;
    setSending(true);
    const finalBody = replyQuote ? `↩ «${replyQuote}»\n${txt}` : txt;
    const { error } = await sb.from('moods').insert({ emoji, body: finalBody });
    setSending(false);
    if (error) {
      showToast('Не отправилось: ' + error.message);
      return;
    }
    try {
      navigator.vibrate?.(18);
    } catch {}
    setBody('');
    setReplyQuote(null);
    await reload();
    roomSocket.broadcastSync('moods');
    notifyPartner(me, `${emoji || '💭'} <b>Новое настроение:</b>\n${esc(txt)}`);
    showToast('Отправлено в поток чувств ✨');
  };

  const removeMood = async (id: string) => {
    const { error } = await sb.from('moods').delete().eq('id', id);
    setConfirmDelMoodId(null);
    if (error) {
      showToast('Не удалилось: ' + error.message);
      return;
    }
    await reload();
    roomSocket.broadcastSync('moods');
    showToast('Запись удалена');
  };

  const partnerPhotoUrl = partnerVibe?.photoPath ? urlCache.get(partnerVibe.photoPath) : undefined;
  const partnerVideoUrl = partnerVibe?.videoPath ? urlCache.get(partnerVibe.videoPath) : undefined;
  const partnerVoiceUrl = partnerVibe?.voicePath ? urlCache.get(partnerVibe.voicePath) : undefined;

  const myPhotoUrl = myVibe.photoPath ? urlCache.get(myVibe.photoPath) : undefined;
  const myVideoUrl = myVibe.videoPath ? urlCache.get(myVibe.videoPath) : undefined;
  const myVoiceUrl = myVibe.voicePath ? urlCache.get(myVibe.voicePath) : undefined;
  const hasMyVisual = Boolean(myVideoUrl || myPhotoUrl);

  const visibleModes = useMemo(() => {
    const list = vibeGroup === 'all' ? VIBE_ITEMS : VIBE_ITEMS.filter((item) => item.group === vibeGroup);
    if (vibeGroup !== 'all' || showAllModes) return list;
    const base = list.slice(0, 8);
    if (!base.some((x) => x.label === myVibe.mode)) {
      const current = list.find((x) => x.label === myVibe.mode);
      if (current) return [current, ...base.slice(0, 7)];
    }
    return base;
  }, [vibeGroup, showAllModes, myVibe.mode]);

  const filteredMoods = useMemo(() => {
    if (feedFilter === 'loved') return moods.filter((m) => lovedIds.includes(m.id));
    if (feedFilter === 'partner') return moods.filter((m) => m.author !== me);
    return moods;
  }, [moods, feedFilter, lovedIds, me]);

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <input
        ref={fallbackFileRef}
        type="file"
        accept="image/*"
        onChange={onFallbackFilePick}
        className="hidden"
      />

      <PageGuide page="mood" />

      {/* Плавающий тост-уведомление */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[80] mx-auto max-w-sm rounded-2xl bg-plum px-4 py-2.5 text-center text-xs font-medium text-gold shadow-xl ring-1 ring-gold/30"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ───── Realtime вайб-чек вечера ───── */}
      <section
        className="relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 overflow-hidden rounded-[2rem] p-4 shadow-xl shadow-black/35 ring-1 ring-coral/35 sm:p-5"
        style={{
          background:
            'radial-gradient(125% 110% at 12% 0%, rgba(124, 48, 114, 0.42) 0%, rgba(28, 17, 42, 0.96) 58%, #130B1E 100%)',
        }}
      >
        {/* Всплеск сердечек при отправке тёплого импульса */}
        <AnimatePresence>
          {pulseBurst > 0 && !rm && (
            <motion.div
              key={pulseBurst}
              aria-hidden
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 1.4 }}
              className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
            >
              {[
                { x: '18%', delay: 0, size: 18 },
                { x: '42%', delay: 0.12, size: 22 },
                { x: '68%', delay: 0.06, size: 17 },
                { x: '84%', delay: 0.18, size: 20 },
              ].map((h, i) => (
                <motion.span
                  key={i}
                  initial={{ y: 90, opacity: 0, scale: 0.6 }}
                  animate={{ y: -30, opacity: [0, 1, 0], scale: [0.7, 1.2, 0.9] }}
                  transition={{ duration: 1.2, delay: h.delay, ease: 'easeOut' }}
                  style={{ left: h.x, fontSize: h.size }}
                  className="absolute bottom-6"
                >
                  💗
                </motion.span>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Шапка вайб-чека + кнопка «Импульс ♥» */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <h2 className="truncate font-hand text-3xl leading-none text-gold">Вайб-чек сейчас</h2>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            disabled={pulseCooldown}
            onClick={sendWarmPulse}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold outline-none transition ${
              pulseCooldown
                ? 'bg-white/10 text-lilac/55'
                : 'bg-gradient-to-r from-coral to-[#FF8EA8] text-ink shadow-md shadow-coral/25'
            }`}
          >
            <Heart size={12} className={pulseCooldown ? '' : 'fill-ink'} />
            <span>{pulseCooldown ? 'Отправлено ✓' : 'Импульс ♥'}</span>
          </motion.button>
        </div>

        {/* Две карточки: Партнёр и Я */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Карточка партнёра */}
          <div className="flex flex-col justify-between gap-2.5 overflow-hidden rounded-2xl bg-black/35 p-3.5 ring-1 ring-coral/35 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-2 text-[11px] text-lilac/60">
              <span className="flex items-center gap-1.5 font-semibold text-coral">
                <span className="h-1.5 w-1.5 rounded-full bg-coral" />
                <span>Партнёр ♥</span>
              </span>
              <span className="truncate">
                {partnerVibe?.updatedAt ? agoLabel(partnerVibe.updatedAt) : 'ещё не отметил'}
              </span>
            </div>

            {partnerVibe ? (
              <>
                <div className="flex items-center gap-3">
                  {partnerVideoUrl ? (
                    <div
                      onClick={() =>
                        setPreviewData({
                          url: partnerVideoUrl,
                          kind: 'video',
                          caption: partnerVibe.caption,
                          who: 'Партнёр ♥',
                        })
                      }
                      className="relative h-20 w-20 shrink-0 cursor-zoom-in rounded-full bg-gradient-to-tr from-coral via-gold to-[#C792EA] p-[2px] shadow-md"
                    >
                      <div className="relative h-full w-full overflow-hidden rounded-full bg-ink">
                        <video
                          src={`${partnerVideoUrl}#t=0.1`}
                          preload="metadata"
                          muted
                          playsInline
                          className="h-full w-full object-cover"
                        />
                        <span className="pointer-events-none absolute inset-0 grid place-items-center bg-black/20">
                          <span className="grid h-7 w-7 place-items-center rounded-full bg-black/65 text-white ring-1 ring-white/25">
                            <Play size={13} className="ml-0.5 fill-white" />
                          </span>
                        </span>
                      </div>
                    </div>
                  ) : partnerPhotoUrl ? (
                    <div
                      onClick={() =>
                        setPreviewData({
                          url: partnerPhotoUrl,
                          kind: 'image',
                          caption: partnerVibe.caption,
                          who: 'Партнёр ♥',
                        })
                      }
                      className="relative h-20 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl ring-1 ring-coral/45 shadow-md"
                    >
                      <img
                        src={partnerPhotoUrl}
                        alt="Живое фото партнёра"
                        className="h-full w-full object-cover"
                      />
                      {partnerVibe.caption && (
                        <div className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-1.5 pb-1 pt-2.5 text-center text-[10px] font-medium leading-tight text-white">
                          {partnerVibe.caption}
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div className="grid min-w-0 flex-1 gap-2">
                    <p className="line-clamp-2 text-sm font-bold leading-snug text-lilac">
                      {partnerVibe.mode}
                    </p>
                    {partnerVibe.caption && (
                      <p className="truncate text-xs text-lilac/75">«{partnerVibe.caption}»</p>
                    )}
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${batteryGradient(
                            partnerVibe.battery
                          )} transition-all duration-300`}
                          style={{ width: `${partnerVibe.battery}%` }}
                        />
                      </div>
                      <span className="w-8 shrink-0 text-right text-xs font-bold tabular-nums text-gold">
                        {partnerVibe.battery}%
                      </span>
                    </div>
                  </div>
                </div>

                {partnerVibe.voicePath && (
                  <VoicePill url={partnerVoiceUrl} duration={partnerVibe.voiceDur} accent="coral" />
                )}
              </>
            ) : (
              <p className="my-auto py-4 text-xs text-lilac/45">Ждём статус от второй половинки…</p>
            )}
          </div>

          {/* Моя карточка */}
          <div className="flex flex-col justify-between gap-2.5 overflow-hidden rounded-2xl bg-black/35 p-3.5 ring-1 ring-white/12 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-2 text-[11px] text-lilac/60">
              <span className="shrink-0 font-semibold text-lilac">Твой вайб</span>
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={toggleVibeVoice}
                  title="Записать голосовое до 12 сек"
                  className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 outline-none transition disabled:opacity-45 ${
                    voiceRecording
                      ? 'animate-pulse bg-red-500 text-white ring-red-400'
                      : 'bg-gold/15 text-gold ring-gold/40 hover:bg-gold/25'
                  }`}
                >
                  {voiceRecording ? <Square size={10} className="fill-white" /> : <Mic size={11} />}
                  <span>{voiceRecording ? formatSec(voiceElapsed) : 'ГС'}</span>
                </button>

                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={() => setCamOpen((o) => !o)}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-coral/20 px-2.5 py-0.5 text-[11px] font-semibold text-coral ring-1 ring-coral/40 outline-none transition hover:bg-coral/30 disabled:opacity-45"
                >
                  <Camera size={12} />
                  <span>{camOpen ? 'Закрыть' : hasMyVisual ? 'Переснять' : 'Камера'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {hasMyVisual && (
                <div
                  className={`relative h-20 w-20 shrink-0 ${
                    myVideoUrl
                      ? 'rounded-full bg-gradient-to-tr from-gold via-coral to-[#C792EA] p-[2px]'
                      : 'overflow-hidden rounded-2xl ring-1 ring-white/20'
                  }`}
                >
                  <div className={`relative h-full w-full overflow-hidden ${myVideoUrl ? 'rounded-full bg-ink' : ''}`}>
                    {myVideoUrl ? (
                      <video
                        src={`${myVideoUrl}#t=0.1`}
                        preload="metadata"
                        muted
                        playsInline
                        onClick={() =>
                          setPreviewData({
                            url: myVideoUrl,
                            kind: 'video',
                            caption: myVibe.caption,
                            who: 'Твой кружочек',
                          })
                        }
                        className="h-full w-full cursor-zoom-in object-cover"
                      />
                    ) : (
                      <img
                        src={myPhotoUrl}
                        alt="Твоё живое фото"
                        onClick={() =>
                          setPreviewData({
                            url: myPhotoUrl!,
                            kind: 'image',
                            caption: myVibe.caption,
                            who: 'Твой снимок',
                          })
                        }
                        className="h-full w-full cursor-zoom-in object-cover"
                      />
                    )}

                    {myVideoUrl && (
                      <span className="pointer-events-none absolute inset-0 grid place-items-center bg-black/20">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white ring-1 ring-white/25">
                          <Play size={13} className="ml-0.5 fill-white" />
                        </span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeLiveMedia();
                      }}
                      title="Убрать фото/кружок"
                      className={`absolute z-10 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white/85 backdrop-blur-xs outline-none transition hover:bg-coral hover:text-ink ${
                        myVideoUrl ? 'right-1.5 top-1.5' : 'right-1 top-1'
                      }`}
                    >
                      <X size={11} />
                    </button>

                    {!myVideoUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingCaption((v) => !v);
                        }}
                        title="Изменить подпись"
                        className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-1.5 pb-1 pt-2.5 text-center text-[10px] font-medium leading-tight text-white/95 outline-none transition hover:text-gold"
                      >
                        {myVibe.caption ? (
                          <span className="line-clamp-2 break-words">{myVibe.caption}</span>
                        ) : (
                          <>
                            <Pencil size={9} className="shrink-0 text-gold" />
                            <span>подпись</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid min-w-0 flex-1 gap-2">
                <p className="line-clamp-2 text-sm font-bold leading-snug text-gold">{myVibe.mode}</p>

                {hasMyVisual && editingCaption && (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <input
                      value={inlineCaptionDraft}
                      maxLength={60}
                      autoFocus
                      onChange={(e) => setInlineCaptionDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          saveInlineCaption();
                        } else if (e.key === 'Escape') {
                          setEditingCaption(false);
                        }
                      }}
                      placeholder="Подпись…"
                      className={inp + ' min-w-0 flex-1 !px-2.5 !py-1 text-xs'}
                    />
                    <button
                      type="button"
                      onClick={saveInlineCaption}
                      className="shrink-0 rounded-xl bg-coral p-1.5 text-ink outline-none"
                    >
                      <Check size={12} />
                    </button>
                  </div>
                )}

                {hasMyVisual && !editingCaption && (
                  <button
                    type="button"
                    onClick={() => setEditingCaption(true)}
                    className="flex min-w-0 items-center gap-1 text-left text-xs text-lilac/70 outline-none transition hover:text-lilac"
                  >
                    <Pencil size={10} className="shrink-0 text-gold" />
                    <span className="truncate">
                      {myVibe.caption ? `«${myVibe.caption}»` : 'добавить подпись'}
                    </span>
                  </button>
                )}

                <div className="grid gap-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <BatteryCharging size={14} className="shrink-0 text-gold" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={batteryDraft}
                      onChange={(e) => setBatteryDraft(+e.target.value)}
                      onMouseUp={() => saveVibe({ battery: batteryDraft })}
                      onTouchEnd={() => saveVibe({ battery: batteryDraft })}
                      className="min-w-0 flex-1 cursor-pointer accent-[#FF7A93]"
                    />
                    <span className="w-8 shrink-0 text-right text-xs font-bold tabular-nums text-lilac">
                      {batteryDraft}%
                    </span>
                  </div>

                  {/* Быстрые уровни энергии */}
                  <div className="flex items-center gap-1">
                    {[20, 50, 80, 100].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          setBatteryDraft(lvl);
                          void saveVibe({ battery: lvl });
                        }}
                        className={`rounded-full px-2 py-0.2 text-[10px] tabular-nums outline-none transition ${
                          batteryDraft === lvl
                            ? 'bg-gold/25 font-bold text-gold ring-1 ring-gold/40'
                            : 'bg-white/5 text-lilac/50 hover:text-lilac'
                        }`}
                      >
                        {lvl}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {myVibe.voicePath && (
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <VoicePill url={myVoiceUrl} duration={myVibe.voiceDur} accent="gold" />
                </div>
                <button
                  type="button"
                  onClick={removeVibeVoice}
                  title="Удалить голосовое"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/5 text-lilac/55 outline-none hover:text-coral"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Живая камера: режим фото или видео-кружочка */}
        <AnimatePresence>
          {camOpen && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="grid gap-3 rounded-2xl bg-black/55 p-3.5 ring-1 ring-coral/45 backdrop-blur-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
                  <button
                    type="button"
                    disabled={circleRecording || countdown !== null}
                    onClick={() => setCamMode('photo')}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold outline-none transition ${
                      camMode === 'photo' ? 'bg-coral text-ink' : 'text-lilac/70 hover:text-lilac'
                    }`}
                  >
                    <Camera size={12} />
                    <span>Фото</span>
                  </button>
                  <button
                    type="button"
                    disabled={circleRecording || countdown !== null}
                    onClick={() => setCamMode('circle')}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold outline-none transition ${
                      camMode === 'circle' ? 'bg-gold text-ink' : 'text-lilac/70 hover:text-lilac'
                    }`}
                  >
                    <Video size={12} />
                    <span>Кружок 8с</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {maskId !== 'none' && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        faceTracked
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
                          : 'bg-white/5 text-lilac/55'
                      }`}
                    >
                      {faceTracked ? 'AR ✓' : 'Ищу…'}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={circleRecording || countdown !== null}
                    onClick={() => setTimerSec((t) => (t === 0 ? 3 : 0))}
                    title="Автоспуск 3 секунды"
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ring-1 outline-none transition ${
                      timerSec === 3
                        ? 'bg-gold/25 font-semibold text-gold ring-gold/50'
                        : 'bg-white/5 text-lilac/80 ring-white/15 hover:text-lilac'
                    }`}
                  >
                    <Timer size={11} />
                    <span>{timerSec === 3 ? '3с' : 'Сразу'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={circleRecording || countdown !== null}
                    onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                    className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 outline-none hover:text-lilac"
                  >
                    <RefreshCw size={11} />
                    <span>{facingMode === 'user' ? 'Фронт' : 'Тыл'}</span>
                  </button>
                  {camMode === 'photo' && (
                    <button
                      type="button"
                      onClick={() => fallbackFileRef.current?.click()}
                      className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 outline-none hover:text-lilac"
                    >
                      <Upload size={11} />
                      <span>Файл</span>
                    </button>
                  )}
                </div>
              </div>

              {camError ? (
                <div className="grid gap-2 rounded-2xl bg-plum/50 p-4 text-center text-xs text-lilac/75">
                  <p>{camError}</p>
                  <button
                    type="button"
                    onClick={() => fallbackFileRef.current?.click()}
                    className="mx-auto rounded-full bg-coral px-3.5 py-1.5 font-semibold text-ink outline-none"
                  >
                    Выбрать фото вручную
                  </button>
                </div>
              ) : (
                <div
                  className={`relative mx-auto aspect-square w-full max-w-[260px] overflow-hidden bg-black transition-all ${
                    camMode === 'circle'
                      ? circleRecording
                        ? 'rounded-full ring-4 ring-red-500/80 shadow-[0_0_30px_rgba(239,68,68,0.45)]'
                        : 'rounded-full ring-2 ring-gold/60'
                      : 'rounded-2xl ring-1 ring-white/15'
                  }`}
                >
                  <video ref={videoRef} playsInline muted className="hidden" />
                  <canvas
                    ref={liveCanvasRef}
                    width={320}
                    height={320}
                    className="h-full w-full object-cover"
                  />

                  {/* Вспышка затвора */}
                  {shutterFlash && (
                    <div className="pointer-events-none absolute inset-0 bg-white/85 transition-opacity" />
                  )}

                  {/* Обратный отсчёт таймера */}
                  {countdown !== null && (
                    <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35 backdrop-blur-[1px]">
                      <motion.span
                        key={countdown}
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1.15, opacity: 1 }}
                        className="font-hand text-7xl font-bold text-gold drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]"
                      >
                        {countdown}
                      </motion.span>
                    </div>
                  )}

                  {circleRecording && (
                    <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs font-bold tabular-nums text-red-400 backdrop-blur-sm">
                      ● {formatSec(circleElapsed)} / 0:08
                    </div>
                  )}
                  {photoCaptionDraft.trim() && camMode === 'photo' && (
                    <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-black/65 px-3 py-1.5 text-center text-xs font-medium text-white ring-1 ring-white/15 backdrop-blur-sm">
                      {photoCaptionDraft.trim()}
                    </div>
                  )}
                </div>
              )}

              <input
                value={photoCaptionDraft}
                maxLength={60}
                onChange={(e) => setPhotoCaptionDraft(e.target.value)}
                placeholder="Подпись (например: сонный после пар)…"
                className={inp + ' !py-2 text-xs'}
              />

              <div className="grid gap-1">
                <div
                  ref={carouselRef}
                  onScroll={onCarouselScroll}
                  className="relative flex snap-x snap-mandatory items-center gap-3 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  style={{ paddingInline: 'calc(50% - 30px)' }}
                >
                  {EFFECTS.map((fx) => {
                    const active = fx.id === effectId;
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        data-fx={fx.id}
                        onClick={() => pickEffect(fx.id)}
                        aria-label={fx.label}
                        className={`relative grid shrink-0 snap-center place-items-center overflow-hidden rounded-full bg-black outline-none transition-all duration-200 ${
                          active
                            ? 'h-[60px] w-[60px] ring-[3px] ring-white'
                            : 'h-11 w-11 opacity-85 ring-1 ring-white/30'
                        }`}
                      >
                        <canvas
                          ref={(el) => {
                            thumbRefs.current[fx.id] = el;
                          }}
                          width={72}
                          height={72}
                          className="h-full w-full object-cover"
                        />
                        {fx.id === 'none' && (
                          <span className="absolute inset-0 grid place-items-center bg-black/35 text-white">
                            <X size={active ? 22 : 16} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="text-center text-xs font-semibold text-white/90">{activeFx.label}</div>
              </div>

              {!camError && (
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={triggerCameraAction}
                  className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold outline-none transition active:scale-95 disabled:opacity-45 ${
                    countdown !== null
                      ? 'bg-white/15 text-lilac ring-1 ring-white/25'
                      : circleRecording
                        ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
                        : camMode === 'photo'
                          ? 'bg-gradient-to-r from-coral to-[#FF8EA8] text-ink shadow-md shadow-coral/25'
                          : 'bg-gold text-ink shadow-md shadow-gold/20'
                  }`}
                >
                  {countdown !== null ? (
                    <>
                      <X size={15} />
                      <span>Отменить таймер ({countdown}с)</span>
                    </>
                  ) : camMode === 'photo' ? (
                    <>
                      <Camera size={16} />
                      <span>{vibeUploading ? 'Отправляю…' : 'Сфоткать и отправить'}</span>
                    </>
                  ) : circleRecording ? (
                    <>
                      <Square size={15} className="fill-white" />
                      <span>Остановить и отправить ({formatSec(circleElapsed)})</span>
                    </>
                  ) : (
                    <>
                      <Video size={16} />
                      <span>{vibeUploading ? 'Загружаю кружочек…' : 'Записать кружочек (до 8 сек)'}</span>
                    </>
                  )}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Категории и варианты статусов вайб-чека */}
        <div className="grid gap-2 border-t border-white/10 pt-3">
          <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {VIBE_GROUPS.map((g) => {
              const active = vibeGroup === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setVibeGroup(g.id)}
                  className={`relative shrink-0 rounded-full px-2.5 py-1 text-[11px] outline-none transition ${
                    active ? 'font-semibold text-ink' : 'text-lilac/65 hover:text-lilac'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="vibeGroupPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-gold shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{g.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleModes.map((item) => {
              const active = myVibe.mode === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => saveVibe({ mode: item.label, battery: batteryDraft }, true)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium outline-none transition active:scale-95 ${
                    active
                      ? 'bg-coral font-semibold text-ink shadow-sm shadow-coral/20'
                      : 'bg-black/40 text-lilac/80 ring-1 ring-white/10 hover:text-lilac'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {vibeGroup === 'all' && (
              <button
                type="button"
                onClick={() => setShowAllModes((v) => !v)}
                className="flex items-center gap-1 rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-gold ring-1 ring-gold/30 outline-none transition hover:bg-gold/10"
              >
                <span>{showAllModes ? 'Свернуть' : `Ещё (+${VIBE_ITEMS.length - visibleModes.length})`}</span>
                {showAllModes ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ───── Форма отправки настроения ───── */}
      <section className={card + ' grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 ring-1 ring-white/10'}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-gold" />
            <h3 className="font-hand text-2xl leading-none text-gold">Поделиться чувством</h3>
          </div>
          <span className="text-[11px] text-lilac/50">двойной тап по сообщению = ❤️</span>
        </div>

        <div className="flex items-center justify-between gap-1 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {EMOJI.map((e) => {
            const active = emoji === e;
            return (
              <motion.button
                key={e}
                type="button"
                whileTap={{ scale: 0.88 }}
                animate={{ scale: active ? 1.15 : 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                onClick={() => setEmoji(e)}
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-2xl outline-none transition ${
                  active
                    ? 'bg-coral/25 ring-2 ring-coral shadow-md shadow-coral/15'
                    : 'bg-ink/45 opacity-75 hover:opacity-100'
                }`}
              >
                {e}
              </motion.button>
            );
          })}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => applyTag(tag)}
              className="shrink-0 rounded-full bg-ink/55 px-3 py-1 text-xs text-lilac/80 ring-1 ring-white/10 outline-none transition hover:bg-ink/85 hover:text-lilac active:scale-95"
            >
              + {tag}
            </button>
          ))}
        </div>

        {replyQuote && (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-coral/15 px-3 py-2 text-xs text-lilac ring-1 ring-coral/35">
            <div className="flex min-w-0 items-center gap-1.5">
              <CornerUpLeft size={13} className="shrink-0 text-coral" />
              <span className="truncate">Ответ на: «{replyQuote}»</span>
            </div>
            <button
              type="button"
              onClick={() => setReplyQuote(null)}
              className="shrink-0 rounded-full p-0.5 text-lilac/65 outline-none hover:text-lilac"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="relative">
          <textarea
            ref={composerRef}
            className={inp + ' pr-14'}
            rows={2}
            placeholder="Что ты сейчас чувствуешь?"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                send();
              }
            }}
          />
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={send}
            disabled={!body.trim() || sending}
            aria-label="Отправить"
            className="absolute bottom-2.5 right-2.5 grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-r from-coral to-[#FF8EA8] text-ink shadow-md shadow-coral/25 outline-none transition disabled:opacity-35"
          >
            <Send size={15} />
          </motion.button>
        </div>
      </section>

      {/* ───── Фильтр ленты чувств ───── */}
      {moods.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1 rounded-full bg-ink/70 p-1 ring-1 ring-white/10">
            {(
              [
                { id: 'all', label: `Все (${moods.length})` },
                { id: 'partner', label: 'От партнёра ♥' },
                { id: 'loved', label: `Любимые (${lovedIds.length})` },
              ] as { id: FeedFilter; label: string }[]
            ).map((tab) => {
              const active = feedFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedFilter(tab.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold outline-none transition ${
                    active ? 'bg-plum text-gold ring-1 ring-gold/30' : 'text-lilac/60 hover:text-lilac'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ───── Лента настроений ───── */}
      {filteredMoods.length === 0 ? (
        <div className={card + ' py-8 text-center text-xs text-lilac/55'}>
          {feedFilter === 'loved'
            ? 'Пока нет отмеченных сердечком записей — нажми дважды на любую карточку 💗'
            : feedFilter === 'partner'
              ? 'От партнёра пока нет записей в ленте'
              : 'Здесь появится ваша лента настроений ✨'}
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5">
          {filteredMoods.map((m, i) => {
            const mine = m.author === me;
            const prevDay = i > 0 ? dayLabel(filteredMoods[i - 1].created_at) : null;
            const curDay = dayLabel(m.created_at);
            const showDay = curDay !== prevDay;
            const loved = lovedIds.includes(m.id);
            const parsed = parseMoodReply(m.body);

            return (
              <div key={m.id} className="grid gap-2">
                {showDay && (
                  <div className="my-1 flex items-center gap-3 text-[11px] font-medium text-lilac/50">
                    <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                    <span className="rounded-full bg-white/5 px-2.5 py-0.5">{curDay}</span>
                    <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                  </div>
                )}

                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`group flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}
                >
                  <span className="select-none text-3xl sm:text-4xl">{m.emoji}</span>

                  <div
                    onClick={() => handleBubbleTap(m.id)}
                    className={`relative max-w-[82%] cursor-pointer select-none rounded-3xl px-4 py-3 shadow-md transition ${
                      mine
                        ? 'rounded-br-md bg-gradient-to-br from-coral to-[#FF8AA3] text-ink shadow-coral/15'
                        : 'rounded-bl-md bg-plum/85 text-lilac ring-1 ring-white/12'
                    }`}
                  >
                    {/* Всплеск сердца при двойном тапе */}
                    <AnimatePresence>
                      {burstMoodId === m.id && (
                        <motion.span
                          initial={{ scale: 0.4, opacity: 0 }}
                          animate={{ scale: 1.35, opacity: 1 }}
                          exit={{ scale: 1.7, opacity: 0 }}
                          transition={{ duration: 0.45 }}
                          className="pointer-events-none absolute inset-0 grid place-items-center text-4xl drop-shadow-lg"
                        >
                          ❤️
                        </motion.span>
                      )}
                    </AnimatePresence>

                    {parsed.quote && (
                      <div
                        className={`mb-1.5 rounded-xl border-l-2 px-2.5 py-1 text-xs ${
                          mine
                            ? 'border-ink/45 bg-black/10 text-ink/80'
                            : 'border-coral bg-black/30 text-lilac/75'
                        }`}
                      >
                        {parsed.quote}
                      </div>
                    )}

                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{parsed.text}</p>

                    <div
                      className={`mt-1.5 flex items-center justify-between gap-3 text-[11px] ${
                        mine ? 'text-ink/70' : 'text-lilac/50'
                      }`}
                    >
                      <span>
                        {new Date(m.created_at).toLocaleTimeString('ru-RU', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => startReplyTo(m)}
                          title="Ответить"
                          aria-label="Ответить"
                          className="opacity-70 outline-none transition hover:opacity-100"
                        >
                          <CornerUpLeft size={12} />
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleLove(m.id)}
                          aria-label="Отметить сердечком"
                          className={`outline-none transition active:scale-125 ${
                            loved ? 'scale-110' : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {loved ? '❤️' : '🤍'}
                        </button>

                        {mine && (
                          confirmDelMoodId === m.id ? (
                            <span className="flex items-center gap-1 rounded-full bg-black/20 px-1.5 py-0.2 text-[10px] font-bold">
                              <button
                                type="button"
                                onClick={() => removeMood(m.id)}
                                className="underline outline-none"
                              >
                                Да
                              </button>
                              <span>/</span>
                              <button
                                type="button"
                                onClick={() => setConfirmDelMoodId(null)}
                                className="outline-none"
                              >
                                Нет
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelMoodId(m.id)}
                              aria-label="Удалить"
                              className="opacity-70 outline-none transition hover:opacity-100"
                            >
                              <Trash2 size={12} />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>
      )}

      {/* Просмотр фото или видео-кружочка со звуком */}
      <AnimatePresence>
        {previewData && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
            onClick={() => setPreviewData(null)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="relative grid max-w-[90vw] justify-items-center gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                aria-label="Закрыть"
                className="absolute -top-11 right-0 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20 outline-none hover:bg-white/20"
              >
                <X size={18} />
              </button>

              {previewData.kind === 'video' ? (
                <div className="h-72 w-72 overflow-hidden rounded-full ring-2 ring-coral/70 shadow-2xl sm:h-80 sm:w-80">
                  <video
                    src={previewData.url}
                    autoPlay
                    loop
                    controls
                    playsInline
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <img
                  src={previewData.url}
                  alt=""
                  className="max-h-[75vh] max-w-[90vw] rounded-3xl object-contain ring-1 ring-white/20"
                />
              )}
              {previewData.caption && (
                <div className="rounded-2xl bg-plum/95 px-4 py-2 text-center text-sm text-lilac ring-1 ring-coral/40">
                  <span className="mr-1.5 text-xs text-coral">{previewData.who}:</span>
                  <span className="font-medium">{previewData.caption}</span>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}