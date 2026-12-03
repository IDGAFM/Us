// shared/camfx.ts — фильтры (WebGL, работают на iOS), AR-маски, реакции на мимику

export type FilterId =
  | 'none'
  | 'soft_glow'
  | 'peach'
  | 'paris'
  | 'golden'
  | 'dream'
  | 'y2k'
  | 'film'
  | 'vhs'
  | 'neon'
  | 'mocha'
  | 'ccd'
  | 'bw';

export type MaskId =
  | 'none'
  | 'soft_blush'
  | 'kitty_ar'
  | 'bunny'
  | 'y2k_glasses'
  | 'heart_eyes'
  | 'angel_halo'
  | 'crown'
  | 'devil_horns'
  | 'butterfly';

export type Pt = { x: number; y: number };

export type FaceGeometry = {
  leftEye: Pt;
  rightEye: Pt;
  noseTip: Pt;
  forehead: Pt;
  leftCheek: Pt;
  rightCheek: Pt;
  mouth: Pt;
  angle: number;
  yaw: number; // поворот головы влево/вправо, рад
  eyeDist: number;
  smiling: boolean;
  smile: number; // 0..1
  jawOpen: number; // 0..1
  pucker: number; // 0..1 (губки бантиком)
  browUp: number; // 0..1
};

type Grade = { b?: number; c?: number; s?: number; sepia?: number; hue?: number; gray?: number };

type FilterDef = {
  id: FilterId;
  label: string;
  grade: Grade;
  glow?: number; // сила свечения 0..1
  vignette?: number;
  lightLeak?: boolean;
  grain?: number;
  tint?: [number, number, number, number]; // r,g,b 0..255, a 0..1
  chroma?: number; // хроматическая аберрация
  scan?: number; // строки VHS
};

export const FILTERS: FilterDef[] = [
  { id: 'none', label: 'Оригинал', grade: {} },
  { id: 'soft_glow', label: '✨ Soft Glow', grade: { b: 1.05, c: 0.98, s: 1.14 }, glow: 0.24, tint: [255, 192, 214, 0.08] },
  { id: 'peach', label: '🍑 Персик', grade: { s: 1.26, sepia: 0.18, b: 1.06, c: 1.03 }, glow: 0.24, tint: [255, 175, 145, 0.1] },
  { id: 'paris', label: '🥐 Париж', grade: { b: 1.08, c: 1.06, s: 1.1 }, tint: [235, 220, 255, 0.08] },
  { id: 'golden', label: '🌇 Золотой час', grade: { b: 1.06, c: 1.05, s: 1.2, sepia: 0.22 }, glow: 0.24, tint: [255, 190, 110, 0.12], vignette: 0.18 },
  { id: 'dream', label: '☁️ Дрим', grade: { b: 1.1, c: 0.94, s: 1.2 }, glow: 0.42, tint: [220, 190, 255, 0.14] },
  { id: 'y2k', label: '⚡ Y2K', grade: { c: 1.24, s: 1.22, b: 1.05 }, vignette: 0.38, grain: 0.1 },
  { id: 'film', label: '🎞️ Плёнка', grade: { c: 1.1, s: 1.16, sepia: 0.16 }, lightLeak: true, grain: 0.09, vignette: 0.22 },
  { id: 'vhs', label: '📼 VHS', grade: { c: 1.15, s: 1.3, b: 1.03 }, chroma: 0.006, scan: 0.16, grain: 0.12, vignette: 0.25 },
  { id: 'neon', label: '💜 Неон', grade: { s: 1.55, hue: -14, c: 1.12 }, glow: 0.24, tint: [190, 90, 255, 0.12], vignette: 0.28 },
  { id: 'mocha', label: '☕ Мокко', grade: { sepia: 0.32, c: 1.12, b: 0.98, s: 0.94 }, vignette: 0.2 },
  { id: 'ccd', label: '📷 CCD 2006', grade: { c: 1.14, s: 0.92, hue: 8, b: 1.02 }, vignette: 0.3, grain: 0.07 },
  { id: 'bw', label: '🖤 Нуар', grade: { gray: 1, c: 1.25, b: 1.02 }, vignette: 0.35, grain: 0.08 },
];

