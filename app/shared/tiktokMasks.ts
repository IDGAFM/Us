export type FilterId =
  | 'none'
  | 'tiktok_beauty'
  | 'peach_milk'
  | 'paris'
  | 'y2k_flash'
  | 'kodak'
  | 'ccd_2006'
  | 'noir';

export type LensId = 'none' | 'vhs' | 'mirror' | 'fisheye';

export type MaskId =
  | 'none'
  | 'face_kisses'
  | 'coquette_bows'
  | 'egirl_bandaid'
  | 'crying_face'
  | 'puppy_dog'
  | 'heartbeat'
  | 'tiktok_clown'
  | 'star_freckles';

export type Pt = { x: number; y: number };

export type FaceGeometry = {
  leftEye: Pt;
  rightEye: Pt;
  leftEyeBottom: Pt;
  rightEyeBottom: Pt;
  leftBrowInner: Pt;
  rightBrowInner: Pt;
  leftBrowOuter: Pt;
  rightBrowOuter: Pt;
  noseTip: Pt;
  noseBridge: Pt;
  mouthCenter: Pt;
  mouthLeft: Pt;
  mouthRight: Pt;
  chin: Pt;
  forehead: Pt;
  leftCheek: Pt;
  rightCheek: Pt;
  cheekAnchors: Pt[]; // точные точки на коже для поцелуев и наклеек
  angle: number;
  yaw: number;
  eyeDist: number;
  smiling: boolean;
  mouthOpen: boolean;
  mouthPucker: boolean;
  winking: boolean;
};

type FilterPreset = {
  id: FilterId;
  label: string;
  smooth: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  sepia: number;
  glow: number;
  vignette: number;
  grain: number;
  tint: [number, number, number, number];
};

export const FILTERS: FilterPreset[] = [
  {
    id: 'none',
    label: 'Оригинал',
    smooth: 0,
    brightness: 1,
    contrast: 1,
    saturation: 1,
    warmth: 0,
    sepia: 0,
    glow: 0,
    vignette: 0,
    grain: 0,
    tint: [0, 0, 0, 0],
  },
  {
    id: 'tiktok_beauty',
    label: '✨ ТТ Beauty',
    smooth: 0.78,
    brightness: 1.05,
    contrast: 0.99,
    saturation: 1.12,
    warmth: 0.05,
    sepia: 0,
    glow: 0.3,
    vignette: 0.08,
    grain: 0,
    tint: [1, 0.8, 0.88, 0.06],
  },
  {
    id: 'peach_milk',
    label: '🍑 Peach',
    smooth: 0.6,
    brightness: 1.06,
    contrast: 1.03,
    saturation: 1.22,
    warmth: 0.14,
    sepia: 0.1,
    glow: 0.25,
    vignette: 0.1,
    grain: 0,
    tint: [1, 0.7, 0.6, 0.08],
  },
  {
    id: 'paris',
    label: '🥐 Paris',
    smooth: 0.5,
    brightness: 1.07,
    contrast: 1.08,
    saturation: 1.08,
    warmth: -0.02,
    sepia: 0.04,
    glow: 0.18,
    vignette: 0.12,
    grain: 0.02,
    tint: [0.93, 0.87, 1, 0.07],
  },
  {
    id: 'y2k_flash',
    label: '⚡ Вспышка Y2K',
    smooth: 0.3,
    brightness: 1.07,
    contrast: 1.26,
    saturation: 1.22,
    warmth: -0.04,
    sepia: 0,
    glow: 0.18,
    vignette: 0.38,
    grain: 0.08,
    tint: [0.88, 0.94, 1, 0.05],
  },
  {
    id: 'kodak',
    label: '🎞️ Плёнка',
    smooth: 0.25,
    brightness: 1.02,
    contrast: 1.12,
    saturation: 1.15,
    warmth: 0.12,
    sepia: 0.18,
    glow: 0.14,
    vignette: 0.24,
    grain: 0.09,
    tint: [1, 0.85, 0.7, 0.06],
  },
  {
    id: 'ccd_2006',
    label: '📷 Цифровик',
    smooth: 0.2,
    brightness: 1.03,
    contrast: 1.16,
    saturation: 0.92,
    warmth: -0.06,
    sepia: 0.05,
    glow: 0.14,
    vignette: 0.28,
    grain: 0.07,
    tint: [0.8, 0.96, 0.93, 0.06],
  },
  {
    id: 'noir',
    label: '🖤 Ч/Б',
    smooth: 0.35,
    brightness: 1.02,
    contrast: 1.32,
    saturation: 0,
    warmth: 0,
    sepia: 0,
    glow: 0.12,
    vignette: 0.35,
    grain: 0.09,
    tint: [0, 0, 0, 0],
  },
];

export const LENSES: { id: LensId; label: string }[] = [
  { id: 'none', label: 'Без линзы' },
  { id: 'vhs', label: '🌈 VHS' },
  { id: 'fisheye', label: '🫧 0.5x' },
  { id: 'mirror', label: '🔮 Двойник' },
];

export const MASKS: { id: MaskId; label: string; hint?: string }[] = [
  { id: 'none', label: 'Без маски' },
  { id: 'face_kisses', label: '💋 Поцелуи', hint: 'Улыбнись или сделай «чумак» 💋' },
  { id: 'coquette_bows', label: '🎀 Coquette' },
  { id: 'egirl_bandaid', label: '🩹 Пластырь + румянец' },
  { id: 'crying_face', label: '😭 Crying ТТ' },
  { id: 'puppy_dog', label: '🐶 Пёсик', hint: 'Открой рот 😛' },
  { id: 'heartbeat', label: '💓 Пульс BPM', hint: 'Улыбнись, чтобы разогнать пульс' },
  { id: 'tiktok_clown', label: '🤡 Клоун ТТ' },
  { id: 'star_freckles', label: '✨ Стразы', hint: 'Подмигни ✨' },
];

