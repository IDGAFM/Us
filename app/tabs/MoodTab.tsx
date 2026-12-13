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
import { btn, card, inp } from '../shared/ui';
import { urlCache } from '../shared/utils';
import { removeMedia, resolveUrls, uploadMedia } from '../../lib/mediaStorage';

type LiveVibeMap = Record<string, VibeEntry>;

type FilterId =
  | 'none'
  | 'soft_glow'
  | 'peach'
  | 'paris'
  | 'y2k'
  | 'film'
  | 'neon'
  | 'mocha'
  | 'ccd'
  | 'bw'
  | 'win98'
  | 'halftone'
  | 'dreamy'
  | 'overexp'
  | 'flash';

type MaskId =
  | 'none'
  | 'soft_blush'
  | 'kitty_ar'
  | 'y2k_glasses'
  | 'angel_halo'
  | 'devil_horns'
  | 'butterfly'
  | 'kiss_marks'
  | 'nerd_star'
  | 'oval_glasses';

type VibeGroup = 'all' | 'love' | 'cozy' | 'mood' | 'together';
type FeedFilter = 'all' | 'loved' | 'partner';

type FaceGeometry = {
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  noseTip: { x: number; y: number };
  forehead: { x: number; y: number };
  chin: { x: number; y: number };
  leftCheek: { x: number; y: number };
  rightCheek: { x: number; y: number };
  angle: number;
  eyeDist: number;
  smiling: boolean;
};

const FILTERS: {
  id: FilterId;
  label: string;
  css: string;
  glow?: boolean;
  vignette?: number;
  lightLeak?: boolean;
  grain?: number;
  tint?: string;
  glowAlpha?: number;
  glowBlur?: number;
  bloom?: number;
  grainPasses?: number;
  pixelate?: boolean;
  dots?: boolean;
  frame?: 'win98';
}[] = [
  { id: 'none', label: 'Оригинал', css: 'none' },
  {
    id: 'win98',
    label: '🖥️ Win98',
    css: 'contrast(1.1) saturate(0.85) sepia(0.12) brightness(1.04)',
    pixelate: true,
    frame: 'win98',
    tint: 'rgba(150, 200, 170, 0.12)',
  },
  {
    id: 'halftone',
    label: '🔵 Полутон',
    css: 'grayscale(0.4) contrast(0.78) brightness(1.18)',
    tint: 'rgba(110, 125, 210, 0.3)',
    dots: true,
  },
  {
    id: 'dreamy',
    label: '🫧 Дымка',
    css: 'brightness(1.14) contrast(0.9) saturate(1.08)',
    glow: true,
    glowAlpha: 0.62,
    glowBlur: 0.032,
    bloom: 0.3,
    tint: 'rgba(255, 200, 215, 0.1)',
  },
  {
    id: 'overexp',
    label: '☀️ Пересвет',
    css: 'brightness(1.28) contrast(0.88) saturate(0.95)',
    glow: true,
    glowAlpha: 0.5,
    glowBlur: 0.028,
    bloom: 0.7,
  },
  {
    id: 'flash',
    label: '📸 Вспышка',
    css: 'contrast(1.22) saturate(1.3) brightness(1.1)',
    tint: 'rgba(255, 110, 110, 0.1)',
    grain: 0.5,
    grainPasses: 3,
    vignette: 0.18,
  },
  {
    id: 'soft_glow',
    label: '✨ Soft Glow',
    css: 'brightness(1.05) contrast(0.98) saturate(1.14)',
    glow: true,
    tint: 'rgba(255, 192, 214, 0.08)',
  },
  {
    id: 'peach',
    label: '🍑 Персик',
    css: 'saturate(1.26) sepia(0.18) brightness(1.06) contrast(1.03)',
    glow: true,
    tint: 'rgba(255, 175, 145, 0.1)',
  },
  {
    id: 'paris',
    label: '🥐 Париж',
    css: 'brightness(1.08) contrast(1.06) saturate(1.1)',
    tint: 'rgba(235, 220, 255, 0.08)',
  },
  {
    id: 'y2k',
    label: '⚡ Y2K',
    css: 'contrast(1.24) saturate(1.22) brightness(1.05)',
    vignette: 0.38,
    grain: 0.1,
  },
  {
    id: 'film',
    label: '🎞️ Плёнка',
    css: 'contrast(1.1) saturate(1.16) sepia(0.16)',
    lightLeak: true,
    grain: 0.09,
    vignette: 0.22,
  },
  {
    id: 'neon',
    label: '💜 Неон',
    css: 'saturate(1.55) hue-rotate(-14deg) contrast(1.12)',
    glow: true,
    tint: 'rgba(190, 90, 255, 0.12)',
    vignette: 0.28,
  },
  {
    id: 'mocha',
    label: '☕ Мокко',
    css: 'sepia(0.32) contrast(1.12) brightness(0.98) saturate(0.94)',
    vignette: 0.2,
  },
  {
    id: 'ccd',
    label: '📷 CCD 2006',
    css: 'contrast(1.14) saturate(0.92) hue-rotate(8deg) brightness(1.02)',
    vignette: 0.3,
    grain: 0.07,
  },
  {
    id: 'bw',
    label: '🖤 Нуар',
    css: 'grayscale(1) contrast(1.25) brightness(1.02)',
    vignette: 0.35,
    grain: 0.08,
  },
];