export const MASKS: { id: MaskId; label: string }[] = [
  { id: 'none', label: 'Без маски' },
  { id: 'soft_blush', label: '🌸 Румянец' },
  { id: 'kitty_ar', label: '🐱 Котик' },
  { id: 'bunny', label: '🐰 Зайка' },
  { id: 'y2k_glasses', label: '🕶️ Y2K очки' },
  { id: 'heart_eyes', label: '😍 Сердечки в глазах' },
  { id: 'angel_halo', label: '😇 Нимб' },
  { id: 'crown', label: '👑 Корона' },
  { id: 'devil_horns', label: '😈 Рожки' },
  { id: 'butterfly', label: '🦋 Бабочки' },
];

/* ───────────────────────── MediaPipe ───────────────────────── */

let landmarkerPromise: Promise<any> | null = null;
export function getFaceLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
      const vision = await dynamicImport(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm'
      );
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      const make = (delegate: 'GPU' | 'CPU') =>
        vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate,
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
      try {
        return await make('GPU');
      } catch {
        return await make('CPU'); // на iOS GPU-делегат иногда не поднимается
      }
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

export function defaultFaceGeometry(w: number, h: number): FaceGeometry {
  return {
    leftEye: { x: w * 0.38, y: h * 0.44 },
    rightEye: { x: w * 0.62, y: h * 0.44 },
    noseTip: { x: w * 0.5, y: h * 0.54 },
    forehead: { x: w * 0.5, y: h * 0.25 },
    leftCheek: { x: w * 0.33, y: h * 0.56 },
    rightCheek: { x: w * 0.67, y: h * 0.56 },
    mouth: { x: w * 0.5, y: h * 0.66 },
    angle: 0,
    yaw: 0,
    eyeDist: w * 0.24,
    smiling: false,
    smile: 0,
    jawOpen: 0,
    pucker: 0,
    browUp: 0,
  };
}

export function extractFaceGeometry(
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
  const forehead = toPt(10);
  const mouth = mid(toPt(13), toPt(14));
  const angle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const eyeDist = Math.max(24, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));

  // yaw по смещению носа относительно середины глаз (не зависит от конвенций матриц)
  const eyeMid = mid(leftEye, rightEye);
  const off = ((noseTip.x - eyeMid.x) * Math.cos(angle) + (noseTip.y - eyeMid.y) * Math.sin(angle)) / eyeDist;
  const yaw = Math.asin(Math.max(-1, Math.min(1, off / 0.6)));

  const cats: any[] = result?.faceBlendshapes?.[0]?.categories || [];
  const score = (name: string) => cats.find((c) => c.categoryName === name)?.score || 0;
  const smile = (score('mouthSmileLeft') + score('mouthSmileRight')) / 2;

  return {
    leftEye,
    rightEye,
    noseTip,
    forehead,
    leftCheek,
    rightCheek,
    mouth,
    angle,
    yaw,
    eyeDist,
    smiling: smile * 2 > 0.75,
    smile,
    jawOpen: score('jawOpen'),
    pucker: score('mouthPucker'),
    browUp: score('browInnerUp'),
  };
}