// --- MediaPipe FaceLandmarker с авто-фолбэком GPU -> CPU для iOS Safari ---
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
      const modelUrl =
        'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

      try {
        return await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
      } catch {
        return await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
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
    leftEyeBottom: { x: w * 0.38, y: h * 0.46 },
    rightEyeBottom: { x: w * 0.62, y: h * 0.46 },
    leftBrowInner: { x: w * 0.44, y: h * 0.38 },
    rightBrowInner: { x: w * 0.56, y: h * 0.38 },
    leftBrowOuter: { x: w * 0.31, y: h * 0.39 },
    rightBrowOuter: { x: w * 0.69, y: h * 0.39 },
    noseTip: { x: w * 0.5, y: h * 0.54 },
    noseBridge: { x: w * 0.5, y: h * 0.48 },
    mouthCenter: { x: w * 0.5, y: h * 0.66 },
    mouthLeft: { x: w * 0.42, y: h * 0.66 },
    mouthRight: { x: w * 0.58, y: h * 0.66 },
    chin: { x: w * 0.5, y: h * 0.78 },
    forehead: { x: w * 0.5, y: h * 0.26 },
    leftCheek: { x: w * 0.33, y: h * 0.56 },
    rightCheek: { x: w * 0.67, y: h * 0.56 },
    cheekAnchors: [
      { x: w * 0.31, y: h * 0.53 },
      { x: w * 0.69, y: h * 0.53 },
      { x: w * 0.29, y: h * 0.61 },
      { x: w * 0.71, y: h * 0.61 },
      { x: w * 0.5, y: h * 0.48 },
      { x: w * 0.36, y: h * 0.32 },
      { x: w * 0.64, y: h * 0.32 },
      { x: w * 0.5, y: h * 0.75 },
    ],
    angle: 0,
    yaw: 0,
    eyeDist: w * 0.24,
    smiling: false,
    mouthOpen: false,
    mouthPucker: false,
    winking: false,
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

  const mid = (a: Pt, b: Pt): Pt => ({
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
  });

  const e1 = mid(toPt(33), toPt(133));
  const e2 = mid(toPt(362), toPt(263));
  const swapped = e1.x > e2.x;

  const leftEye = swapped ? e2 : e1;
  const rightEye = swapped ? e1 : e2;
  const leftEyeBottom = swapped ? toPt(374) : toPt(145);
  const rightEyeBottom = swapped ? toPt(145) : toPt(374);

  const leftBrowInner = swapped ? toPt(336) : toPt(107);
  const rightBrowInner = swapped ? toPt(107) : toPt(336);
  const leftBrowOuter = swapped ? toPt(300) : toPt(70);
  const rightBrowOuter = swapped ? toPt(70) : toPt(300);

  const c1 = toPt(50);
  const c2 = toPt(280);
  const leftCheek = swapped ? c2 : c1;
  const rightCheek = swapped ? c1 : c2;

  const m1 = toPt(61);
  const m2 = toPt(291);
  const mouthLeft = swapped ? m2 : m1;
  const mouthRight = swapped ? m1 : m2;

  const noseTip = toPt(1);
  const noseBridge = toPt(197);
  const mouthCenter = mid(toPt(13), toPt(14));
  const chin = toPt(152);
  const forehead = toPt(10);
  const eyeMid = mid(leftEye, rightEye);

  // 8 реальных точек сетки лица для поцелуев (двигаются вместе с мимикой кожи!)
  const cheekAnchors: Pt[] = [
    toPt(118), // верх левой скулы
    toPt(347), // верх правой скулы
    toPt(205), // низ левой щеки
    toPt(425), // низ правой щеки
    toPt(197), // переносица
    toPt(103), // левый висок/лоб
    toPt(332), // правый висок/лоб
    toPt(200), // подбородок
  ];

  const angle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const eyeDist = Math.max(24, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));

  const cosA = Math.cos(-angle);
  const sinA = Math.sin(-angle);
  const localNoseX = (noseTip.x - eyeMid.x) * cosA - (noseTip.y - eyeMid.y) * sinA;
  const yaw = Math.max(-1, Math.min(1, localNoseX / (eyeDist * 0.55)));

  const cats = result?.faceBlendshapes?.[0]?.categories || [];
  const scoreOf = (name: string) => cats.find((c: any) => c.categoryName === name)?.score || 0;

  const smileScore = scoreOf('mouthSmileLeft') + scoreOf('mouthSmileRight');
  const jawOpen = scoreOf('jawOpen');
  const pucker = scoreOf('mouthPucker');
  const blinkL = scoreOf('eyeBlinkLeft');
  const blinkR = scoreOf('eyeBlinkRight');

  return {
    leftEye,
    rightEye,
    leftEyeBottom,
    rightEyeBottom,
    leftBrowInner,
    rightBrowInner,
    leftBrowOuter,
    rightBrowOuter,
    noseTip,
    noseBridge,
    mouthCenter,
    mouthLeft,
    mouthRight,
    chin,
    forehead,
    leftCheek,
    rightCheek,
    cheekAnchors,
    angle,
    yaw,
    eyeDist,
    smiling: smileScore > 0.72,
    mouthOpen: jawOpen > 0.34,
    mouthPucker: pucker > 0.45,
    winking: Math.abs(blinkL - blinkR) > 0.42,
  };
}