const MASKS: { id: MaskId; label: string }[] = [
  { id: 'none', label: 'Без маски' },
  { id: 'kiss_marks', label: '💋 Поцелуи' },
  { id: 'nerd_star', label: '🤓 Очки + 💢' },
  { id: 'oval_glasses', label: '👓 Овальные очки' },
  { id: 'soft_blush', label: '🌸 Румянец' },
  { id: 'kitty_ar', label: '🐱 Котик' },
  { id: 'y2k_glasses', label: '🕶️ Y2K очки' },
  { id: 'angel_halo', label: '😇 Нимб' },
  { id: 'devil_horns', label: '😈 Рожки' },
  { id: 'butterfly', label: '🦋 Бабочки' },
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

function defaultFaceGeometry(w: number, h: number): FaceGeometry {
  return {
    leftEye: { x: w * 0.38, y: h * 0.44 },
    rightEye: { x: w * 0.62, y: h * 0.44 },
    noseTip: { x: w * 0.5, y: h * 0.54 },
    forehead: { x: w * 0.5, y: h * 0.25 },
    chin: { x: w * 0.5, y: h * 0.74 },
    leftCheek: { x: w * 0.33, y: h * 0.56 },
    rightCheek: { x: w * 0.67, y: h * 0.56 },
    angle: 0,
    eyeDist: w * 0.24,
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

  const toPt = (idx: number) => {
    const p = lm[idx];
    const nx = mirror ? 1 - p.x : p.x;
    return { x: offsetX + nx * drawW, y: offsetY + p.y * drawH };
  };

  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
  });

  const e1 = mid(toPt(33), toPt(133));
  const e2 = mid(toPt(362), toPt(263));
  const [leftEye, rightEye] = e1.x <= e2.x ? [e1, e2] : [e2, e1];

  const c1 = toPt(50);
  const c2 = toPt(280);
  const [leftCheek, rightCheek] = c1.x <= c2.x ? [c1, c2] : [c2, c1];

  const noseTip = toPt(1);
  const forehead = toPt(10);
  const chin = toPt(152);
  const angle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const eyeDist = Math.max(24, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));

  const cats = result?.faceBlendshapes?.[0]?.categories || [];
  const smileScore =
    (cats.find((c: any) => c.categoryName === 'mouthSmileLeft')?.score || 0) +
    (cats.find((c: any) => c.categoryName === 'mouthSmileRight')?.score || 0);

  return {
    leftEye,
    rightEye,
    noseTip,
    forehead,
    chin,
    leftCheek,
    rightCheek,
    angle,
    eyeDist,
    smiling: smileScore > 0.75,
  };
}

function smoothFace(prev: FaceGeometry | null, next: FaceGeometry): FaceGeometry {
  if (!prev) return next;
  const k = 0.45;
  const lerp = (a: number, b: number) => a + (b - a) * k;
  const lerpPt = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
  });
  return {
    leftEye: lerpPt(prev.leftEye, next.leftEye),
    rightEye: lerpPt(prev.rightEye, next.rightEye),
    noseTip: lerpPt(prev.noseTip, next.noseTip),
    forehead: lerpPt(prev.forehead, next.forehead),
    chin: lerpPt(prev.chin, next.chin),
    leftCheek: lerpPt(prev.leftCheek, next.leftCheek),
    rightCheek: lerpPt(prev.rightCheek, next.rightCheek),
    angle: lerp(prev.angle, next.angle),
    eyeDist: lerp(prev.eyeDist, next.eyeDist),
    smiling: next.smiling,
  };
}

