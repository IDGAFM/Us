import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Check,
  Mic,
  Pencil,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { VoicePill } from '../components/VoicePill';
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
  | 'bw';

type MaskId =
  | 'none'
  | 'soft_blush'
  | 'kitty_ar'
  | 'y2k_glasses'
  | 'angel_halo'
  | 'devil_horns'
  | 'butterfly';

type VibeGroup = 'all' | 'love' | 'cozy' | 'mood' | 'together';

type FaceGeometry = {
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  noseTip: { x: number; y: number };
  forehead: { x: number; y: number };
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
}[] = [
  { id: 'none', label: 'Оригинал', css: 'none' },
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
  const coverScale = Math.max(w / srcW, h / srcH);
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const offsetX = (w - drawW) / 2;
  const offsetY = (h - drawH) / 2;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.filter = f.css;
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
  ctx.restore();

  if (f.glow) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.24;
    ctx.filter = `${f.css === 'none' ? '' : f.css} blur(${Math.round(w * 0.018)}px)`;
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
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
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  drawArMask(ctx, w, h, maskId, face || defaultFaceGeometry(w, h));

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
    // Уже подписали ровно эти файлы этой версии: повторно не надо (иначе новая ссылка = новая загрузка файла)
    const key = paths.join('|') + '@' + vibeVer;
    if (signedKeyRef.current === key) return;
    signedKeyRef.current = key;
    let alive = true;
    (async () => {
      // файлы вайба перезаписываются по одному пути, поэтому ссылки подписываем заново на каждую версию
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
  const [previewData, setPreviewData] = useState<{
    url: string;
    kind: 'image' | 'video';
    caption?: string;
    who: string;
  } | null>(null);

  const [editingCaption, setEditingCaption] = useState(false);
  const [inlineCaptionDraft, setInlineCaptionDraft] = useState(myVibe.caption || '');

  // Камера: режим фото или видео-кружок
  const [camOpen, setCamOpen] = useState(false);
  const [camMode, setCamMode] = useState<'photo' | 'circle'>('photo');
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

  const stopCamera = () => {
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
        notifyPartner(
          me,
          `📡 <b>Вайб-чек обновился</b>\nСтатус: <b>${esc(nextMode)}</b> · 🔋 ${nextBattery}%`
        );
      }
    }
  };

  const uploadVibeBlob = async (blob: Blob) => {
    setVibeUploading(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = await uploadMedia(`vibe/${safeUid}.webp`, blob, 'image/webp');
      if (myVibe.videoPath) await removeMedia([myVibe.videoPath]);
      if (myVibe.photoPath && myVibe.photoPath !== path) void removeMedia([myVibe.photoPath]); // старая копия из Supabase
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
      setCamOpen(false);
    } catch (err: any) {
      alert('Не удалось отправить фото: ' + (err?.message || 'ошибка'));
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
      setCamOpen(false);
    } catch (err: any) {
      alert('Не удалось отправить кружочек: ' + (err?.message || 'ошибка'));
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
      alert(err?.message || 'Не удалось начать запись кружочка');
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
    } catch (err: any) {
      alert('Не удалось отправить голосовое: ' + (err?.message || 'ошибка'));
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
      alert(err?.message || 'Не удалось получить доступ к микрофону');
    }
  };

  const removeVibeVoice = async () => {
    if (!myVibe.voicePath || vibeUploading) return;
    setVibeUploading(true);
    try {
      await removeMedia([myVibe.voicePath]);
      await saveVibe({ voicePath: undefined, voiceDur: undefined });
    } finally {
      setVibeUploading(false);
    }
  };

  const captureFromCamera = async () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight || vibeUploading) return;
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
  };

  const saveInlineCaption = async () => {
    const clean = inlineCaptionDraft.trim();
    setEditingCaption(false);
    if (clean === (myVibe.caption || '')) return;
    await saveVibe({ caption: clean || undefined });
    if (clean) {
      notifyPartner(me, `✍️ <b>Подпись в вайб-чеке:</b>\n«${esc(clean)}»`);
    }
  };

  const [emoji, setEmoji] = useState('🥰');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [lovedIds, setLovedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('mood-loved') || '[]');
      if (Array.isArray(saved)) setLovedIds(saved);
    } catch {}
  }, []);

  const toggleLove = (id: string) => {
    setLovedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('mood-loved', JSON.stringify(next));
      } catch {}
      return next;
    });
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
    const { error } = await sb.from('moods').insert({ emoji, body: txt });
    setSending(false);
    if (error) {
      alert('Не отправилось: ' + error.message);
      return;
    }
    setBody('');
    await reload();
    roomSocket.broadcastSync('moods');
    notifyPartner(me, `${emoji || '💭'} <b>Новое настроение:</b>\n${esc(txt)}`);
  };

  const removeMood = async (id: string) => {
    if (!confirm('Удалить эту запись?')) return;
    const { error } = await sb.from('moods').delete().eq('id', id);
    if (error) {
      alert('Не удалилось: ' + error.message);
      return;
    }
    await reload();
    roomSocket.broadcastSync('moods');
  };

  const latestMine = moods.find((m) => m.author === me);
  const latestPartner = moods.find((m) => m.author !== me);

  const partnerPhotoUrl = partnerVibe?.photoPath ? urlCache.get(partnerVibe.photoPath) : undefined;
  const partnerVideoUrl = partnerVibe?.videoPath ? urlCache.get(partnerVibe.videoPath) : undefined;
  const partnerVoiceUrl = partnerVibe?.voicePath ? urlCache.get(partnerVibe.voicePath) : undefined;

  const myPhotoUrl = myVibe.photoPath ? urlCache.get(myVibe.photoPath) : undefined;
  const myVideoUrl = myVibe.videoPath ? urlCache.get(myVibe.videoPath) : undefined;
  const myVoiceUrl = myVibe.voicePath ? urlCache.get(myVibe.voicePath) : undefined;
  const hasMyVisual = Boolean(myVideoUrl || myPhotoUrl);

  const visibleModes = useMemo(
    () => (vibeGroup === 'all' ? VIBE_ITEMS : VIBE_ITEMS.filter((item) => item.group === vibeGroup)),
    [vibeGroup]
  );

  return (
    <div className="grid gap-4">
      <input
        ref={fallbackFileRef}
        type="file"
        accept="image/*"
        onChange={onFallbackFilePick}
        className="hidden"
      />

      {/* Realtime вайб-чек вечера */}
      <section className={card + ' grid gap-3.5 ring-1 ring-coral/30'}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <h2 className="font-hand text-3xl text-gold">Вайб-чек в реальном времени</h2>
          </div>
          <Radio size={16} className="text-emerald-400" />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Карточка партнёра */}
          <div className="flex flex-col justify-between gap-2.5 overflow-hidden rounded-2xl bg-ink/60 p-3.5 ring-1 ring-coral/30">
            <div className="flex items-center justify-between gap-2 text-[11px] text-lilac/60">
              <span className="font-semibold text-coral">Партнёр ♥</span>
              <span className="truncate">{partnerVibe?.updatedAt ? agoLabel(partnerVibe.updatedAt) : 'ещё не отметил'}</span>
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
                      className="relative h-20 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-full ring-2 ring-coral/60 shadow-md"
                    >
                      <video
                        src={`${partnerVideoUrl}#t=0.1`}
                        preload="metadata"
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                      <span className="pointer-events-none absolute inset-0 grid place-items-center bg-black/20">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white ring-1 ring-white/25">
                          <Play size={13} className="ml-0.5 fill-white" />
                        </span>
                      </span>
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
                      className="relative h-20 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl ring-1 ring-coral/40"
                    >
                      <img
                        src={partnerPhotoUrl}
                        alt="Живое фото партнёра"
                        className="h-full w-full object-cover"
                      />
                      {partnerVibe.caption && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-1.5 pb-1 pt-2.5 text-center text-[10px] font-medium leading-tight text-white line-clamp-2">
                          {partnerVibe.caption}
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div className="grid min-w-0 flex-1 gap-2">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-lilac">
                      {partnerVibe.mode}
                    </p>
                    {partnerVibe.caption && (
                      <p className="truncate text-xs text-lilac/75">
                        «{partnerVibe.caption}»
                      </p>
                    )}
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-all"
                          style={{ width: `${partnerVibe.battery}%` }}
                        />
                      </div>
                      <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-gold">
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
          <div className="flex flex-col justify-between gap-2.5 overflow-hidden rounded-2xl bg-ink/60 p-3.5 ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-2 text-[11px] text-lilac/60">
              <span className="shrink-0 font-semibold text-lilac">Твой вайб</span>
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={toggleVibeVoice}
                  title="Записать голосовое до 12 сек"
                  className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 transition disabled:opacity-45 ${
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
                  className="flex shrink-0 items-center gap-1 rounded-full bg-coral/20 px-2.5 py-0.5 text-[11px] font-semibold text-coral ring-1 ring-coral/40 transition hover:bg-coral/30 disabled:opacity-45"
                >
                  <Camera size={12} />
                  <span>{camOpen ? 'Закрыть' : hasMyVisual ? 'Переснять' : 'Камера'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {hasMyVisual && (
                <div
                  className={`relative h-20 w-20 shrink-0 overflow-hidden ${
                    myVideoUrl ? 'rounded-full ring-2 ring-gold/60' : 'rounded-2xl ring-1 ring-white/20'
                  }`}
                >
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

                  {/* Крестик внутри правого верхнего угла */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeLiveMedia();
                    }}
                    title="Убрать фото/кружок"
                    className={`absolute z-10 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-white/85 backdrop-blur-xs transition hover:bg-coral hover:text-ink ${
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
                      className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-1.5 pb-1 pt-2.5 text-center text-[10px] font-medium leading-tight text-white/95 transition hover:text-gold"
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
              )}

              <div className="grid min-w-0 flex-1 gap-2">
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-gold">
                  {myVibe.mode}
                </p>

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
                      className="shrink-0 rounded-xl bg-coral p-1.5 text-ink"
                    >
                      <Check size={12} />
                    </button>
                  </div>
                )}

                {hasMyVisual && !editingCaption && (
                  <button
                    type="button"
                    onClick={() => setEditingCaption(true)}
                    className="flex min-w-0 items-center gap-1 text-left text-xs text-lilac/70 transition hover:text-lilac"
                  >
                    <Pencil size={10} className="shrink-0 text-gold" />
                    <span className="truncate">
                      {myVibe.caption ? `«${myVibe.caption}»` : 'добавить подпись'}
                    </span>
                  </button>
                )}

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
                  <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-lilac">
                    {batteryDraft}%
                  </span>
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
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/5 text-lilac/55 hover:text-coral"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Живая камера: режим фото или видео-кружочка */}
        {camOpen && (
          <div className="grid gap-3 rounded-2xl bg-ink/80 p-3.5 ring-1 ring-coral/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
                <button
                  type="button"
                  disabled={circleRecording}
                  onClick={() => setCamMode('photo')}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    camMode === 'photo' ? 'bg-coral text-ink' : 'text-lilac/70 hover:text-lilac'
                  }`}
                >
                  <Camera size={12} />
                  <span>Фото</span>
                </button>
                <button
                  type="button"
                  disabled={circleRecording}
                  onClick={() => setCamMode('circle')}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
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
                  disabled={circleRecording}
                  onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                  className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 hover:text-lilac"
                >
                  <RefreshCw size={11} />
                  <span>{facingMode === 'user' ? 'Фронт' : 'Тыл'}</span>
                </button>
                {camMode === 'photo' && (
                  <button
                    type="button"
                    onClick={() => fallbackFileRef.current?.click()}
                    className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 hover:text-lilac"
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
                  className="mx-auto rounded-full bg-coral px-3.5 py-1.5 font-semibold text-ink"
                >
                  Выбрать фото вручную
                </button>
              </div>
            ) : (
              <div
                className={`relative mx-auto aspect-square w-full max-w-[270px] overflow-hidden bg-black transition-all ${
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
                {circleRecording && (
                  <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs font-bold tabular-nums text-red-400 backdrop-blur-sm">
                    ● {formatSec(circleElapsed)} / 0:08
                  </div>
                )}
                {photoCaptionDraft.trim() && camMode === 'photo' && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-black/65 px-3 py-1.5 text-center text-xs font-medium text-white backdrop-blur-sm ring-1 ring-white/15">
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
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterId(f.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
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
              <div className="flex flex-wrap gap-1.5">
                {MASKS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMaskId(m.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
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
              camMode === 'photo' ? (
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={captureFromCamera}
                  className={btn + ' flex items-center justify-center gap-2 py-2 text-sm'}
                >
                  <Camera size={16} />
                  <span>{vibeUploading ? 'Отправляю…' : 'Сфоткать и отправить'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={toggleCircleRecord}
                  className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold transition active:scale-95 disabled:opacity-45 ${
                    circleRecording
                      ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
                      : 'bg-gold text-ink shadow-md shadow-gold/20'
                  }`}
                >
                  {circleRecording ? (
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
              )
            )}
          </div>
        )}

        {/* Категории и варианты статусов вайб-чека */}
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-1">
            {VIBE_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setVibeGroup(g.id)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] transition ${
                  vibeGroup === g.id
                    ? 'bg-white/15 font-semibold text-gold'
                    : 'text-lilac/55 hover:text-lilac'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleModes.map((item) => {
              const active = myVibe.mode === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => saveVibe({ mode: item.label, battery: batteryDraft }, true)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    active
                      ? 'bg-coral font-semibold text-ink shadow-sm'
                      : 'bg-ink/55 text-lilac/80 ring-1 ring-white/10 hover:text-lilac'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {(latestMine || latestPartner) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {latestPartner && (
            <div className="rounded-3xl bg-plum/60 p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-lilac/60">
                <span>Последняя запись партнёра ♥</span>
                <span>
                  {new Date(latestPartner.created_at).toLocaleTimeString('ru-RU', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-3xl">{latestPartner.emoji || '💭'}</span>
                <p className="line-clamp-2 text-sm text-lilac">{latestPartner.body}</p>
              </div>
            </div>
          )}
          {latestMine && (
            <div className="rounded-3xl bg-plum/60 p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-lilac/60">
                <span>Твоя последняя запись</span>
                <span>
                  {new Date(latestMine.created_at).toLocaleTimeString('ru-RU', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-3xl">{latestMine.emoji || '💭'}</span>
                <p className="line-clamp-2 text-sm text-lilac">{latestMine.body}</p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className={card + ' grid gap-3'}>
        <div className="flex flex-wrap gap-2">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              className={`rounded-full px-3 py-1 text-3xl transition ${
                emoji === e ? 'scale-110 bg-lilac/20 ring-2 ring-coral' : 'opacity-70 hover:opacity-100'
              }`}
            >
              {e}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => applyTag(tag)}
              className="rounded-full bg-ink/50 px-3 py-1 text-xs text-lilac/80 ring-1 ring-white/10 transition hover:bg-ink/80 hover:text-lilac"
            >
              + {tag}
            </button>
          ))}
        </div>

        <textarea
          className={inp}
          rows={3}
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
        <button className={btn} onClick={send} disabled={!body.trim() || sending}>
          {sending ? 'Отправляю…' : 'Отправить'}
        </button>
      </div>

      {moods.map((m, i) => {
        const mine = m.author === me;
        const prevDay = i > 0 ? dayLabel(moods[i - 1].created_at) : null;
        const curDay = dayLabel(m.created_at);
        const showDay = curDay !== prevDay;
        const loved = lovedIds.includes(m.id);

        return (
          <div key={m.id} className="grid gap-2">
            {showDay && (
              <div className="my-1 flex items-center gap-3 text-xs text-lilac/45">
                <span className="h-px flex-1 bg-white/10" />
                <span>{curDay}</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>
            )}
            <div className={`group flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <span className="select-none text-4xl">{m.emoji}</span>
              <div
                className={`relative max-w-[80%] rounded-3xl px-4 py-3 ${
                  mine
                    ? 'rounded-br-md bg-coral/90 text-ink'
                    : 'rounded-bl-md bg-plum ring-1 ring-white/10'
                }`}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                <div
                  className={`mt-1.5 flex items-center justify-between gap-3 text-[11px] ${
                    mine ? 'text-ink/65' : 'text-lilac/50'
                  }`}
                >
                  <span>
                    {new Date(m.created_at).toLocaleString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleLove(m.id)}
                      aria-label="Отметить сердечком"
                      className={`transition active:scale-125 ${
                        loved ? 'scale-110 text-red-500' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      {loved ? '❤️' : '🤍'}
                    </button>
                    {mine && (
                      <button
                        type="button"
                        onClick={() => removeMood(m.id)}
                        aria-label="Удалить"
                        className="opacity-65 transition hover:opacity-100"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Просмотр фото или видео-кружочка со звуком */}
      {previewData && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewData(null)}
        >
          <div className="grid max-w-[90vw] justify-items-center gap-3" onClick={(e) => e.stopPropagation()}>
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
          </div>
        </div>
      )}
    </div>
  );
}