export function smoothFace(prev: FaceGeometry | null, next: FaceGeometry): FaceGeometry {
  if (!prev || prev.cheekAnchors.length !== next.cheekAnchors.length) return next;
  const k = 0.52;
  const lerp = (a: number, b: number) => a + (b - a) * k;
  const lerpPt = (a: Pt, b: Pt): Pt => ({ x: lerp(a.x, b.x), y: lerp(a.y, b.y) });

  return {
    leftEye: lerpPt(prev.leftEye, next.leftEye),
    rightEye: lerpPt(prev.rightEye, next.rightEye),
    leftEyeBottom: lerpPt(prev.leftEyeBottom, next.leftEyeBottom),
    rightEyeBottom: lerpPt(prev.rightEyeBottom, next.rightEyeBottom),
    leftBrowInner: lerpPt(prev.leftBrowInner, next.leftBrowInner),
    rightBrowInner: lerpPt(prev.rightBrowInner, next.rightBrowInner),
    leftBrowOuter: lerpPt(prev.leftBrowOuter, next.leftBrowOuter),
    rightBrowOuter: lerpPt(prev.rightBrowOuter, next.rightBrowOuter),
    noseTip: lerpPt(prev.noseTip, next.noseTip),
    noseBridge: lerpPt(prev.noseBridge, next.noseBridge),
    mouthCenter: lerpPt(prev.mouthCenter, next.mouthCenter),
    mouthLeft: lerpPt(prev.mouthLeft, next.mouthLeft),
    mouthRight: lerpPt(prev.mouthRight, next.mouthRight),
    chin: lerpPt(prev.chin, next.chin),
    forehead: lerpPt(prev.forehead, next.forehead),
    leftCheek: lerpPt(prev.leftCheek, next.leftCheek),
    rightCheek: lerpPt(prev.rightCheek, next.rightCheek),
    cheekAnchors: next.cheekAnchors.map((pt, i) => lerpPt(prev.cheekAnchors[i], pt)),
    angle: lerp(prev.angle, next.angle),
    yaw: lerp(prev.yaw, next.yaw),
    eyeDist: lerp(prev.eyeDist, next.eyeDist),
    smiling: next.smiling,
    mouthOpen: next.mouthOpen,
    mouthPucker: next.mouthPucker,
    winking: next.winking,
  };
}

// --- WebGL 1.0 GPU-движок бьютификации и фильтров (60 FPS на iPhone 13 / 16 Pro) ---
const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform vec2 u_uvScale;
uniform float u_mirror;
uniform float u_time;
uniform int u_lens;
uniform float u_smooth;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_warmth;
uniform float u_sepia;
uniform float u_glow;
uniform float u_vignette;
uniform float u_grain;
uniform vec4 u_tint;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec2 mapCamUV(vec2 canvasUV) {
  vec2 uv = canvasUV;
  if (u_lens == 2) {
    if (uv.x > 0.5) uv.x = 1.0 - uv.x;
  } else if (u_lens == 3) {
    vec2 p = uv * 2.0 - 1.0;
    float r = length(p);
    uv = 0.5 + p * (0.75 + 0.32 * r * r) * 0.5;
  }
  if (u_mirror > 0.5) {
    uv.x = 1.0 - uv.x;
  }
  return clamp((uv - 0.5) * u_uvScale + 0.5, 0.001, 0.999);
}

vec3 sampleBeauty(vec2 uv) {
  vec3 c0 = texture2D(u_tex, uv).rgb;
  if (u_smooth <= 0.01) return c0;

  vec2 px = 2.6 / u_res;
  vec3 sum = c0 * 2.0;
  float wSum = 2.0;

  vec2 offs[8];
  offs[0] = vec2(-1.0, -1.0);
  offs[1] = vec2( 0.0, -1.2);
  offs[2] = vec2( 1.0, -1.0);
  offs[3] = vec2(-1.2,  0.0);
  offs[4] = vec2( 1.2,  0.0);
  offs[5] = vec2(-1.0,  1.0);
  offs[6] = vec2( 0.0,  1.2);
  offs[7] = vec2( 1.0,  1.0);

  for (int i = 0; i < 8; i++) {
    vec3 s = texture2D(u_tex, clamp(uv + offs[i] * px, 0.001, 0.999)).rgb;
    vec3 d = s - c0;
    float w = exp(-dot(d, d) * 16.0);
    sum += s * w;
    wSum += w;
  }
  return mix(c0, sum / wSum, u_smooth * 0.85);
}

void main() {
  vec2 baseUV = v_uv;
  if (u_lens == 1) {
    float jitter = (hash(vec2(floor(baseUV.y * 90.0), floor(u_time * 24.0))) - 0.5) * 0.006;
    float band = smoothstep(0.92, 1.0, sin(baseUV.y * 18.0 - u_time * 7.0));
    baseUV.x += jitter + band * 0.014;
  }

  vec2 texUV = mapCamUV(baseUV);
  vec3 col = sampleBeauty(texUV);

  if (u_lens == 1) {
    float shift = 0.0075 * u_uvScale.x;
    float r = texture2D(u_tex, clamp(texUV + vec2(shift, 0.0), 0.001, 0.999)).r;
    float b = texture2D(u_tex, clamp(texUV - vec2(shift, 0.0), 0.001, 0.999)).b;
    col = vec3(r, col.g, b);
    col -= sin(v_uv.y * u_res.y * 0.75) * 0.035;
  }

  if (u_glow > 0.01) {
    vec2 gOff = 6.0 / u_res;
    vec3 bloom = (
      texture2D(u_tex, clamp(texUV + vec2(gOff.x, 0.0), 0.001, 0.999)).rgb +
      texture2D(u_tex, clamp(texUV - vec2(gOff.x, 0.0), 0.001, 0.999)).rgb +
      texture2D(u_tex, clamp(texUV + vec2(0.0, gOff.y), 0.001, 0.999)).rgb +
      texture2D(u_tex, clamp(texUV - vec2(0.0, gOff.y), 0.001, 0.999)).rgb
    ) * 0.25;
    col = 1.0 - (1.0 - col) * (1.0 - bloom * u_glow * 0.52);
  }

  col = (col - 0.5) * u_contrast + 0.5;
  col *= u_brightness;
  col.r += u_warmth * 0.12;
  col.b -= u_warmth * 0.12;

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum), col, u_saturation);

  if (u_sepia > 0.001) {
    vec3 sep = vec3(
      dot(col, vec3(0.393, 0.769, 0.189)),
      dot(col, vec3(0.349, 0.686, 0.168)),
      dot(col, vec3(0.272, 0.534, 0.131))
    );
    col = mix(col, sep, u_sepia);
  }

  col = mix(col, u_tint.rgb, u_tint.a);

  if (u_vignette > 0.01) {
    float vig = smoothstep(0.34, 0.8, distance(v_uv, vec2(0.5)));
    col *= 1.0 - vig * u_vignette;
  }

  if (u_grain > 0.001) {
    col += (hash(v_uv * u_res + fract(u_time) * 100.0) - 0.5) * u_grain * 1.3;
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

class WebGLFilterEngine {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | null = null;
  prog: WebGLProgram | null = null;
  tex: WebGLTexture | null = null;
  locs: Record<string, WebGLUniformLocation | null> = {};

  constructor(size: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    const gl =
      (this.canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true }) as WebGLRenderingContext | null) ||
      (this.canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.gl = gl;
    this.prog = prog;
    this.tex = tex;
    for (const n of [
      'u_tex', 'u_res', 'u_uvScale', 'u_mirror', 'u_time', 'u_lens',
      'u_smooth', 'u_brightness', 'u_contrast', 'u_saturation', 'u_warmth',
      'u_sepia', 'u_glow', 'u_vignette', 'u_grain', 'u_tint',
    ]) {
      this.locs[n] = gl.getUniformLocation(prog, n);
    }
  }

  render(
    source: HTMLVideoElement | HTMLImageElement,
    srcW: number,
    srcH: number,
    size: number,
    filter: FilterPreset,
    lensId: LensId,
    mirror: boolean,
    timeSec: number
  ): HTMLCanvasElement | null {
    const gl = this.gl;
    if (!gl || !this.prog || !this.tex) return null;
    if (this.canvas.width !== size || this.canvas.height !== size) {
      this.canvas.width = size;
      this.canvas.height = size;
    }

    gl.viewport(0, 0, size, size);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    const coverScale = Math.max(size / srcW, size / srcH);
    const lensCode = lensId === 'vhs' ? 1 : lensId === 'mirror' ? 2 : lensId === 'fisheye' ? 3 : 0;

    gl.uniform1i(this.locs.u_tex, 0);
    gl.uniform2f(this.locs.u_res, size, size);
    gl.uniform2f(this.locs.u_uvScale, size / (srcW * coverScale), size / (srcH * coverScale));
    gl.uniform1f(this.locs.u_mirror, mirror ? 1 : 0);
    gl.uniform1f(this.locs.u_time, timeSec);
    gl.uniform1i(this.locs.u_lens, lensCode);
    gl.uniform1f(this.locs.u_smooth, filter.smooth);
    gl.uniform1f(this.locs.u_brightness, filter.brightness);
    gl.uniform1f(this.locs.u_contrast, filter.contrast);
    gl.uniform1f(this.locs.u_saturation, filter.saturation);
    gl.uniform1f(this.locs.u_warmth, filter.warmth);
    gl.uniform1f(this.locs.u_sepia, filter.sepia);
    gl.uniform1f(this.locs.u_glow, filter.glow);
    gl.uniform1f(this.locs.u_vignette, filter.vignette);
    gl.uniform1f(this.locs.u_grain, filter.grain);
    gl.uniform4f(this.locs.u_tint, filter.tint[0], filter.tint[1], filter.tint[2], filter.tint[3]);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return this.canvas;
  }
}