export function smoothFace(prev: FaceGeometry | null, next: FaceGeometry): FaceGeometry {
  if (!prev) return next;
  const k = 0.45;
  const lerp = (a: number, b: number) => a + (b - a) * k;
  const lerpPt = (a: Pt, b: Pt): Pt => ({ x: lerp(a.x, b.x), y: lerp(a.y, b.y) });
  return {
    leftEye: lerpPt(prev.leftEye, next.leftEye),
    rightEye: lerpPt(prev.rightEye, next.rightEye),
    noseTip: lerpPt(prev.noseTip, next.noseTip),
    forehead: lerpPt(prev.forehead, next.forehead),
    leftCheek: lerpPt(prev.leftCheek, next.leftCheek),
    rightCheek: lerpPt(prev.rightCheek, next.rightCheek),
    mouth: lerpPt(prev.mouth, next.mouth),
    angle: lerp(prev.angle, next.angle),
    yaw: lerp(prev.yaw, next.yaw),
    eyeDist: lerp(prev.eyeDist, next.eyeDist),
    smiling: next.smiling,
    smile: lerp(prev.smile, next.smile),
    jawOpen: lerp(prev.jawOpen, next.jawOpen),
    pucker: lerp(prev.pucker, next.pucker),
    browUp: lerp(prev.browUp, next.browUp),
  };
}

export function scaleFace(f: FaceGeometry, k: number): FaceGeometry {
  const s = (p: Pt): Pt => ({ x: p.x * k, y: p.y * k });
  return {
    ...f,
    leftEye: s(f.leftEye),
    rightEye: s(f.rightEye),
    noseTip: s(f.noseTip),
    forehead: s(f.forehead),
    leftCheek: s(f.leftCheek),
    rightCheek: s(f.rightCheek),
    mouth: s(f.mouth),
    eyeDist: f.eyeDist * k,
  };
}

/* ───────────────────────── WebGL-фильтры ───────────────────────── */

const VERT = `
attribute vec2 p;
varying vec2 vUv;
void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec4 uRect;     // x, y, w, h кропа в uv источника (origin сверху-слева)
uniform float uMirror;
uniform vec4 uGrade1;   // brightness, contrast, saturate, sepia
uniform vec2 uGrade2;   // hue (rad), gray
uniform float uGlow;
uniform vec2 uBlur;     // радиус блюра в uv
uniform vec4 uTint;
uniform float uVig;
uniform float uGrain;
uniform float uLeak;
uniform float uChroma;
uniform float uScan;
uniform float uTime;
uniform float uRes;

vec3 grade(vec3 c){
  c *= uGrade1.x;
  c = (c - 0.5) * uGrade1.y + 0.5;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uGrade1.z);
  vec3 sp = vec3(
    dot(c, vec3(0.393, 0.769, 0.189)),
    dot(c, vec3(0.349, 0.686, 0.168)),
    dot(c, vec3(0.272, 0.534, 0.131)));
  c = mix(c, sp, uGrade1.w);
  float cs = cos(uGrade2.x);
  float sn = sin(uGrade2.x);
  mat3 hm = mat3(
    0.213 + cs * 0.787 - sn * 0.213, 0.213 - cs * 0.213 + sn * 0.143, 0.213 - cs * 0.213 - sn * 0.787,
    0.715 - cs * 0.715 - sn * 0.715, 0.715 + cs * 0.285 + sn * 0.140, 0.715 - cs * 0.715 + sn * 0.715,
    0.072 - cs * 0.072 + sn * 0.928, 0.072 - cs * 0.072 - sn * 0.283, 0.072 + cs * 0.928 + sn * 0.072);
  c = hm * c;
  float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, vec3(g), uGrade2.y);
  return clamp(c, 0.0, 1.0);
}

void main(){
  vec2 o = vec2(vUv.x, 1.0 - vUv.y);
  vec2 su = vec2(mix(o.x, 1.0 - o.x, uMirror), o.y);
  vec2 uv = uRect.xy + su * uRect.zw;

  vec3 col;
  if (uChroma > 0.0) {
    col = vec3(
      texture2D(uTex, uv + vec2(uChroma, 0.0)).r,
      texture2D(uTex, uv).g,
      texture2D(uTex, uv - vec2(uChroma, 0.0)).b);
  } else {
    col = texture2D(uTex, uv).rgb;
  }

  vec3 c = grade(col);

  if (uGlow > 0.0) {
    vec3 bl = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      vec2 d = vec2(cos(a), sin(a));
      bl += texture2D(uTex, uv + d * uBlur).rgb;
      bl += texture2D(uTex, uv + d * uBlur * 2.0).rgb;
    }
    bl = grade(bl / 16.0);
    vec3 scr = 1.0 - (1.0 - c) * (1.0 - bl);
    c = mix(c, scr, uGlow);
  }

  c = mix(c, uTint.rgb, uTint.a);

  if (uLeak > 0.5) {
    vec2 d = vec2(0.55, 0.6);
    float t = clamp(dot(o, d) / dot(d, d), 0.0, 1.0);
    vec3 lc = mix(vec3(1.0, 0.451, 0.216), vec3(1.0, 0.706, 0.353), clamp(t * 2.0, 0.0, 1.0));
    float la = t < 0.5 ? mix(0.34, 0.1, t * 2.0) : mix(0.1, 0.0, (t - 0.5) * 2.0);
    vec3 scr = 1.0 - (1.0 - c) * (1.0 - lc);
    c = mix(c, scr, la);
  }

  if (uScan > 0.0) {
    c *= 1.0 - uScan * (0.5 + 0.5 * sin(o.y * uRes * 1.5708));
  }

  if (uVig > 0.0) {
    float r = distance(o, vec2(0.5));
    float t = clamp((r - 0.28) / 0.44, 0.0, 1.0);
    c = mix(c, vec3(0.039, 0.024, 0.071), uVig * t);
  }

  if (uGrain > 0.0) {
    float n = fract(sin(dot(gl_FragCoord.xy + uTime * 60.0, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 ov = mix(2.0 * c * n, 1.0 - 2.0 * (1.0 - c) * (1.0 - n), step(0.5, c));
    c = mix(c, ov, clamp(uGrain * 1.2, 0.0, 1.0));
  }

  gl_FragColor = vec4(c, 1.0);
}
`;