function drawHeartPath(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  const topY = y - size * 0.3;
  ctx.moveTo(x, topY + size * 0.3);
  ctx.bezierCurveTo(x, topY, x - size * 0.5, topY, x - size * 0.5, topY + size * 0.3);
  ctx.bezierCurveTo(
    x - size * 0.5,
    topY + size * 0.65,
    x,
    topY + size * 0.85,
    x,
    topY + size
  );
  ctx.bezierCurveTo(
    x,
    topY + size * 0.85,
    x + size * 0.5,
    topY + size * 0.65,
    x + size * 0.5,
    topY + size * 0.3
  );
  ctx.bezierCurveTo(x + size * 0.5, topY, x, topY, x, topY + size * 0.3);
  ctx.closePath();
}

function drawButterfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  colorA: string,
  colorB: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.shadowColor = colorA;
  ctx.shadowBlur = size * 0.45;

  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    const grad = ctx.createLinearGradient(0, -size * 0.5, size, size * 0.5);
    grad.addColorStop(0, colorA);
    grad.addColorStop(1, colorB);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.45, -size * 0.85, size * 1.15, -size * 0.45, size * 0.72, size * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.75, size * 0.05, size * 0.68, size * 0.72, size * 0.14, size * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.06, size * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}


// ───── Доп. эффекты в стиле TikTok: рамка Win98, пиксели, полутон, маски ─────

const WIN98 = { x: 0.035, y: 0.215, w: 0.93, h: 0.685 };

function contentRect(filterId: FilterId, w: number, h: number) {
  const f = FILTERS.find((x) => x.id === filterId);
  if (f?.frame === 'win98') return { x: WIN98.x * w, y: WIN98.y * h, w: WIN98.w * w, h: WIN98.h * h };
  return { x: 0, y: 0, w, h };
}

let pixCanvas: HTMLCanvasElement | null = null;
function drawPixelated(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  R: { x: number; y: number; w: number; h: number },
  css: string,
  mirror: boolean
) {
  const tw = 72;
  const th = Math.max(8, Math.round((tw * R.h) / R.w));
  if (!pixCanvas) pixCanvas = document.createElement('canvas');
  if (pixCanvas.width !== tw || pixCanvas.height !== th) {
    pixCanvas.width = tw;
    pixCanvas.height = th;
  }
  const pctx = pixCanvas.getContext('2d');
  if (!pctx) return;
  const cover = Math.max(tw / srcW, th / srcH);
  const dw = srcW * cover;
  const dh = srcH * cover;
  pctx.save();
  pctx.clearRect(0, 0, tw, th);
  if (mirror) {
    pctx.translate(tw, 0);
    pctx.scale(-1, 1);
  }
  pctx.drawImage(source, (tw - dw) / 2, (th - dh) / 2, dw, dh);
  pctx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.filter = css;
  ctx.drawImage(pixCanvas, R.x, R.y, R.w, R.h);
  ctx.restore();
}