let sharedEngine: WebGLFilterEngine | null = null;
function getEngine(size: number) {
  if (!sharedEngine) sharedEngine = new WebGLFilterEngine(size);
  return sharedEngine;
}

// --- Генератор реалистичных отпечатков помады с текстурой складок губ ---
const kissSpriteCache = new Map<string, HTMLCanvasElement>();
function getLipstickKissSprite(colorMain: string, colorDark: string): HTMLCanvasElement {
  const key = `${colorMain}_${colorDark}`;
  const cached = kissSpriteCache.get(key);
  if (cached) return cached;

  const size = 160;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.save();
  // Верхняя губа (лук Купидона)
  const upGrad = ctx.createRadialGradient(cx, cy - 10, 6, cx, cy - 10, 56);
  upGrad.addColorStop(0, colorMain);
  upGrad.addColorStop(0.82, colorDark);
  upGrad.addColorStop(1, 'rgba(180, 20, 60, 0)');

  ctx.fillStyle = upGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 56, cy - 2);
  ctx.bezierCurveTo(cx - 42, cy - 24, cx - 22, cy - 34, cx - 11, cy - 25);
  ctx.quadraticCurveTo(cx, cy - 17, cx + 11, cy - 25);
  ctx.bezierCurveTo(cx + 22, cy - 34, cx + 42, cy - 24, cx + 56, cy - 2);
  ctx.bezierCurveTo(cx + 32, cy - 6, cx + 14, cy - 3, cx, cy - 6);
  ctx.bezierCurveTo(cx - 14, cy - 3, cx - 32, cy - 6, cx - 56, cy - 2);
  ctx.closePath();
  ctx.fill();

  // Нижняя губа (пышная форма с разрывом посередине)
  const lowGrad = ctx.createRadialGradient(cx, cy + 16, 8, cx, cy + 14, 54);
  lowGrad.addColorStop(0, colorMain);
  lowGrad.addColorStop(0.85, colorDark);
  lowGrad.addColorStop(1, 'rgba(180, 20, 60, 0)');

  ctx.fillStyle = lowGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 48, cy + 5);
  ctx.bezierCurveTo(cx - 24, cy + 8, cx + 24, cy + 8, cx + 48, cy + 5);
  ctx.bezierCurveTo(cx + 42, cy + 32, cx + 18, cy + 40, cx, cy + 37);
  ctx.bezierCurveTo(cx - 18, cy + 40, cx - 42, cy + 32, cx - 48, cy + 5);
  ctx.closePath();
  ctx.fill();

  // Вырезаем естественные вертикальные складки кожи губ (чтобы выглядело как настоящий отпечаток!)
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  const creases = [
    [-34, -14, -38, -4, 1.6],
    [-22, -23, -25, -6, 2.1],
    [-12, -21, -13, -7, 1.8],
    [0, -16, 0, -6, 1.5],
    [12, -21, 13, -7, 1.8],
    [22, -23, 25, -6, 2.1],
    [34, -14, 38, -4, 1.6],
    [-32, 8, -36, 23, 1.9],
    [-20, 8, -22, 31, 2.4],
    [-8, 9, -9, 34, 2.0],
    [3, 9, 4, 34, 2.2],
    [15, 8, 17, 32, 2.3],
    [28, 8, 32, 25, 1.8],
  ];
  for (const [x1, y1, x2, y2, lw] of creases) {
    ctx.strokeStyle = 'rgba(0,0,0,0.68)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(cx + x1, cy + y1);
    ctx.quadraticCurveTo(cx + (x1 + x2) * 0.5 + 1.5, cy + (y1 + y2) * 0.5, cx + x2, cy + y2);
    ctx.stroke();
  }

  // Лёгкий глянцевый блик
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255, 230, 238, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx - 10, cy + 20, 14, 4, -0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  kissSpriteCache.set(key, c);
  return c;
}