type GlState = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  tex: WebGLTexture;
  u: Record<string, WebGLUniformLocation | null>;
};

let glState: GlState | null = null;
let glFailed = false;

const UNIFORMS = [
  'uTex', 'uRect', 'uMirror', 'uGrade1', 'uGrade2', 'uGlow', 'uBlur', 'uTint',
  'uVig', 'uGrain', 'uLeak', 'uChroma', 'uScan', 'uTime', 'uRes',
];

function ensureGl(): GlState | null {
  if (glFailed || typeof document === 'undefined') return null;
  if (glState) return glState;
  try {
    const canvas = document.createElement('canvas');
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      glState = null;
    });
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: false,
    }) as WebGLRenderingContext | null;
    if (!gl) throw new Error('no webgl');

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || 'shader');
      }
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const n of UNIFORMS) u[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(u.uTex, 0);

    glState = { canvas, gl, tex, u };
    return glState;
  } catch {
    glFailed = true;
    return null;
  }
}

function renderGl(
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  w: number,
  h: number,
  f: FilterDef,
  mirror: boolean
): HTMLCanvasElement | null {
  const g = ensureGl();
  if (!g) return null;
  const { gl, canvas, tex, u } = g;

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  gl.viewport(0, 0, w, h);

  try {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  } catch {
    return null;
  }

  const scale = Math.max(w / srcW, h / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const vw = w / drawW;
  const vh = h / drawH;
  gl.uniform4f(u.uRect, (1 - vw) / 2, (1 - vh) / 2, vw, vh);
  gl.uniform1f(u.uMirror, mirror ? 1 : 0);

  const gr = f.grade;
  gl.uniform4f(u.uGrade1, gr.b ?? 1, gr.c ?? 1, gr.s ?? 1, gr.sepia ?? 0);
  gl.uniform2f(u.uGrade2, ((gr.hue ?? 0) * Math.PI) / 180, gr.gray ?? 0);

  gl.uniform1f(u.uGlow, f.glow ?? 0);
  const blurPx = w * 0.018;
  gl.uniform2f(u.uBlur, blurPx / drawW, blurPx / drawH);

  const t = f.tint;
  gl.uniform4f(u.uTint, t ? t[0] / 255 : 0, t ? t[1] / 255 : 0, t ? t[2] / 255 : 0, t ? t[3] : 0);
  gl.uniform1f(u.uVig, f.vignette ?? 0);
  gl.uniform1f(u.uGrain, f.grain ?? 0);
  gl.uniform1f(u.uLeak, f.lightLeak ? 1 : 0);
  gl.uniform1f(u.uChroma, f.chroma ?? 0);
  gl.uniform1f(u.uScan, f.scan ?? 0);
  gl.uniform1f(u.uTime, (performance.now() / 1000) % 100);
  gl.uniform1f(u.uRes, h);

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return canvas;
}

/* ───────────────────────── 2D-фоллбек (если WebGL нет) ───────────────────────── */

const gradeCss = (g: Grade) => {
  const p: string[] = [];
  if (g.b != null) p.push(`brightness(${g.b})`);
  if (g.c != null) p.push(`contrast(${g.c})`);
  if (g.s != null) p.push(`saturate(${g.s})`);
  if (g.sepia) p.push(`sepia(${g.sepia})`);
  if (g.hue) p.push(`hue-rotate(${g.hue}deg)`);
  if (g.gray) p.push(`grayscale(${g.gray})`);
  return p.length ? p.join(' ') : 'none';
};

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

function drawFallback(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  w: number,
  h: number,
  f: FilterDef,
  mirror: boolean
) {
  const coverScale = Math.max(w / srcW, h / srcH);
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const offsetX = (w - drawW) / 2;
  const offsetY = (h - drawH) / 2;
  const css = gradeCss(f.grade);

  ctx.save();
  ctx.filter = css;
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
  ctx.restore();

  if (f.glow) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = f.glow;
    ctx.filter = `${css === 'none' ? '' : css} blur(${Math.round(w * 0.018)}px)`;
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  if (f.tint) {
    ctx.save();
    ctx.fillStyle = `rgba(${f.tint[0]}, ${f.tint[1]}, ${f.tint[2]}, ${f.tint[3]})`;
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
}

/* ───────────────────────── Реакции на мимику ───────────────────────── */

type Particle = {
  x: number; // нормализованные координаты 0..1
  y: number;
  vx: number;
  vy: number;
  g: number;
  age: number;
  life: number;
  size: number; // доля ширины холста
  ch: string;
  rot: number;
  vr: number;
};

let particles: Particle[] = [];
let lastT = 0;
const nextAt: Record<string, number> = {};

const HEARTS = ['💗', '💖', '💕', '❤️'];
const SPARKS = ['✨', '🎉', '⭐', '🎊'];
const STARS = ['⭐', '🌟', '✨', '💫'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export function resetReactions() {
  particles = [];
  lastT = 0;
}

export function updateReactions(face: FaceGeometry | null, w: number, h: number, now: number) {
  const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
  lastT = now;

  if (face && particles.length < 140) {
    const d = face.eyeDist / w;
    const add = (
      x: number, y: number, vx: number, vy: number, g: number, ch: string, size: number, life: number
    ) =>
      particles.push({
        x: x / w, y: y / h, vx, vy, g, age: 0, life, size, ch,
        rot: rnd(-0.5, 0.5), vr: rnd(-1.5, 1.5),
      });
    const spawn = (key: string, gap: number, make: () => void) => {
      if ((nextAt[key] || 0) > now) return;
      nextAt[key] = now + gap;
      make();
    };

    // улыбка → сердечки над головой
    if (face.smile > 0.4) {
      spawn('smile', 170, () =>
        add(
          face.forehead.x + rnd(-face.eyeDist * 0.7, face.eyeDist * 0.7),
          face.forehead.y - face.eyeDist * 0.2,
          rnd(-0.03, 0.03), rnd(-0.24, -0.15), 0, pick(HEARTS), d * rnd(0.28, 0.45), rnd(1.4, 2)
        )
      );
    }
    // открыт рот → конфетти из рта
    if (face.jawOpen > 0.5) {
      spawn('jaw', 90, () =>
        add(
          face.mouth.x, face.mouth.y,
          rnd(-0.22, 0.22), rnd(-0.32, -0.1), 0.45, pick(SPARKS), d * rnd(0.22, 0.38), rnd(1, 1.5)
        )
      );
    }
    // брови вверх → звёзды вокруг лба
    if (face.browUp > 0.5) {
      spawn('brow', 140, () =>
        add(
          face.forehead.x + rnd(-face.eyeDist * 0.9, face.eyeDist * 0.9),
          face.forehead.y - face.eyeDist * 0.1,
          rnd(-0.05, 0.05), rnd(-0.18, -0.08), 0, pick(STARS), d * rnd(0.25, 0.4), rnd(1.2, 1.8)
        )
      );
    }
    // губки бантиком → воздушный поцелуй
    if (face.pucker > 0.5) {
      spawn('kiss', 380, () =>
        add(face.mouth.x, face.mouth.y, rnd(-0.04, 0.04), rnd(-0.2, -0.14), 0, '💋', d * 0.5, 1.6)
      );
    }
  }

  for (const p of particles) {
    p.age += dt;
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
  particles = particles.filter((p) => p.age < p.life);
}

function drawParticles(ctx: CanvasRenderingContext2D, w: number, h: number) {
  if (!particles.length) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of particles) {
    const a = Math.max(0, Math.min(1, (p.life - p.age) / 0.5, p.age / 0.1));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x * w, p.y * h);
    ctx.rotate(p.rot);
    ctx.font = `${Math.max(10, Math.round(p.size * w))}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.fillText(p.ch, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/* ───────────────────────── AR-маски ───────────────────────── */

function drawHeartPath(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  const topY = y - size * 0.3;
  ctx.moveTo(x, topY + size * 0.3);
  ctx.bezierCurveTo(x, topY, x - size * 0.5, topY, x - size * 0.5, topY + size * 0.3);
  ctx.bezierCurveTo(x - size * 0.5, topY + size * 0.65, x, topY + size * 0.85, x, topY + size);
  ctx.bezierCurveTo(x, topY + size * 0.85, x + size * 0.5, topY + size * 0.65, x + size * 0.5, topY + size * 0.3);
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
  // при повороте головы предметы «сужаются» по ширине
  const sq = Math.max(0.55, Math.cos(face.yaw || 0));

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

    const ng = ctx.createRadialGradient(face.noseTip.x, face.noseTip.y, 1, face.noseTip.x, face.noseTip.y, d * 0.16);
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
      [-0.36, 0.04], [-0.24, -0.03], [-0.14, 0.05],
      [0.14, 0.05], [0.24, -0.03], [0.36, 0.04],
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
    ctx.scale(sq, 1);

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
  } else if (mask === 'bunny') {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y);
    ctx.rotate(face.angle);
    ctx.scale(sq, 1);
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * d * 0.4, -d * 0.3);
      ctx.rotate(dir * 0.16);
      ctx.fillStyle = '#FFF3F7';
      ctx.strokeStyle = 'rgba(255, 170, 195, 0.8)';
      ctx.lineWidth = Math.max(2, d * 0.022);
      ctx.beginPath();
      ctx.ellipse(0, -d * 0.55, d * 0.2, d * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFB3C8';
      ctx.beginPath();
      ctx.ellipse(0, -d * 0.52, d * 0.11, d * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(face.noseTip.x, face.noseTip.y);
    ctx.rotate(face.angle);
    ctx.fillStyle = '#FF8FB0';
    drawHeartPath(ctx, 0, -d * 0.05, d * 0.15);
    ctx.fill();
    ctx.restore();
  } else if (mask === 'y2k_glasses') {
    ctx.save();
    ctx.translate(eyeMid.x, eyeMid.y);
    ctx.rotate(face.angle);
    ctx.scale(sq, 1);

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
  } else if (mask === 'heart_eyes') {
    const pulse = 1 + 0.12 * Math.sin(performance.now() / 120);
    const size = d * 0.46 * pulse * (face.smiling ? 1.15 : 1);
    ctx.shadowColor = '#FF4D7A';
    ctx.shadowBlur = 14;
    for (const eye of [face.leftEye, face.rightEye]) {
      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(face.angle);
      ctx.scale(sq, 1);
      const grad = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.6);
      grad.addColorStop(0, '#FF8FB0');
      grad.addColorStop(1, '#FF2E63');
      ctx.fillStyle = grad;
      drawHeartPath(ctx, 0, -size * 0.2, size);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(-size * 0.2, -size * 0.12, size * 0.09, size * 0.06, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (mask === 'angel_halo') {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - d * 0.45);
    ctx.rotate(face.angle);
    ctx.scale(sq, 1);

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
  } else if (mask === 'crown') {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - d * 0.3);
    ctx.rotate(face.angle);
    ctx.scale(sq, 1);

    const cw = d * 1.15;
    const ch = d * 0.55;
    const grad = ctx.createLinearGradient(0, -ch, 0, 0);
    grad.addColorStop(0, '#FFE9A0');
    grad.addColorStop(1, '#E8A93A');
    ctx.shadowColor = '#FFD479';
    ctx.shadowBlur = 14;
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#FFF4CC';
    ctx.lineWidth = Math.max(1.5, d * 0.02);
    ctx.beginPath();
    ctx.moveTo(-cw / 2, 0);
    ctx.lineTo(-cw / 2, -ch * 0.6);
    ctx.lineTo(-cw / 4, -ch * 0.28);
    ctx.lineTo(0, -ch);
    ctx.lineTo(cw / 4, -ch * 0.28);
    ctx.lineTo(cw / 2, -ch * 0.6);
    ctx.lineTo(cw / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    const gems: [number, number, string][] = [
      [0, -ch * 0.9, '#FF5C8A'],
      [-cw / 2, -ch * 0.62, '#7ED6FF'],
      [cw / 2, -ch * 0.62, '#7ED6FF'],
    ];
    for (const [gx, gy, gc] of gems) {
      ctx.fillStyle = gc;
      ctx.beginPath();
      ctx.arc(gx, gy, d * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (mask === 'devil_horns') {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - d * 0.08);
    ctx.rotate(face.angle);
    ctx.scale(sq, 1);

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

    drawButterfly(ctx, face.rightEye.x + d * 0.62, face.rightEye.y - d * 0.28, d * 0.34, face.angle + 0.28, '#FF9EC4', '#FFD479');
    drawButterfly(ctx, face.leftCheek.x - d * 0.38, face.leftCheek.y + d * 0.14, d * 0.24, face.angle - 0.35, '#C792EA', '#FF7A93');
    drawButterfly(ctx, face.forehead.x - d * 0.55, face.forehead.y - d * 0.32, d * 0.22, face.angle - 0.15, '#FFD479', '#FF9EC4');
  }

  ctx.restore();
  void w;
  void h;
}

/* ───────────────────────── Главный рендер кадра ───────────────────────── */

export function drawStyledFrame(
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

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const glCanvas = renderGl(source, srcW, srcH, w, h, f, mirror);
  if (glCanvas) {
    ctx.drawImage(glCanvas, 0, 0, w, h);
  } else {
    drawFallback(ctx, source, srcW, srcH, w, h, f, mirror);
  }

  drawArMask(ctx, w, h, maskId, face || defaultFaceGeometry(w, h));
  drawParticles(ctx, w, h);

  ctx.restore();
}

export async function renderSourceToWebpBlob(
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