const dotTiles = new Map<number, HTMLCanvasElement>();
function getDotTile(cell: number) {
  let t = dotTiles.get(cell);
  if (t) return t;
  t = document.createElement('canvas');
  t.width = cell;
  t.height = cell;
  const c = t.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, cell, cell);
  c.fillStyle = 'rgb(70, 80, 140)';
  c.beginPath();
  c.arc(cell / 2, cell / 2, cell * 0.3, 0, Math.PI * 2);
  c.fill();
  dotTiles.set(cell, t);
  return t;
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
    const light = raised ? '#ffffff' : '#808080';
    const dark = raised ? '#808080' : '#ffffff';
    ctx.fillStyle = light;
    ctx.fillRect(x, y, bw, t);
    ctx.fillRect(x, y, t, bh);
    ctx.fillStyle = dark;
    ctx.fillRect(x, y + bh - t, bw, t);
    ctx.fillRect(x + bw - t, y, t, bh);
  };

  ctx.save();
  // серые полосы вокруг области камеры (сама картинка под ними не трогается)
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(0, 0, w, cy);
  ctx.fillRect(0, cy + ch, w, h - cy - ch);
  ctx.fillRect(0, cy, cx, ch);
  ctx.fillRect(cx + cw, cy, w - cx - cw, ch);
  bevel(0, 0, w, h, true);

  // заголовок
  const tx = 4 * u;
  const ty = 4 * u;
  const tw = w - 8 * u;
  const th = 34 * u;
  const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0);
  tg.addColorStop(0, '#0a0ab4');
  tg.addColorStop(1, '#1a8ae0');
  ctx.fillStyle = tg;
  ctx.fillRect(tx, ty, tw, th);

  // иконка «монитор»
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

  // кнопки окна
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

  // меню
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

  // «вдавленная» рамка вокруг камеры
  bevel(cx - 2 * u, cy - 2 * u, cw + 4 * u, ch + 4 * u, false);

  // статус-бар
  const sy = cy + ch + 5 * u;
  const sh = h - sy - 5 * u;
  bevel(4 * u, sy, w * 0.58, sh, false);
  bevel(4 * u + w * 0.58 + 3 * u, sy, w - 8 * u - w * 0.58 - 3 * u, sh, false);
  ctx.fillStyle = '#000';
  ctx.font = `${Math.round(17 * u)}px ${FONT}`;
  ctx.fillText('1 object(s)', 12 * u, sy + sh / 2 + u);

  // уголок для ресайза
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

// Отпечаток помады
function drawKiss(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) {
  const w = s;
  const h = s * 0.62;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(190, 32, 48, 0.9)';

  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.bezierCurveTo(-w * 0.28, -h * 0.55, -w * 0.1, -h * 0.62, 0, -h * 0.3);
  ctx.bezierCurveTo(w * 0.1, -h * 0.62, w * 0.28, -h * 0.55, w / 2, 0);
  ctx.bezierCurveTo(w * 0.25, h * 0.08, -w * 0.25, h * 0.08, -w / 2, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.bezierCurveTo(-w * 0.3, h * 0.95, w * 0.3, h * 0.95, w / 2, 0);
  ctx.bezierCurveTo(w * 0.25, h * 0.12, -w * 0.25, h * 0.12, -w / 2, 0);
  ctx.closePath();
  ctx.fill();

  // светлая щель между губами
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(255, 215, 220, 0.38)';
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.4, h * 0.02);
  ctx.quadraticCurveTo(0, h * 0.1, w * 0.4, h * 0.02);
  ctx.stroke();
  ctx.restore();
}

// Значок «злюсь» 💢
function drawAnger(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(214, 69, 69, 0.92)';
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * s * 0.14, sy * s);
      ctx.quadraticCurveTo(sx * s * 0.14, sy * s * 0.14, sx * s, sy * s * 0.14);
      ctx.quadraticCurveTo(sx * s * 0.58, sy * s * 0.58, sx * s * 0.14, sy * s);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// Пиксельная звёздочка с мордочкой (W — белый, # и E — чёрный)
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
      ctx.fillStyle = ch === 'W' ? '#ffffff' : '#111111';
      ctx.fillRect(x0 + c * px, y0 + r * px, px + 0.5, px + 0.5);
    }
  }
  ctx.restore();
}