function drawSatinBow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.shadowColor = 'rgba(255, 110, 165, 0.45)';
  ctx.shadowBlur = 8;

  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);

    // Свисающая лента
    const tailGrad = ctx.createLinearGradient(0, 0, size * 0.55, size * 1.15);
    tailGrad.addColorStop(0, '#FF8FB8');
    tailGrad.addColorStop(1, '#FFD6E7');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(size * 0.45, size * 0.45, size * 0.52, size * 1.05);
    ctx.lineTo(size * 0.28, size * 0.92);
    ctx.lineTo(size * 0.14, size * 1.08);
    ctx.quadraticCurveTo(size * 0.12, size * 0.45, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Петля банта
    const loopGrad = ctx.createLinearGradient(0, -size * 0.5, size * 0.95, size * 0.35);
    loopGrad.addColorStop(0, '#FFC2DA');
    loopGrad.addColorStop(0.5, '#FF7EB3');
    loopGrad.addColorStop(1, '#E04885');
    ctx.fillStyle = loopGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.45, -size * 0.62, size * 1.05, -size * 0.35, size * 0.92, size * 0.08);
    ctx.bezierCurveTo(size * 0.82, size * 0.45, size * 0.32, size * 0.32, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Складка внутри петли
    ctx.strokeStyle = 'rgba(165, 25, 80, 0.35)';
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.beginPath();
    ctx.moveTo(size * 0.12, 0);
    ctx.quadraticCurveTo(size * 0.48, -size * 0.08, size * 0.72, 0);
    ctx.stroke();

    ctx.restore();
  }

  // Узелок в центре
  ctx.fillStyle = '#FF69A4';
  ctx.beginPath();
  ctx.roundRect(-size * 0.14, -size * 0.14, size * 0.28, size * 0.28, size * 0.09);
  ctx.fill();
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  const topY = y - size * 0.3;
  ctx.moveTo(x, topY + size * 0.3);
  ctx.bezierCurveTo(x, topY, x - size * 0.5, topY, x - size * 0.5, topY + size * 0.3);
  ctx.bezierCurveTo(x - size * 0.5, topY + size * 0.65, x, topY + size * 0.85, x, topY + size);
  ctx.bezierCurveTo(x, topY + size * 0.85, x + size * 0.5, topY + size * 0.65, x + size * 0.5, topY + size * 0.3);
  ctx.bezierCurveTo(x + size * 0.5, topY, x, topY, x, topY + size * 0.3);
  ctx.closePath();
}

function drawStar4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.26;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// --- Частицы (вылетающие поцелуи, слёзы, искры) ---
export type EffectParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'kiss' | 'heart' | 'tear' | 'sparkle';
  rot: number;
};

export function updateAndDrawParticles(
  ctx: CanvasRenderingContext2D,
  particles: EffectParticle[],
  mask: MaskId,
  face: FaceGeometry
) {
  const d = face.eyeDist;

  if (particles.length < 40) {
    // 💋 Поцелуи: при улыбке или «чумаке» вылетают поцелуи и сердечки
    if (mask === 'face_kisses' && (face.smiling || face.mouthPucker) && Math.random() < 0.32) {
      const side = Math.random() < 0.5 ? face.leftCheek : face.rightCheek;
      particles.push({
        x: side.x + (Math.random() - 0.5) * d * 0.4,
        y: side.y,
        vx: (Math.random() - 0.5) * 1.8,
        vy: -1.6 - Math.random() * 2.2,
        size: d * (0.28 + Math.random() * 0.14),
        alpha: 0.95,
        life: 0,
        maxLife: 42,
        kind: Math.random() < 0.55 ? 'kiss' : 'heart',
        rot: (Math.random() - 0.5) * 0.7,
      });
    }

    // 😭 Crying Filter: живые слёзы катятся из нижних век
    if (mask === 'crying_face' && Math.random() < 0.38) {
      const eyeBot = Math.random() < 0.5 ? face.leftEyeBottom : face.rightEyeBottom;
      particles.push({
        x: eyeBot.x + (Math.random() - 0.5) * d * 0.14,
        y: eyeBot.y + 2,
        vx: (Math.random() - 0.5) * 0.4,
        vy: 2.2 + Math.random() * 2.0,
        size: d * (0.075 + Math.random() * 0.035),
        alpha: 0.9,
        life: 0,
        maxLife: 34,
        kind: 'tear',
        rot: 0,
      });
    }

    // ✨ Подмигивание в стразах
    if (mask === 'star_freckles' && face.winking && Math.random() < 0.45) {
      const eye = Math.random() < 0.5 ? face.leftEye : face.rightEye;
      particles.push({
        x: eye.x + (Math.random() - 0.5) * d * 0.35,
        y: eye.y + (Math.random() - 0.5) * d * 0.25,
        vx: (Math.random() - 0.5) * 2.2,
        vy: -1.3 - Math.random() * 1.6,
        size: d * (0.14 + Math.random() * 0.1),
        alpha: 1,
        life: 0,
        maxLife: 30,
        kind: 'sparkle',
        rot: Math.random() * Math.PI,
      });
    }
  }

  const kissSprite = getLipstickKissSprite('#FF1E56', '#A60033');

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life++;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx;
    p.y += p.vy;
    if (p.kind === 'tear') p.vy += 0.14;

    const t = p.life / p.maxLife;
    const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;

    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha * fade);

    if (p.kind === 'kiss') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(kissSprite, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
    } else if (p.kind === 'heart') {
      ctx.fillStyle = '#FF4D79';
      ctx.shadowColor = '#FF4D79';
      ctx.shadowBlur = 8;
      drawHeart(ctx, p.x, p.y, p.size * 0.65);
      ctx.fill();
    } else if (p.kind === 'tear') {
      const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size);
      grad.addColorStop(0, 'rgba(225, 248, 255, 0.95)');
      grad.addColorStop(0.7, 'rgba(130, 210, 255, 0.75)');
      grad.addColorStop(1, 'rgba(130, 210, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.65, p.size * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFF5B8';
      ctx.shadowColor = '#FFD166';
      ctx.shadowBlur = 10;
      drawStar4(ctx, p.x, p.y, p.size, p.rot + t * 2);
    }
    ctx.restore();
  }
}