function drawArMask(ctx: CanvasRenderingContext2D, w: number, h: number, mask: MaskId, face: FaceGeometry) {
  if (mask === 'none') return;
  const d = face.eyeDist;
  const eyeMid = {
    x: (face.leftEye.x + face.rightEye.x) * 0.5,
    y: (face.leftEye.y + face.rightEye.y) * 0.5,
  };

  ctx.save();

  if (mask === 'soft_blush') {
    for (const cheek of [face.leftCheek, face.rightCheek]) {
      const r = d * 0.52;
      const g = ctx.createRadialGradient(cheek.x, cheek.y, r * 0.08, cheek.x, cheek.y, r);
      g.addColorStop(0, 'rgba(255, 105, 145, 0.42)');
      g.addColorStop(0.6, 'rgba(255, 130, 165, 0.18)');
      g.addColorStop(1, 'rgba(255, 130, 165, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cheek.x, cheek.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const ng = ctx.createRadialGradient(
      face.noseTip.x,
      face.noseTip.y,
      1,
      face.noseTip.x,
      face.noseTip.y,
      d * 0.16
    );
    ng.addColorStop(0, 'rgba(255, 240, 245, 0.55)');
    ng.addColorStop(1, 'rgba(255, 240, 245, 0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(face.noseTip.x, face.noseTip.y, d * 0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(face.noseTip.x, face.noseTip.y - d * 0.14);
    ctx.rotate(face.angle);
    ctx.fillStyle = 'rgba(255, 235, 240, 0.55)';
    const freckles = [
      [-0.36, 0.04],
      [-0.24, -0.03],
      [-0.14, 0.05],
      [0.14, 0.05],
      [0.24, -0.03],
      [0.36, 0.04],
    ];
    for (const [fx, fy] of freckles) {
      ctx.beginPath();
      ctx.arc(fx * d, fy * d, Math.max(1.2, d * 0.016), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const heartScale = face.smiling ? 1.25 : 1;
    ctx.fillStyle = 'rgba(255, 122, 162, 0.9)';
    ctx.shadowColor = '#FF7A93';
    ctx.shadowBlur = 10;
    drawHeartPath(ctx, face.leftCheek.x - d * 0.25, face.leftCheek.y - d * 0.12, d * 0.22 * heartScale);
    ctx.fill();
    drawHeartPath(ctx, face.rightCheek.x + d * 0.25, face.rightCheek.y - d * 0.12, d * 0.22 * heartScale);
    ctx.fill();
  } else if (mask === 'kitty_ar') {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y);
    ctx.rotate(face.angle);

    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * d * 0.62, -d * 0.18);
      ctx.rotate(dir * 0.24);

      ctx.fillStyle = '#1E152A';
      ctx.strokeStyle = 'rgba(255, 138, 174, 0.75)';
      ctx.lineWidth = Math.max(2, d * 0.025);
      ctx.beginPath();
      ctx.moveTo(-d * 0.34, d * 0.24);
      ctx.quadraticCurveTo(-d * 0.08, -d * 0.55, 0, -d * 0.52);
      ctx.quadraticCurveTo(d * 0.08, -d * 0.55, d * 0.34, d * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const earGrad = ctx.createLinearGradient(0, -d * 0.4, 0, d * 0.2);
      earGrad.addColorStop(0, '#FF85A6');
      earGrad.addColorStop(1, '#FFC2D4');
      ctx.fillStyle = earGrad;
      ctx.beginPath();
      ctx.moveTo(-d * 0.2, d * 0.16);
      ctx.quadraticCurveTo(0, -d * 0.36, 0, -d * 0.34);
      ctx.quadraticCurveTo(0, -d * 0.36, d * 0.2, d * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(face.noseTip.x, face.noseTip.y);
    ctx.rotate(face.angle);
    ctx.fillStyle = '#FF7A93';
    drawHeartPath(ctx, 0, -d * 0.06, d * 0.2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 240, 246, 0.72)';
    ctx.lineWidth = Math.max(1.5, d * 0.018);
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      for (const row of [-0.04, 0.06, 0.16]) {
        ctx.beginPath();
        ctx.moveTo(dir * d * 0.34, row * d);
        ctx.quadraticCurveTo(dir * d * 0.65, (row - 0.04) * d, dir * d * 0.92, (row + 0.03) * d);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (mask === 'y2k_glasses') {
    ctx.save();
    ctx.translate(eyeMid.x, eyeMid.y);
    ctx.rotate(face.angle);

    const lensW = d * 0.78;
    const lensH = d * 0.38;
    const gap = d * 0.12;

    const glassGrad = ctx.createLinearGradient(0, -lensH * 0.5, 0, lensH * 0.5);
    glassGrad.addColorStop(0, 'rgba(35, 16, 58, 0.88)');
    glassGrad.addColorStop(0.5, 'rgba(130, 52, 138, 0.78)');
    glassGrad.addColorStop(1, 'rgba(255, 122, 147, 0.75)');

    ctx.strokeStyle = '#FFD6E0';
    ctx.lineWidth = Math.max(2, d * 0.026);
    ctx.fillStyle = glassGrad;

    ctx.beginPath();
    ctx.moveTo(-gap, -lensH * 0.15);
    ctx.quadraticCurveTo(0, -lensH * 0.3, gap, -lensH * 0.15);
    ctx.stroke();

    for (const dir of [-1, 1]) {
      const lx = dir === -1 ? -gap - lensW : gap;
      ctx.beginPath();
      ctx.roundRect(lx, -lensH * 0.45, lensW, lensH, lensH * 0.35);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(lx + lensW * 0.18, -lensH * 0.5);
      ctx.lineTo(lx + lensW * 0.36, -lensH * 0.5);
      ctx.lineTo(lx + lensW * 0.14, lensH * 0.6);
      ctx.lineTo(lx - lensW * 0.04, lensH * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (mask === 'angel_halo') {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - d * 0.45);
    ctx.rotate(face.angle);

    ctx.shadowColor = '#FFD479';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#FFE7A3';
    ctx.lineWidth = Math.max(3, d * 0.055);
    ctx.beginPath();
    ctx.ellipse(0, 0, d * 0.72, d * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, d * 0.02);
    ctx.beginPath();
    ctx.ellipse(0, 0, d * 0.72, d * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (mask === 'devil_horns') {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - d * 0.08);
    ctx.rotate(face.angle);

    ctx.shadowColor = '#FF4769';
    ctx.shadowBlur = 14;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * d * 0.5, 0);
      ctx.scale(dir, 1);
      const hornGrad = ctx.createLinearGradient(0, 0, d * 0.2, -d * 0.55);
      hornGrad.addColorStop(0, '#7A1633');
      hornGrad.addColorStop(1, '#FF6B8B');
      ctx.fillStyle = hornGrad;
      ctx.beginPath();
      ctx.moveTo(-d * 0.14, d * 0.08);
      ctx.quadraticCurveTo(-d * 0.05, -d * 0.38, d * 0.24, -d * 0.52);
      ctx.quadraticCurveTo(d * 0.22, -d * 0.15, d * 0.15, d * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (mask === 'kiss_marks') {
    ctx.save();
    ctx.translate(eyeMid.x, eyeMid.y);
    ctx.rotate(face.angle);
    // [x, y, размер, поворот] в долях расстояния между глазами
    const kisses: [number, number, number, number][] = [
      [-0.3, -0.62, 0.3, -0.3],
      [0.3, -0.55, 0.26, 0.25],
      [0.12, 0.22, 0.2, 0.4],
      [-0.62, 0.42, 0.34, -0.5],
      [-0.5, 0.72, 0.3, 0.4],
      [-0.8, 0.62, 0.26, -0.2],
      [0.6, 0.4, 0.34, 0.5],
      [0.45, 0.74, 0.3, -0.4],
      [0.74, 0.62, 0.26, 0.3],
      [0.28, 0.94, 0.26, 0.2],
    ];
    for (const [kx, ky, ks, kr] of kisses) drawKiss(ctx, kx * d, ky * d, ks * d, kr);
    ctx.restore();
  } else if (mask === 'nerd_star' || mask === 'oval_glasses') {
    if (mask === 'nerd_star') {
      drawPixelStar(ctx, face.chin.x, face.chin.y + d * 0.12, d * 0.042, face.angle);
    }
    ctx.save();
    ctx.translate(eyeMid.x, eyeMid.y);
    ctx.rotate(face.angle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (mask === 'nerd_star') {
      const lw = d * 0.8;
      const lh = d * 0.64;
      ctx.strokeStyle = '#0c0c10';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.lineWidth = Math.max(3, d * 0.075);
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(dir * d * 0.5 - lw / 2, d * 0.02 - lh / 2, lw, lh, d * 0.13);
        ctx.fill();
        ctx.stroke();
        // дужка
        ctx.beginPath();
        ctx.moveTo(dir * (d * 0.5 + lw / 2), -d * 0.12);
        ctx.lineTo(dir * (d * 0.5 + lw / 2 + d * 0.32), -d * 0.16);
        ctx.stroke();
        // блик-«заклёпка» на внешнем углу
        ctx.save();
        ctx.translate(dir * (d * 0.5 + lw / 2 - d * 0.03), d * 0.02 - lh / 2 + d * 0.02);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ffffff';
        const st = d * 0.035;
        ctx.fillRect(-st, -st, st * 2, st * 2);
        ctx.restore();
      }
      // переносица
      ctx.beginPath();
      ctx.moveTo(-(d * 0.5 - lw / 2), -d * 0.04);
      ctx.quadraticCurveTo(0, -d * 0.12, d * 0.5 - lw / 2, -d * 0.04);
      ctx.stroke();

      drawAnger(ctx, d * 1.12, -d * 0.5, d * 0.34, 0.2);
    } else {
      const lw = d * 0.84;
      const lh = d * 0.5;
      ctx.strokeStyle = '#1b1d2b';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = Math.max(2, d * 0.04);
      for (const dir of [-1, 1]) {
        const tilt = -dir * 0.16;
        ctx.beginPath();
        ctx.ellipse(dir * d * 0.5, d * 0.04, lw / 2, lh / 2, tilt, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // блик
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = Math.max(1.5, d * 0.02);
        ctx.beginPath();
        ctx.ellipse(dir * d * 0.5, d * 0.04, lw / 2 - d * 0.07, lh / 2 - d * 0.07, tilt, Math.PI * 1.05, Math.PI * 1.4);
        ctx.stroke();
        ctx.restore();
        // дужка
        ctx.beginPath();
        ctx.moveTo(dir * (d * 0.5 + lw / 2 - d * 0.02), -d * 0.02);
        ctx.lineTo(dir * (d * 0.5 + lw / 2 + d * 0.3), -d * 0.08);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-(d * 0.5 - lw / 2) - d * 0.01, d * 0.0);
      ctx.quadraticCurveTo(0, -d * 0.1, d * 0.5 - lw / 2 + d * 0.01, d * 0.0);
      ctx.stroke();
    }
    ctx.restore();
  } else if (mask === 'butterfly') {
    for (const cheek of [face.leftCheek, face.rightCheek]) {
      const r = d * 0.45;
      const g = ctx.createRadialGradient(cheek.x, cheek.y, r * 0.1, cheek.x, cheek.y, r);
      g.addColorStop(0, 'rgba(255, 140, 185, 0.32)');
      g.addColorStop(1, 'rgba(255, 140, 185, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cheek.x, cheek.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    drawButterfly(
      ctx,
      face.rightEye.x + d * 0.62,
      face.rightEye.y - d * 0.28,
      d * 0.34,
      face.angle + 0.28,
      '#FF9EC4',
      '#FFD479'
    );
    drawButterfly(
      ctx,
      face.leftCheek.x - d * 0.38,
      face.leftCheek.y + d * 0.14,
      d * 0.24,
      face.angle - 0.35,
      '#C792EA',
      '#FF7A93'
    );
    drawButterfly(
      ctx,
      face.forehead.x - d * 0.55,
      face.forehead.y - d * 0.32,
      d * 0.22,
      face.angle - 0.15,
      '#FFD479',
      '#FF9EC4'
    );
  }

  ctx.restore();
  void w;
  void h;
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
  const f = FILTERS.find((x) => x.id === filterId) || FILTERS[0];
  const R = contentRect(filterId, w, h);
  const coverScale = Math.max(R.w / srcW, R.h / srcH);
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const offsetX = R.x + (R.w - drawW) / 2;
  const offsetY = R.y + (R.h - drawH) / 2;
  const mirrorX = 2 * R.x + R.w;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // всё, что рисуется на картинке, обрезаем по области камеры (важно для рамки Win98)
  ctx.save();
  if (f.frame) {
    ctx.beginPath();
    ctx.rect(R.x, R.y, R.w, R.h);
    ctx.clip();
  }

  if (f.pixelate) {
    drawPixelated(ctx, source, srcW, srcH, R, f.css, mirror);
  } else {
    ctx.save();
    ctx.filter = f.css;
    if (mirror) {
      ctx.translate(mirrorX, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  if (f.glow) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = f.glowAlpha ?? 0.24;
    ctx.filter = `${f.css === 'none' ? '' : f.css} blur(${Math.round(w * (f.glowBlur ?? 0.018))}px)`;
    if (mirror) {
      ctx.translate(mirrorX, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  if (f.bloom) {
    const bc = face?.noseTip ?? { x: w * 0.5, y: h * 0.45 };
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bg = ctx.createRadialGradient(bc.x, bc.y, w * 0.04, bc.x, bc.y, w * 0.75);
    bg.addColorStop(0, `rgba(255, 255, 255, ${f.bloom})`);
    bg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (f.tint) {
    ctx.save();
    ctx.fillStyle = f.tint;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (f.lightLeak) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const leak = ctx.createLinearGradient(0, 0, w * 0.55, h * 0.6);
    leak.addColorStop(0, 'rgba(255, 115, 55, 0.34)');
    leak.addColorStop(0.5, 'rgba(255, 180, 90, 0.1)');
    leak.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (f.vignette) {
    ctx.save();
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(10, 6, 18, ${f.vignette})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (f.grain) {
    const gc = getGrainCanvas();
    if (gc) {
      ctx.save();
      ctx.globalAlpha = f.grain;
      ctx.globalCompositeOperation = 'overlay';
      const pat = ctx.createPattern(gc, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        for (let i = 0; i < (f.grainPasses || 1); i++) ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  if (f.dots) {
    const cell = Math.max(3, Math.round(w / 64));
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.6;
    const dp = ctx.createPattern(getDotTile(cell), 'repeat');
    if (dp) {
      ctx.fillStyle = dp;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  if (face) {
    drawArMask(ctx, w, h, maskId, face);
  } else {
    ctx.save();
    ctx.translate(R.x, R.y);
    drawArMask(ctx, R.w, R.h, maskId, defaultFaceGeometry(R.w, R.h));
    ctx.restore();
  }

  ctx.restore(); // конец clip по области камеры

  if (f.frame === 'win98') drawWin98Chrome(ctx, w, h);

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
  drawStyledFrame(ctx, source, srcW, srcH, size, size, filterId, maskId, mirror, face);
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
  const [filterId, setFilterId] = useState<FilterId>('soft_glow');
  const [maskId, setMaskId] = useState<MaskId>('none');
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
            const R = contentRect(filterRef.current, w, h);
            const coverScale = Math.max(R.w / srcW, R.h / srcH);
            const drawW = srcW * coverScale;
            const drawH = srcH * coverScale;
            const offsetX = R.x + (R.w - drawW) / 2;
            const offsetY = R.y + (R.h - drawH) / 2;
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

        const ctx = canvas.getContext('2d');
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

    const scaleRatio = 640 / 320;
    const scaledFace = latestFaceRef.current
      ? {
          leftEye: {
            x: latestFaceRef.current.leftEye.x * scaleRatio,
            y: latestFaceRef.current.leftEye.y * scaleRatio,
          },
          rightEye: {
            x: latestFaceRef.current.rightEye.x * scaleRatio,
            y: latestFaceRef.current.rightEye.y * scaleRatio,
          },
          noseTip: {
            x: latestFaceRef.current.noseTip.x * scaleRatio,
            y: latestFaceRef.current.noseTip.y * scaleRatio,
          },
          forehead: {
            x: latestFaceRef.current.forehead.x * scaleRatio,
            y: latestFaceRef.current.forehead.y * scaleRatio,
          },
          chin: {
            x: latestFaceRef.current.chin.x * scaleRatio,
            y: latestFaceRef.current.chin.y * scaleRatio,
          },
          leftCheek: {
            x: latestFaceRef.current.leftCheek.x * scaleRatio,
            y: latestFaceRef.current.leftCheek.y * scaleRatio,
          },
          rightCheek: {
            x: latestFaceRef.current.rightCheek.x * scaleRatio,
            y: latestFaceRef.current.rightCheek.y * scaleRatio,
          },
          angle: latestFaceRef.current.angle,
          eyeDist: latestFaceRef.current.eyeDist * scaleRatio,
          smiling: latestFaceRef.current.smiling,
        }
      : null;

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
                <span className="text-[10px] font-medium uppercase tracking-wider text-lilac/45">
                  Фильтры
                </span>
                <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterId(f.id)}
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium outline-none transition ${
                        filterId === f.id
                          ? 'bg-gold font-semibold text-ink'
                          : 'bg-white/5 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-1">
                <span className="text-[10px] font-medium uppercase tracking-wider text-lilac/45">
                  AR-маски
                </span>
                <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {MASKS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMaskId(m.id)}
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium outline-none transition ${
                        maskId === m.id
                          ? 'bg-coral font-semibold text-ink'
                          : 'bg-white/5 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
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