// --- Отрисовка вирусных TikTok-масок ---
export function drawTikTokMask(
  ctx: CanvasRenderingContext2D,
  mask: MaskId,
  face: FaceGeometry,
  timeSec: number
) {
  if (mask === 'none') return;
  const d = face.eyeDist;
  const eyeMid = {
    x: (face.leftEye.x + face.rightEye.x) * 0.5,
    y: (face.leftEye.y + face.rightEye.y) * 0.5,
  };

  ctx.save();

  // 1. 💋 ПОЦЕЛУИ ПО ВСЕМУ ЛИЦУ (главный вирусный тренд ТТ)
  if (mask === 'face_kisses') {
    // Лёгкий румянец под поцелуями
    for (const cheek of [face.leftCheek, face.rightCheek]) {
      const r = d * 0.48;
      const g = ctx.createRadialGradient(cheek.x, cheek.y, r * 0.1, cheek.x, cheek.y, r);
      g.addColorStop(0, 'rgba(255, 95, 135, 0.28)');
      g.addColorStop(1, 'rgba(255, 95, 135, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cheek.x, cheek.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const kissPresets: {
      anchorIdx: number;
      dx: number;
      dy: number;
      scale: number;
      rot: number;
      alpha: number;
      colors: [string, string];
    }[] = [
      { anchorIdx: 0, dx: -0.04, dy: -0.02, scale: 0.44, rot: -0.34, alpha: 0.86, colors: ['#FF1E56', '#9E002B'] },
      { anchorIdx: 1, dx: 0.04, dy: -0.02, scale: 0.46, rot: 0.32, alpha: 0.88, colors: ['#E6194B', '#8A0024'] },
      { anchorIdx: 2, dx: -0.02, dy: 0.02, scale: 0.4, rot: 0.22, alpha: 0.78, colors: ['#FF477E', '#B51748'] },
      { anchorIdx: 3, dx: 0.02, dy: 0.02, scale: 0.42, rot: -0.26, alpha: 0.82, colors: ['#D90429', '#780016'] },
      { anchorIdx: 4, dx: 0, dy: -0.03, scale: 0.34, rot: -0.14, alpha: 0.76, colors: ['#FF3366', '#A80030'] },
      { anchorIdx: 5, dx: -0.02, dy: 0.04, scale: 0.38, rot: -0.45, alpha: 0.72, colors: ['#FF5C8A', '#B81D4E'] },
      { anchorIdx: 6, dx: 0.02, dy: 0.04, scale: 0.38, rot: 0.42, alpha: 0.74, colors: ['#E6194B', '#8A0024'] },
      { anchorIdx: 7, dx: 0.03, dy: -0.02, scale: 0.36, rot: 0.18, alpha: 0.75, colors: ['#FF1E56', '#9E002B'] },
    ];

    const pulse = face.smiling || face.mouthPucker ? 1.08 : 1;

    for (const kp of kissPresets) {
      const anchor = face.cheekAnchors[kp.anchorIdx] || face.noseBridge;
      const sprite = getLipstickKissSprite(kp.colors[0], kp.colors[1]);
      const sz = d * kp.scale * pulse;

      ctx.save();
      ctx.translate(anchor.x + kp.dx * d, anchor.y + kp.dy * d);
      ctx.rotate(face.angle + kp.rot);
      ctx.globalAlpha = kp.alpha;
      ctx.drawImage(sprite, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }

  // 2. 🎀 COQUETTE BOWS (сатиновые бантики + румяный нос)
  else if (mask === 'coquette_bows') {
    for (const cheek of [face.leftCheek, face.rightCheek]) {
      const r = d * 0.5;
      const g = ctx.createRadialGradient(cheek.x, cheek.y, r * 0.1, cheek.x, cheek.y, r);
      g.addColorStop(0, 'rgba(255, 130, 175, 0.38)');
      g.addColorStop(1, 'rgba(255, 130, 175, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cheek.x, cheek.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Блик на кончике носа
    ctx.fillStyle = 'rgba(255, 245, 250, 0.65)';
    ctx.beginPath();
    ctx.arc(face.noseTip.x, face.noseTip.y, d * 0.055, 0, Math.PI * 2);
    ctx.fill();

    // Два бантика на скулах под глазами
    drawSatinBow(ctx, face.leftCheek.x - d * 0.12, face.leftCheek.y - d * 0.16, d * 0.25, face.angle - 0.25);
    drawSatinBow(ctx, face.rightCheek.x + d * 0.12, face.rightCheek.y - d * 0.16, d * 0.25, face.angle + 0.25);

    // Два бантика на висках
    drawSatinBow(ctx, face.forehead.x - d * 0.68, face.forehead.y + d * 0.08, d * 0.28, face.angle - 0.35);
    drawSatinBow(ctx, face.forehead.x + d * 0.68, face.forehead.y + d * 0.08, d * 0.28, face.angle + 0.35);
  }

  // 3. 🩹 E-GIRL РУМЯНЕЦ + ВЕСНУШКИ + ПЛАСТЫРЬ НА НОС
  else if (mask === 'egirl_bandaid') {
    // Полоса румянца через обе щеки и нос
    for (const pt of [face.leftCheek, face.noseTip, face.rightCheek]) {
      const r = pt === face.noseTip ? d * 0.32 : d * 0.52;
      const g = ctx.createRadialGradient(pt.x, pt.y, r * 0.1, pt.x, pt.y, r);
      g.addColorStop(0, 'rgba(255, 92, 128, 0.44)');
      g.addColorStop(1, 'rgba(255, 92, 128, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Веснушки
    ctx.save();
    ctx.translate(face.noseTip.x, face.noseTip.y - d * 0.08);
    ctx.rotate(face.angle);
    ctx.fillStyle = 'rgba(130, 62, 48, 0.48)';
    const dots = [
      [-0.45, 0.06], [-0.34, -0.02], [-0.26, 0.09], [-0.18, 0.01], [-0.39, 0.14],
      [0.45, 0.06], [0.34, -0.02], [0.26, 0.09], [0.18, 0.01], [0.39, 0.14],
    ];
    for (const [fx, fy] of dots) {
      ctx.beginPath();
      ctx.arc(fx * d, fy * d, Math.max(1.3, d * 0.016), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Милый пластырь на переносице
    ctx.save();
    ctx.translate(face.noseBridge.x, face.noseBridge.y);
    ctx.rotate(face.angle - 0.12);
    const bw = d * 0.48;
    const bh = d * 0.16;
    ctx.fillStyle = '#F7C9A9';
    ctx.strokeStyle = '#D99B74';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, bh * 0.45);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFE3CE';
    ctx.beginPath();
    ctx.roundRect(-bw * 0.18, -bh * 0.38, bw * 0.36, bh * 0.76, 3);
    ctx.fill();

    // Сердечко на пластыре
    ctx.fillStyle = '#FF6B8B';
    drawHeart(ctx, 0, -bh * 0.18, bh * 0.45);
    ctx.fill();
    ctx.restore();
  }

  // 4. 😭 CRYING FILTER (вирусное грустное лицо из ТТ)
  else if (mask === 'crying_face') {
    // Покрасневший нос и область под глазами
    const ng = ctx.createRadialGradient(face.noseTip.x, face.noseTip.y, 2, face.noseTip.x, face.noseTip.y, d * 0.28);
    ng.addColorStop(0, 'rgba(255, 85, 105, 0.42)');
    ng.addColorStop(1, 'rgba(255, 85, 105, 0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(face.noseTip.x, face.noseTip.y, d * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // Влажный блеск в глазах
    for (const eye of [face.leftEye, face.rightEye]) {
      const eg = ctx.createRadialGradient(eye.x, eye.y + d * 0.04, 1, eye.x, eye.y + d * 0.04, d * 0.22);
      eg.addColorStop(0, 'rgba(180, 235, 255, 0.52)');
      eg.addColorStop(1, 'rgba(180, 235, 255, 0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(eye.x, eye.y + d * 0.04, d * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Грустные брови «домиком»
    ctx.strokeStyle = 'rgba(42, 26, 22, 0.78)';
    ctx.lineWidth = Math.max(3, d * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(face.leftBrowOuter.x, face.leftBrowOuter.y + d * 0.07);
    ctx.quadraticCurveTo(face.leftBrowInner.x - d * 0.1, face.leftBrowInner.y - d * 0.04, face.leftBrowInner.x, face.leftBrowInner.y - d * 0.08);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(face.rightBrowOuter.x, face.rightBrowOuter.y + d * 0.07);
    ctx.quadraticCurveTo(face.rightBrowInner.x + d * 0.1, face.rightBrowInner.y - d * 0.04, face.rightBrowInner.x, face.rightBrowInner.y - d * 0.08);
    ctx.stroke();

    // Дрожащая перевёрнутая дуга рта
    const tremble = Math.sin(timeSec * 22) * d * 0.012;
    ctx.strokeStyle = 'rgba(135, 45, 55, 0.65)';
    ctx.lineWidth = Math.max(2.5, d * 0.042);
    ctx.beginPath();
    ctx.moveTo(face.mouthLeft.x, face.mouthLeft.y + d * 0.07 + tremble);
    ctx.quadraticCurveTo(face.mouthCenter.x, face.mouthCenter.y - d * 0.1 + tremble, face.mouthRight.x, face.mouthRight.y + d * 0.07 - tremble);
    ctx.stroke();
  }

  // 5. 🐶 ПЁСИК (с языком при открытии рта)
  else if (mask === 'puppy_dog') {
    // Висячие уши
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y);
    ctx.rotate(face.angle);
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * d * 0.78, d * 0.05);
      ctx.rotate(dir * (0.28 + Math.sin(timeSec * 3) * 0.04));
      const earGrad = ctx.createLinearGradient(0, -d * 0.2, 0, d * 0.65);
      earGrad.addColorStop(0, '#8C583A');
      earGrad.addColorStop(1, '#5C341E');
      ctx.fillStyle = earGrad;
      ctx.beginPath();
      ctx.ellipse(0, d * 0.22, d * 0.24, d * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Язык при открытии рта
    if (face.mouthOpen) {
      ctx.save();
      ctx.translate(face.mouthCenter.x, face.mouthCenter.y + d * 0.04);
      ctx.rotate(face.angle);
      const tGrad = ctx.createLinearGradient(0, 0, 0, d * 0.45);
      tGrad.addColorStop(0, '#FF7597');
      tGrad.addColorStop(1, '#FF477E');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.roundRect(-d * 0.16, 0, d * 0.32, d * 0.42, [4, 4, d * 0.16, d * 0.16]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180, 30, 70, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, d * 0.05);
      ctx.lineTo(0, d * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    // Мокрый нос пёсика
    ctx.save();
    ctx.translate(face.noseTip.x, face.noseTip.y);
    ctx.rotate(face.angle);
    ctx.fillStyle = '#3B2316';
    ctx.beginPath();
    ctx.ellipse(0, 0, d * 0.21, d * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(-d * 0.06, -d * 0.04, d * 0.06, d * 0.025, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. 💓 TIKTOK HEARTBEAT (живой пульс BPM)
  else if (mask === 'heartbeat') {
    const bpm = face.smiling ? 164 + Math.round(Math.sin(timeSec * 6) * 4) : 118 + Math.round(Math.sin(timeSec * 3) * 3);
    const beat = 1 + Math.pow(Math.sin(timeSec * (bpm / 30) * Math.PI), 4) * 0.22;

    // Сердечки на скулах
    ctx.fillStyle = '#FF3366';
    ctx.shadowColor = '#FF3366';
    ctx.shadowBlur = 12;
    drawHeart(ctx, face.leftCheek.x - d * 0.06, face.leftCheek.y - d * 0.06, d * 0.22 * beat);
    ctx.fill();
    drawHeart(ctx, face.rightCheek.x + d * 0.06, face.rightCheek.y - d * 0.06, d * 0.22 * beat);
    ctx.fill();

    // Плашка пульса над головой
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - d * 0.32);
    ctx.rotate(face.angle);
    const pw = d * 0.95;
    const ph = d * 0.28;
    ctx.fillStyle = 'rgba(20, 10, 28, 0.78)';
    ctx.strokeStyle = 'rgba(255, 75, 125, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, ph * 0.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FF4D79';
    drawHeart(ctx, -pw * 0.28, -ph * 0.16, ph * 0.55 * beat);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(ph * 0.52)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${bpm} BPM`, pw * 0.1, 1);
    ctx.restore();
  }

  // 7. 🤡 VIRAL CLOWN MAKEUP
  else if (mask === 'tiktok_clown') {
    ctx.save();
    ctx.translate(eyeMid.x, eyeMid.y);
    ctx.rotate(face.angle);

    // Вертикальные синие стрелки через оба глаза
    ctx.fillStyle = 'rgba(45, 130, 215, 0.72)';
    for (const dir of [-1, 1]) {
      const ex = dir * d * 0.5;
      ctx.beginPath();
      ctx.moveTo(ex, -d * 0.34);
      ctx.lineTo(ex + d * 0.06, -d * 0.14);
      ctx.lineTo(ex - d * 0.06, -d * 0.14);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(ex, d * 0.34);
      ctx.lineTo(ex + d * 0.06, d * 0.14);
      ctx.lineTo(ex - d * 0.06, d * 0.14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Клоунская улыбка вокруг губ
    ctx.strokeStyle = 'rgba(235, 35, 65, 0.85)';
    ctx.lineWidth = Math.max(3, d * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(face.mouthLeft.x - d * 0.08, face.mouthLeft.y - d * 0.05);
    ctx.quadraticCurveTo(face.mouthCenter.x, face.mouthCenter.y + d * 0.22, face.mouthRight.x + d * 0.08, face.mouthRight.y - d * 0.05);
    ctx.stroke();

    // Глянцевый красный нос
    const ng = ctx.createRadialGradient(
      face.noseTip.x - d * 0.04,
      face.noseTip.y - d * 0.04,
      2,
      face.noseTip.x,
      face.noseTip.y,
      d * 0.19
    );
    ng.addColorStop(0, '#FF758F');
    ng.addColorStop(0.5, '#E61938');
    ng.addColorStop(1, '#8A0018');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(face.noseTip.x, face.noseTip.y, d * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // 8. ✨ STAR FRECKLES & RHINESTONES
  else if (mask === 'star_freckles') {
    for (const cheek of [face.leftCheek, face.rightCheek]) {
      const r = d * 0.44;
      const g = ctx.createRadialGradient(cheek.x, cheek.y, r * 0.1, cheek.x, cheek.y, r);
      g.addColorStop(0, 'rgba(255, 165, 205, 0.32)');
      g.addColorStop(1, 'rgba(255, 165, 205, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cheek.x, cheek.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const stars = [
      { pt: face.leftEyeBottom, dx: -0.18, dy: 0.12, r: 0.085, color: '#FFF3B0' },
      { pt: face.leftEyeBottom, dx: -0.02, dy: 0.15, r: 0.055, color: '#FFFFFF' },
      { pt: face.leftEyeBottom, dx: -0.28, dy: 0.02, r: 0.05, color: '#FFD6FF' },
      { pt: face.rightEyeBottom, dx: 0.18, dy: 0.12, r: 0.085, color: '#FFF3B0' },
      { pt: face.rightEyeBottom, dx: 0.02, dy: 0.15, r: 0.055, color: '#FFFFFF' },
      { pt: face.rightEyeBottom, dx: 0.28, dy: 0.02, r: 0.05, color: '#FFD6FF' },
    ];

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle = 0.85 + 0.25 * Math.sin(timeSec * 5 + i);
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 10;
      drawStar4(ctx, s.pt.x + s.dx * d, s.pt.y + s.dy * d, d * s.r * twinkle, face.angle + i * 0.4);
    }
  }

  ctx.restore();
}

export function drawStyledFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  w: number,
  h: number,
  filterId: FilterId,
  lensId: LensId,
  maskId: MaskId,
  mirror: boolean,
  face: FaceGeometry | null,
  particles?: EffectParticle[]
) {
  const f = FILTERS.find((x) => x.id === filterId) || FILTERS[0];
  const timeSec = performance.now() * 0.001;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const glCanvas = getEngine(w).render(source, srcW, srcH, w, f, lensId, mirror, timeSec);
  if (glCanvas) {
    ctx.drawImage(glCanvas, 0, 0, w, h);
  } else {
    const coverScale = Math.max(w / srcW, h / srcH);
    const drawW = srcW * coverScale;
    const drawH = srcH * coverScale;
    ctx.save();
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
    ctx.restore();
  }

  if (lensId === 'vhs') {
    ctx.save();
    ctx.font = `700 ${Math.round(w * 0.032)}px monospace`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.shadowColor = 'rgba(255, 0, 90, 0.85)';
    ctx.shadowBlur = 6;
    ctx.fillText('PLAY ►', w * 0.06, h * 0.1);
    ctx.restore();
  }

  const activeFace = face || defaultFaceGeometry(w, h);
  drawTikTokMask(ctx, maskId, activeFace, timeSec);

  if (particles) {
    updateAndDrawParticles(ctx, particles, maskId, activeFace);
  }

  ctx.restore();
}

export async function renderSourceToWebpBlob(
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  filterId: FilterId,
  lensId: LensId,
  maskId: MaskId,
  mirror: boolean,
  face: FaceGeometry | null
): Promise<Blob> {
  const size = 640;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  drawStyledFrame(ctx, source, srcW, srcH, size, size, filterId, lensId, maskId, mirror, face);
  return new Promise((res) => c.toBlob((b) => res(b || new Blob()), 'image/webp', 0.88));
}