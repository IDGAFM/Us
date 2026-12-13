'use client';
import { forwardRef, type ReactNode, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { CutePetAvatar, PetEgg, type Stage } from './Avatar';
import { Headphones } from './ExtrasUI';
import { BedFront } from './BedArt';
import { FurnitureLayer, isOn } from './Furniture';
import { BED_Y, bedPos, bedScale, bedXs, roomFloorTop, bowlPos, depthScale, FLOOR_BOT, FLOOR_TOP, rowXs, SCENE_H, SCENE_W } from './stageGeom';
import { type PetState, type RoomId, type Species } from './types';

/* ═══════════════════════ ИГРОВАЯ КОМНАТА ═══════════════════════
 * Слой поверх SVG-комнаты. Все питомцы пары — маленькие, живые, бегают по полу сами:
 * гуляют, садятся на диван, нюхают растение, гоняются за мячиком, бегут к тапу.
 * Предметы в комнате интерактивны: тап по ванне, раковине, миске, кровати, лотку
 * отправляет любимца туда и запускает соответствующий уход.
 * Позиции — в координатах сцены (360×380), сам слой масштабируется целиком.
 */

export type Mood = 'happy' | 'love' | 'sleep' | 'hungry' | 'normal' | 'eat';
export type SpotCall = 'bath' | 'teeth' | 'potty' | 'sleep' | 'feed';

export interface StageMate {
  slot: number;
  pet: PetState;
  egg: boolean;
  eggProgress: number;
  stage: Stage;
  /** множитель размера (возраст и уровень) */
  scale: number;
  mood: Mood;
  dirty: boolean;
}

export interface StageHandle {
  /** выпустить смайлики над активным питомцем */
  burst: (emoji: string, n?: number) => void;
}

interface SpotDef {
  id: string;
  hit: [number, number, number, number];
  stand: [number, number];
  kind: 'sit' | 'sniff' | 'look' | 'rummage' | 'dip' | 'toggle';
  /** куда запрыгивает питомец (диван и т. п.) */
  perch?: [number, number];
  emoji?: string;
  line?: string;
  call?: SpotCall;
  /** ключ состояния мебели: шторы, свет, телевизор… */
  toggle?: string;
  /** обычный тап по предмету, без ухода — можно и «сами по себе» ходить сюда */
  ambient?: boolean;
}

export const LOO_STAND: [number, number] = [298, 292];

const BASE_SPOTS: Record<RoomId, SpotDef[]> = {
  living: [
    { id: 'sofa', hit: [226, 140, 134, 66], stand: [292, 218], perch: [296, 190], kind: 'sit', emoji: '💤', line: 'Мягко… 😌', ambient: true },
    { id: 'lamp', hit: [14, 96, 40, 100], stand: [56, 232], kind: 'toggle', toggle: 'light', emoji: '💡' },
    { id: 'switch', hit: [52, 128, 24, 34], stand: [72, 236], kind: 'toggle', toggle: 'light', emoji: '💡' },
    { id: 'plant', hit: [178, 128, 56, 82], stand: [198, 230], kind: 'sniff', emoji: '🍃', line: 'Пахнет листиком 🌿', ambient: true },
    { id: 'tv', hit: [72, 118, 102, 92], stand: [122, 234], kind: 'look', toggle: 'tv', emoji: '📺', ambient: true },
    { id: 'curtains', hit: [246, 24, 96, 112], stand: [290, 232], kind: 'look', toggle: 'curtains', emoji: '🪟' },
    { id: 'chest', hit: [280, 350, 74, 44], stand: [290, 392], kind: 'rummage', toggle: 'chest', emoji: '🧸', line: 'Ого, игрушки! 🧸', ambient: true },
    { id: 'pouf', hit: [218, 306, 64, 36], stand: [250, 356], perch: [250, 334], kind: 'sit', emoji: '💕', line: 'Пуфик! 😌', ambient: true },
  ],
  kitchen: [
    { id: 'stove', hit: [146, 108, 50, 46], stand: [176, 232], kind: 'look', emoji: '😋', line: 'Ммм, чем это пахнет? 😋', ambient: true },
    { id: 'micro', hit: [84, 118, 58, 36], stand: [112, 234], kind: 'look', toggle: 'micro', emoji: '🍿', line: 'Дзынь! 🍿', ambient: true },
    { id: 'toast', hit: [198, 126, 40, 28], stand: [218, 234], kind: 'look', toggle: 'toast', emoji: '🍞', line: 'Тост выскочил! 🍞', ambient: true },
    { id: 'switch', hit: [234, 92, 24, 34], stand: [244, 236], kind: 'toggle', toggle: 'light', emoji: '💡' },
    { id: 'curtains', hit: [166, 26, 68, 76], stand: [200, 232], kind: 'look', toggle: 'curtains', emoji: '🪟' },
    { id: 'table', hit: [118, 262, 124, 50], stand: [180, 330], kind: 'sniff', emoji: '🍎', line: 'Что тут вкусненького? 🍎', ambient: true },
    { id: 'bin', hit: [312, 358, 36, 40], stand: [296, 392], kind: 'sniff', emoji: '🗑️', line: 'Фу, мусор! 🗑️', ambient: true },
  ],
  bath: [
    { id: 'duck', hit: [88, 134, 28, 28], stand: [96, 232], kind: 'look', emoji: '🐥', line: 'Кря-кря! 🐥', ambient: true },
    { id: 'tub', hit: [6, 146, 140, 62], stand: [78, 232], perch: [76, 202], kind: 'dip', emoji: '🫧', call: 'bath' },
    { id: 'washer', hit: [154, 116, 74, 90], stand: [190, 234], kind: 'look', toggle: 'washer', emoji: '🫧', line: 'Крутится-вертится! 🌀', ambient: true },
    { id: 'switch', hit: [138, 80, 24, 34], stand: [150, 236], kind: 'toggle', toggle: 'light', emoji: '💡' },
    { id: 'sink', hit: [240, 100, 92, 108], stand: [286, 232], kind: 'look', emoji: '🪥', call: 'teeth' },
    { id: 'loo', hit: [258, 250, 80, 46], stand: LOO_STAND, kind: 'sniff', emoji: '🚽', call: 'potty' },
    { id: 'basket', hit: [18, 366, 52, 40], stand: [60, 392], kind: 'rummage', emoji: '🧦', line: 'Грязное бельё! 🧦', ambient: true },
  ],
  bedroom: [
    { id: 'ward', hit: [0, 118, 60, 138], stand: [36, 300], kind: 'rummage', toggle: 'ward', emoji: '👗', line: 'Что бы надеть? 👗', ambient: true },
    { id: 'books', hit: [302, 154, 58, 102], stand: [330, 300], kind: 'look', toggle: 'books', emoji: '📚', line: 'Сказка на ночь 📚', ambient: true },
    { id: 'curtains', hit: [64, 46, 110, 94], stand: [120, 300], kind: 'look', toggle: 'curtains', emoji: '🪟' },
    { id: 'pend', hit: [278, 34, 44, 56], stand: [300, 306], kind: 'toggle', toggle: 'lamp', emoji: '🌙' },
    { id: 'switch', hit: [184, 4, 24, 34], stand: [196, 306], kind: 'toggle', toggle: 'light', emoji: '💡' },
    { id: 'mirror', hit: [298, 286, 40, 90], stand: [268, 384], kind: 'look', emoji: '✨', line: 'Какая красотка! 😻', ambient: true },
  ],
  outdoor: [],
};

/** Предметы комнаты; у каждого питомца своя миска и своя кроватка */
const spotsFor = (room: RoomId, count: number, ny = false): SpotDef[] => {
  const base = BASE_SPOTS[room] ?? [];
  const xs = rowXs(count);
  if (room === 'kitchen') {
    return [...xs.map((x, i): SpotDef => ({ id: `bowl${i}`, hit: [x - 50, 312, 104, 40], stand: [x, 348], kind: 'sniff', emoji: '🍽️', call: 'feed' })), ...base];
  }
  if (room === 'bedroom') {
    const bs = bedScale(count);
    return [...bedXs(count).map((x, i): SpotDef => ({ id: `bed${i}`, hit: [x - 56 * bs, BED_Y - 92 * bs, 112 * bs, 130 * bs], stand: [x, BED_Y + 62], kind: 'look', emoji: '💤', call: 'sleep' })), ...base];
  }
  if (room === 'outdoor') {
    return [
      { id: 'swing', hit: [14, 134, 92, 130], stand: [60, 284], perch: [60, 222], kind: 'sit', emoji: '🎠', line: 'Wiiii! Выше! 🎠', ambient: true },
      { id: 'slide', hit: [262, 142, 100, 124], stand: [334, 286], perch: [290, 184], kind: 'sit', emoji: '🛝', line: 'Ииии-ха! 🛝', ambient: true },
      { id: 'sand', hit: [104, 300, 92, 36], stand: [150, 344], kind: 'rummage', emoji: '🏖️', line: 'Куличики! 🏖️', ambient: true },
      { id: 'bench', hit: [120, 220, 62, 36], stand: [150, 268], perch: [150, 248], kind: 'sit', emoji: '😌', line: 'Отдохнём 😌', ambient: true },
      ny
        ? { id: 'rink', hit: [46, 322, 300, 84], stand: [196, 358], kind: 'dip', emoji: '⛸️', line: 'Скользим! ⛸️', ambient: true }
        : { id: 'pool', hit: [168, 330, 200, 76], stand: [246, 346], kind: 'dip', emoji: '💦', line: 'Плюх! Брызги! 💦', ambient: true },
    ];
  }
  return base;
};

/* ───── стиль походки по виду ───── */
const GAIT: Record<Species, { h: number; t: number; tilt: number; speed: number }> = {
  cat: { h: 5, t: 0.4, tilt: 2.5, speed: 64 },
  dog: { h: 9, t: 0.32, tilt: 4, speed: 78 },
  bunny: { h: 16, t: 0.62, tilt: 2, speed: 74 },
  fox: { h: 8, t: 0.34, tilt: 3.5, speed: 82 },
  penguin: { h: 3, t: 0.52, tilt: 9, speed: 48 },
  bear: { h: 4, t: 0.6, tilt: 5, speed: 44 },
  panda: { h: 4, t: 0.64, tilt: 6, speed: 40 },
  hamster: { h: 5, t: 0.24, tilt: 3, speed: 92 },
};

const BOWL_Y_FOOD = 296;
const SNOW = Array.from({ length: 22 }, (_, i) => ({ x: (i * 53) % 350 + 4, s: 2 + (i % 3), dx: ((i % 5) - 2) * 9, d: 7 + (i % 6) * 1.3, o: (i * 0.73) % 7 }));
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const STYLE_ID = 'playroom-styles';
const CSS = `
.mp-gait { transform-origin: 50% 92%; }
.mp-gait[data-g="walk"] { animation: mp-hop var(--t) cubic-bezier(.4,0,.6,1) infinite; }
.mp-gait[data-g="run"]  { animation: mp-hop calc(var(--t) * .66) cubic-bezier(.4,0,.6,1) infinite; --h: calc(var(--hh) * 1.5); }
.mp-gait[data-g="sit"]  { animation: mp-sit 3.6s cubic-bezier(.37,0,.63,1) infinite; }
.mp-gait[data-g="sniff"]{ animation: mp-sniff 1.15s cubic-bezier(.37,0,.63,1) infinite; }
.mp-gait[data-g="look"] { animation: mp-look 2.4s cubic-bezier(.37,0,.63,1) infinite; }
.mp-gait[data-g="eat"]  { animation: pet-nod .8s cubic-bezier(.37,0,.63,1) infinite; }
.mp-gait[data-g="squat"]{ animation: mp-squat .34s linear infinite; }
.mp-gait[data-g="dance"]{ animation: pet-dance 1.1s linear infinite; }
.mp-gait[data-g="rummage"]{ animation: mp-rummage .9s ease-in-out infinite; }
.mp-gait[data-g="dip"]  { animation: mp-sit 1.2s cubic-bezier(.37,0,.63,1) infinite; }
.mp-gait[data-g="play"] { animation: mp-play .7s cubic-bezier(.3,.7,.4,1) infinite; }
.mp-gait[data-g="roll"] { animation: mp-roll 1.6s cubic-bezier(.45,.05,.3,1) infinite; }
.mp-gait[data-g="bedsleep"]{ animation: mp-bedsleep 4.6s cubic-bezier(.37,0,.63,1) infinite; }
.mp-gait[data-g="snooze"]{ animation: mp-snooze 4.6s cubic-bezier(.37,0,.63,1) infinite; }
@keyframes mp-hop {
  0%, 100% { transform: translateY(0) rotate(calc(var(--tilt) * -1deg)) scale(1.05, .93); }
  50%      { transform: translateY(calc(var(--h) * -1px)) rotate(calc(var(--tilt) * 1deg)) scale(.97, 1.04); }
}
@keyframes mp-sit { 0%,100% { transform: scale(1.03,.95); } 50% { transform: scale(1,.985); } }
@keyframes mp-sniff { 0%,100% { transform: rotate(0) translateY(0); } 50% { transform: rotate(7deg) translate(3px,3px) scale(1.02,.97); } }
@keyframes mp-look { 0%,100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg) translateY(-2px); } }
@keyframes mp-squat { 0%,100% { transform: scale(1.05,.9) translateX(-.7px); } 50% { transform: scale(1.05,.9) translateX(.7px); } }
@keyframes mp-rummage { 0%,100% { transform: rotate(-3deg) translateY(1px); } 50% { transform: rotate(5deg) translateY(-3px); } }
@keyframes mp-play { 0%,100% { transform: translateY(0) scale(1.04,.94); } 40% { transform: translateY(-10px) rotate(-6deg) scale(.97,1.05); } 70% { transform: translateY(-3px) rotate(5deg); } }
@keyframes mp-roll { 0% { transform: rotate(0); } 45% { transform: rotate(-14deg) translateY(3px); } 55% { transform: rotate(14deg) translateY(3px); } 100% { transform: rotate(0); } }
@keyframes mp-bedsleep { 0%,100% { transform: rotate(-5deg) scale(1.03,.97); } 50% { transform: rotate(-5deg) scale(1.01,1); } }
@keyframes mp-snooze { 0%,100% { transform: scale(1.03,.94) translateY(2px); } 50% { transform: scale(1.01,.97) translateY(1px); } }
@keyframes mp-fx { 0% { transform: translate(-50%,0) scale(.6); opacity: 0; } 20% { opacity: 1; } 100% { transform: translate(calc(-50% + var(--dx)), -46px) scale(1.15); opacity: 0; } }
@keyframes mp-ring { 0%,100% { transform: scale(.85); opacity: .35; } 50% { transform: scale(1.25); opacity: .9; } }
@keyframes mp-spin { to { transform: rotate(360deg); } }
@keyframes od-snow { from { transform: translate3d(0,-12px,0); } to { transform: translate3d(var(--sx),440px,0); } }
@keyframes od-blink { 0%,100% { opacity: 1; } 50% { opacity: .25; } }
@keyframes od-sway { 0%,100% { transform: rotate(-9deg); } 50% { transform: rotate(9deg); } }
@keyframes mp-ball-spin { to { transform: rotate(360deg); } }
@keyframes mp-bubble { 0% { transform: translate(-50%,-100%) scale(.8); opacity: 0; } 100% { transform: translate(-50%,-100%) scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .mp-gait { animation-duration: 3s !important; } }
`;
function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}

/* ───── симуляция ───── */
type AState = 'idle' | 'walk' | 'run' | 'chase' | 'act' | 'jump' | 'perch';
interface Agent {
  key: string;
  slot: number;
  active: boolean;
  species: Species;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  st: AState;
  g: string;
  face: 1 | -1;
  t: number;
  scale: number;
  job: null | 'eat' | 'potty' | 'dance' | 'snooze' | 'call';
  onArrive: (() => void) | null;
  perch: { from: [number, number]; to: [number, number]; t0: number; dur: number; then: 'perch' | 'idle' | 'bed'; hold?: number } | null;
  /** вбегает в комнату снаружи: пока не зашёл, границы по X не применяются */
  enter: boolean;
  /** что сделать, когда слезет с насеста */
  after: (() => void) | null;
  /** откуда запрыгнул на насест — туда же и спрыгнет */
  perchFrom: [number, number] | null;
  /** только что уложен спать (а не просто зашёл в комнату, где уже спят) */
  fresh: boolean;
  sc: number;
  lastZ: number;
  spot: SpotDef | null;
  lastFriend: number;
  els: { root?: HTMLDivElement | null; body?: HTMLDivElement | null; gait?: HTMLDivElement | null; flip?: HTMLDivElement | null; ov?: HTMLDivElement | null };
  lastG: string;
  lastFace: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
let curRoom = 'living';
const floorPoint = (): [number, number] => [rand(34, SCENE_W - 34), rand(roomFloorTop(curRoom) + 10, FLOOR_BOT - 4)];

interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; moving: boolean; kickedAt: number; spin: number }

interface Fx { id: number; x: number; y: number; e: string; dx: number }

export interface PlayroomProps {
  room: RoomId;
  mates: StageMate[];
  activeSlot: number;
  /** активный питомец лежит в кроватке (рисует BedPet) */
  lying: boolean;
  squish: boolean;
  /** новогодний сезон */
  ny: boolean;
  hop: boolean;
  potting: boolean;
  /** 0 — не ест, 1 — бежит к миске, 2 — жуёт */
  eatStage: 0 | 1 | 2;
  bowlFood: string | null;
  dancing: boolean;
  postman: ReactNode | null;
  bubble: string | null;
  toy: string;
  /** подпись/аксессуар активного (например, кепка почтальона) */
  accessoryOverride?: PetState['accessory'];
  onTapPet: (slot: number, xPct: number) => void;
  onCall: (kind: SpotCall) => void;
  /** общий тап по комнате, когда питомец лежит/спит */
  onTapSleeping: (xPct: number) => void;
}

export const Playroom = forwardRef<StageHandle, PlayroomProps>(function Playroom(props, ref) {
  const { room, mates, activeSlot, lying, ny } = props;
  ensureStyles();

  const rootRef = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(1);
  const agents = useRef<Map<string, Agent>>(new Map());
  const P = useRef(props);
  P.current = props;
  curRoom = props.room;
  const ballRef = useRef<Ball>({ x: 150, y: 310, z: 0, vx: 0, vy: 0, vz: 0, moving: false, kickedAt: 0, spin: 0 });
  const ballEl = useRef<HTMLDivElement>(null);
  const ballInner = useRef<HTMLSpanElement>(null);
  const [fx, setFx] = useState<Fx[]>([]);
  const [st, setSt] = useState<Record<string, boolean>>({});
  const [wiggle, setWiggle] = useState<string | null>(null);
  const fxId = useRef(0);
  const [tick, setTick] = useState(0); // перерисовать после изменения набора агентов

  /* масштаб слоя под ширину комнаты */
  useIsoLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setU(el.clientWidth / SCENE_W));
    ro.observe(el);
    setU(el.clientWidth / SCENE_W);
    return () => ro.disconnect();
  }, []);

  const activeKey = `s${activeSlot}`;
  const showBall = room === 'living';

  /* ───── эффекты (смайлики над точкой) ───── */
  const emit = (emoji: string, x: number, y: number, n = 1) => {
    const batch: Fx[] = Array.from({ length: n }, (_, i) => ({ id: ++fxId.current + i * 0.01, x, y, e: emoji, dx: (Math.random() - 0.5) * 26 + (i - (n - 1) / 2) * 10 }));
    setFx((p) => [...p.slice(-14), ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setFx((p) => p.filter((q) => !ids.has(q.id)));
    }, 1250);
  };
  const emitRef = useRef(emit);
  emitRef.current = emit;

  useImperativeHandle(ref, () => ({
    burst: (emoji, n = 3) => {
      const a = agents.current.get(`s${P.current.activeSlot}`);
      if (a) emitRef.current(emoji, a.x, a.y - 120 * depthScale(a.y) * a.scale * 0.34 * 3, n);
    },
  }));

  /* ───── набор агентов следует за питомцами ───── */
  const matesKey = mates.map((m) => `${m.slot}:${m.pet.species}:${m.egg ? 'e' : 'p'}:${m.pet.sleeping ? 'z' : 'w'}`).join('|');
  useIsoLayoutEffect(() => {
    const A = agents.current;
    const keep = new Set<string>();
    for (const m of mates) {
      const key = `s${m.slot}`;
      keep.add(key);
      let a = A.get(key);
      const isNew = !a;
      if (!a) {
        const [x, y] = floorPoint();
        a = {
          key, slot: m.slot, active: m.slot === activeSlot, species: m.pet.species, x: m.slot === activeSlot ? 180 : x, y: m.slot === activeSlot ? 316 : y, z: 0, tx: 0, ty: 0,
          st: 'idle', g: 'idle', face: 1, t: rand(600, 2200), scale: m.scale, job: null, onArrive: null, perch: null, spot: null, lastFriend: 0, els: {}, lastG: '', lastFace: 0, enter: false, after: null, perchFrom: null, fresh: false, sc: 0, lastZ: 0,
        };
        A.set(key, a);
      }
      a.species = m.pet.species;
      a.scale = m.scale;
      a.active = m.slot === activeSlot;
      if (m.pet.sleeping && !m.egg) {
        if (a.job !== 'snooze') {
          a.job = 'snooze';
          if (isNew) {
            // питомец уже спит при открытии экрана — сразу в кроватке
            a.fresh = false;
            [a.x, a.y] = nestOf(m.slot);
            a.st = 'idle';
            a.g = P.current.room === 'bedroom' ? 'bedsleep' : 'snooze';
          } else {
            a.fresh = true;
            goToBed(a);
          }
        }
      } else if (a.job === 'snooze') {
        a.job = null;
        wakeUp(a);
      }
    }
    for (const k of Array.from(A.keys())) if (!keep.has(k)) A.delete(k);
    setTick((t) => t + 1);
  }, [matesKey, activeSlot]); // eslint-disable-line

  /* ───── вход в комнату: все вбегают с краю ───── */
  useIsoLayoutEffect(() => {
    const b = ballRef.current;
    b.x = 160;
    b.y = 312;
    b.z = 0;
    b.moving = false;
    let n = 0;
    agents.current.forEach((a) => {
      const fromLeft = n++ % 2 === 0;
      a.x = fromLeft ? -34 : SCENE_W + 34;
      a.y = rand(roomFloorTop(P.current.room) + 14, FLOOR_BOT - 10);
      a.perch = null;
      a.spot = null;
      a.onArrive = null;
      a.after = null;
      a.perchFrom = null;
      a.z = 0;
      a.enter = true;
      if (a.job === 'snooze' && a.fresh && P.current.room === 'bedroom') {
        // уложили и сменили комнату: вбегает и забирается в свою кроватку
        a.st = 'idle';
        goToBed(a, 'run');
        return;
      }
      if (a.job === 'snooze') {
        a.fresh = false;
        [a.x, a.y] = nestOf(a.slot);
        a.enter = false;
        a.st = 'idle';
        a.g = P.current.room === 'bedroom' ? 'bedsleep' : 'snooze';
        return;
      }
      a.job = null;
      const [tx, ty] = floorPoint();
      go(a, a.active ? 180 : tx, a.active ? 318 : ty, 'run');
    });
    // eslint-disable-next-line
  }, [room]);

  /** где спит питомец: в своей кроватке (спальня) или на ковре в других комнатах */
  function nestOf(slot: number): [number, number] {
    const pr = P.current;
    const idx = Math.max(0, pr.mates.findIndex((m) => m.slot === slot));
    if (pr.room === 'bedroom') {
      const [x, y] = bedPos(pr.mates.length, idx);
      return [x, y - 12];
    }
    return [130 + slot * 52, 318 + (slot % 2) * 12];
  }

  /** точка перед кроваткой, откуда питомец запрыгивает в неё */
  function bedStage(slot: number): [number, number] {
    const [nx] = nestOf(slot);
    return [nx, roomFloorTop('bedroom') + 14];
  }

  /** уложить: в спальне — подойти к кроватке и запрыгнуть, в других комнатах — на коврик */
  function goToBed(a: Agent, mode: 'walk' | 'run' = 'walk') {
    const [nx, ny] = nestOf(a.slot);
    if (P.current.room !== 'bedroom') {
      go(a, nx, ny, mode);
      return;
    }
    const [sx, sy] = bedStage(a.slot);
    go(a, sx, sy, mode, () => {
      if (a.job !== 'snooze') return;
      a.perch = { from: [a.x, a.y], to: [nx, ny], t0: performance.now(), dur: 560, then: 'bed' };
      a.st = 'jump';
      a.g = 'walk';
    });
  }

  /** проснулся: из кроватки спрыгивает на пол, а не «телепортируется» */
  function wakeUp(a: Agent) {
    a.onArrive = null;
    a.g = 'idle';
    if (P.current.room === 'bedroom' && a.y < roomFloorTop('bedroom') - 4) {
      a.perch = { from: [a.x, a.y], to: [a.x, roomFloorTop('bedroom') + 14], t0: performance.now(), dur: 520, then: 'idle' };
      a.st = 'jump';
    } else {
      a.st = 'idle';
    }
    a.t = 900;
  }

  /** слезть с дивана/горки/кроватки на пол плавным прыжком */
  function dismount(a: Agent) {
    const top = roomFloorTop(P.current.room);
    const to: [number, number] = a.perchFrom
      ? [clamp(a.perchFrom[0], 28, SCENE_W - 28), clamp(a.perchFrom[1], top, FLOOR_BOT)]
      : [a.x, clamp(a.y + 18, top, FLOOR_BOT)];
    a.perch = { from: [a.x, a.y], to, t0: performance.now(), dur: 420, then: 'idle' };
    a.st = 'jump';
    a.g = 'walk';
  }

  function go(a: Agent, tx: number, ty: number, mode: 'walk' | 'run' | 'chase' = 'walk', onArrive?: () => void) {
    if (a.st === 'perch' || (a.st === 'jump' && a.perch)) {
      // сначала спрыгнуть, потом идти — без резкого «снапа» на пол
      a.after = () => go(a, tx, ty, mode, onArrive);
      if (a.st === 'perch') dismount(a);
      return;
    }
    a.tx = clamp(tx, 28, SCENE_W - 28);
    a.ty = a.job === 'snooze' ? ty : clamp(ty, roomFloorTop(P.current.room), FLOOR_BOT);
    a.st = mode;
    a.perch = null;
    a.onArrive = onArrive ?? null;
  }

  /* ───── команды от родителя: еда, туалет, танцы, сон не в кровати ───── */
  const eat = props.eatStage;
  useEffect(() => {
    const a = agents.current.get(activeKey);
    if (!a) return;
    if (eat > 0 && room === 'kitchen') {
      a.job = 'eat';
      const [bx, by] = bowlPos(P.current.mates.length, Math.max(0, P.current.mates.findIndex((m) => m.slot === P.current.activeSlot)));
      go(a, bx - 12, by + 16, 'run');
    } else if (a.job === 'eat') {
      a.job = null;
      a.st = 'idle';
      a.t = 900;
    }
  }, [eat, room, activeKey, tick]); // eslint-disable-line

  useEffect(() => {
    const a = agents.current.get(activeKey);
    if (!a) return;
    if (props.potting) {
      a.job = 'potty';
      go(a, LOO_STAND[0], LOO_STAND[1] - 6, 'run');
    } else if (a.job === 'potty') {
      a.job = null;
      a.st = 'idle';
      a.t = 1200;
    }
  }, [props.potting, activeKey, tick]); // eslint-disable-line

  useEffect(() => {
    const a = agents.current.get(activeKey);
    if (!a) return;
    if (props.dancing) {
      a.job = 'dance';
      a.st = 'idle';
    } else if (a.job === 'dance') {
      a.job = null;
      a.t = 600;
    }
  }, [props.dancing, activeKey, tick]); // eslint-disable-line

  const activeMate = mates.find((m) => m.slot === activeSlot);

  /* ───── цикл симуляции ───── */
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      stepAll(dt, nowMs);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line
  }, []);

  
  const flipToggle = (s: SpotDef) => {
    const room0 = P.current.room;
    const key = `${room0}.${s.toggle}`;
    setSt((p) => ({ ...p, [key]: !isOn(p, room0, s.toggle!, s.toggle === 'light') }));
    if (['micro', 'toast', 'washer', 'chest'].includes(s.toggle!)) {
      setTimeout(() => setSt((p) => ({ ...p, [key]: false })), s.toggle === 'chest' ? 2200 : 2600);
    }
  };

  const runSpot = (a: Agent, s: SpotDef, fromTap: boolean) => {
    const done = () => {
      emitRef.current(s.emoji ?? '✨', s.perch ? s.perch[0] : a.x, a.y - 52, 2);
      if (s.call && fromTap) {
        if (s.kind === 'dip' && s.perch) {
          a.perch = { from: [a.x, a.y], to: s.perch, t0: performance.now(), dur: 460, then: 'perch', hold: 1400 };
          a.st = 'jump';
          a.g = 'dip';
          setTimeout(() => P.current.onCall(s.call!), 520);
          return;
        }
        a.st = 'act';
        a.g = s.kind;
        a.t = 700;
        P.current.onCall(s.call);
        return;
      }
      if (s.toggle && !fromTap) flipToggle(s);
      if (s.id === 'plant') {
        setWiggle(s.id);
        setTimeout(() => setWiggle(null), 700);
      }
      if (s.perch) {
        a.perch = { from: [a.x, a.y], to: s.perch, t0: performance.now(), dur: 460, then: 'perch' };
        a.st = 'jump';
        a.g = 'sit';
      } else {
        a.st = 'act';
        a.g = s.kind === 'toggle' ? 'look' : s.kind;
        a.t = rand(1800, 2800);
      }
    };
    return done;
  };

  const stepAll = (dt: number, nowMs: number) => {
    const A = agents.current;
    const arr = Array.from(A.values());
    const pr = P.current;
    const ball = ballRef.current;

    /* мяч */
    if (ball.moving) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      ball.vz -= 560 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 60) ball.vz = -ball.vz * 0.52;
        else ball.vz = 0;
        ball.vx *= 0.8;
        ball.vy *= 0.8;
      }
      if (ball.x < 16 || ball.x > SCENE_W - 16) {
        ball.x = clamp(ball.x, 16, SCENE_W - 16);
        ball.vx = -ball.vx * 0.7;
      }
      if (ball.y < FLOOR_TOP + 4 || ball.y > FLOOR_BOT) {
        ball.y = clamp(ball.y, FLOOR_TOP + 4, FLOOR_BOT);
        ball.vy = -ball.vy * 0.7;
      }
      ball.spin += ball.vx * dt * 3;
      if (ball.z === 0 && ball.vz === 0 && Math.hypot(ball.vx, ball.vy) < 10) {
        ball.moving = false;
        ball.vx = ball.vy = 0;
      }
    }
    if (ballEl.current) {
      ballEl.current.style.transform = `translate3d(${ball.x}px, ${ball.y}px, 0)`;
      ballEl.current.style.zIndex = String(Math.round(ball.y));
      if (ballInner.current) ballInner.current.style.transform = `translate(-50%, ${-ball.z - 11}px) rotate(${ball.spin}deg)`;
    }
    const chasing = pr.room === 'living' && nowMs - ball.kickedAt < 9000;

    for (const a of arr) {
      const gait = GAIT[a.species];
      const speedMul = a.scale ** 0.4;

      /* подбор поведения */
      if (a.st === 'idle') {
        a.t -= dt * 1000;
        if (a.job === 'dance') a.g = 'dance';
        else if (a.job === 'snooze') a.g = pr.room === 'bedroom' ? 'bedsleep' : 'snooze';
        else if (a.job === 'potty') a.g = 'squat';
        else if (a.job === 'eat') a.g = pr.eatStage === 2 ? 'eat' : 'sniff';
        else if (a.g !== 'idle' && a.g !== 'sit') a.g = 'idle';
        if (!a.job && a.t <= 0) decide(a, nowMs);
        if (!a.job && chasing && !(a.active && pr.lying)) {
          go(a, ball.x, ball.y, 'chase');
        }
      } else if (a.st === 'act') {
        a.t -= dt * 1000;
        if (a.t <= 0) {
          a.st = 'idle';
          a.g = 'idle';
          a.t = rand(800, 2600);
        }
      } else if (a.st === 'jump' && a.perch) {
        const u2 = clamp((nowMs - a.perch.t0) / a.perch.dur, 0, 1);
        a.x = a.perch.from[0] + (a.perch.to[0] - a.perch.from[0]) * u2;
        a.y = a.perch.from[1] + (a.perch.to[1] - a.perch.from[1]) * u2;
        a.z = Math.sin(u2 * Math.PI) * 24;
        if (u2 >= 1) {
          const then = a.perch.then;
          if (then === 'perch') a.perchFrom = a.perch.from;
          const holdT = a.perch.hold ?? rand(3500, 5200);
          a.z = 0;
          a.perch = null;
          if (a.after && then !== 'bed') {
            if (then === 'perch') {
              // добрался наверх, но уже просили идти дальше — сразу спускаемся (after сохранится)
              a.st = 'perch';
              a.g = 'sit';
              dismount(a);
            } else {
              const f = a.after;
              a.after = null;
              a.st = 'idle';
              a.g = 'idle';
              a.t = 0;
              f();
            }
          } else if (then === 'bed') {
            a.st = 'idle';
            a.g = 'bedsleep';
            a.t = 1e9;
            a.fresh = false;
          } else if (then === 'perch') {
            a.st = 'perch';
            a.g = 'sit';
            a.t = holdT;
          } else {
            a.st = 'idle';
            a.g = 'idle';
            a.t = rand(700, 1800);
          }
        }
      } else if (a.st === 'perch') {
        a.t -= dt * 1000;
        if (a.t <= 0) dismount(a);
      } else {
        /* движение */
        if (a.st === 'chase' && chasing) {
          a.tx = ball.x;
          a.ty = ball.y;
        } else if (a.st === 'chase') {
          a.st = 'idle';
          a.t = rand(400, 1200);
        }
        const dx = a.tx - a.x;
        const dy = a.ty - a.y;
        const dist = Math.hypot(dx, dy);
        const far = dist > 150;
        const mode = a.st === 'chase' ? 'run' : a.st === 'walk' && far && a.active ? 'run' : a.st;
        const sp = gait.speed * speedMul * (mode === 'run' ? 1.95 : 1) * (0.78 + 0.3 * depthScale(a.y));
        const step = sp * dt;
        a.g = mode === 'run' ? 'run' : 'walk';
        if (a.st === 'chase' && dist < 15 && ball.z < 16) {
          // «поймал» мячик: подбросил носом
          const ang = Math.atan2(ball.y - a.y, ball.x - a.x) + rand(-0.9, 0.9);
          ball.vx = Math.cos(ang) * rand(90, 170);
          ball.vy = Math.sin(ang) * rand(50, 100);
          ball.vz = rand(130, 190);
          ball.moving = true;
          emitRef.current(Math.random() < 0.5 ? '✨' : '💕', ball.x, ball.y - 34, 1);
          a.z = 0;
        } else if (dist <= step + 0.6) {
          a.x = a.tx;
          a.y = a.ty;
          if (a.st !== 'chase') {
            a.st = 'idle';
            a.g = 'idle';
            a.t = rand(1400, 3800);
            const cb = a.onArrive;
            a.onArrive = null;
            cb?.();
          }
        } else {
          a.x += (dx / dist) * step;
          a.y += (dy / dist) * step;
          if (Math.abs(dx) > 5) a.face = dx > 0 ? 1 : -1;
        }
      }

      /* мягкое расталкивание */
      for (const b of arr) {
        if (b === a || a.job === 'snooze' || a.enter || a.st === 'jump' || b.st === 'jump' || a.st === 'perch' || b.st === 'perch') continue;
        const ddx = a.x - b.x;
        const ddy = (a.y - b.y) * 1.6;
        const d = Math.hypot(ddx, ddy);
        if (d < 30 && d > 0.01 && (a.st === 'walk' || a.st === 'run' || a.st === 'chase' || b.st !== 'idle' || true)) {
          const push = (30 - d) * 0.5 * Math.min(1, dt * 8);
          if (!(a.active && (a.job || a.st === 'act'))) {
            a.x += (ddx / d) * push;
            a.y += ((ddy / d) * push) / 1.6;
          }
        }
      }
      if (a.enter) {
        if (a.x >= 26 && a.x <= SCENE_W - 26) a.enter = false;
      } else {
        a.x = clamp(a.x, 26, SCENE_W - 26);
      }
      // на прыжке, на насесте и в кроватке высоту ведёт анимация, а не граница пола
      const free = a.st === 'jump' || a.st === 'perch' || (a.job === 'snooze' && pr.room === 'bedroom');
      if (!free) a.y = clamp(a.y, roomFloorTop(pr.room) - 4, FLOOR_BOT + 4);

      /* отрисовка (напрямую в DOM, без перерисовок React) */
      const ds = a.st === 'perch' || (a.st === 'jump' && a.perch) ? depthScale(Math.max(a.y, FLOOR_TOP + 6)) : depthScale(a.y);
      const s = ds * a.scale * 0.36;
      const e = a.els;
      if (e.root) {
        e.root.style.transform = `translate3d(${a.x}px, ${a.y}px, 0)`;
        e.root.style.zIndex = String(Math.round(a.y) + (a.st === 'perch' || a.st === 'jump' ? 40 : 0));
      }
      if (e.body && (Math.abs(s - a.sc) > 0.002 || a.z !== a.lastZ)) {
        e.body.style.transform = `translateY(${-a.z}px) scale(${s})`;
        a.sc = s;
        a.lastZ = a.z;
      }
      if (e.ov) {
        const lift = 150 * s + a.z;
        const dx = clamp(a.x, 74, SCENE_W - 74) - a.x;
        e.ov.style.transform = `translate(${dx}px, ${-lift}px)`;
      }
      if (e.gait && a.g !== a.lastG) {
        e.gait.dataset.g = a.g;
        a.lastG = a.g;
      }
      if (e.flip && a.face !== a.lastFace) {
        e.flip.style.transform = `scaleX(${a.face})`;
        a.lastFace = a.face;
      }
    }
  };

  /** что делать дальше, когда заняться нечем */
  function decide(a: Agent, nowMs: number) {
    const pr = P.current;
    const A = Array.from(agents.current.values());
    const act = A.find((x) => x.active);
    if (a.active && pr.dancing) {
      a.job = 'dance';
      return;
    }
    const r = Math.random();
    // друзья тянутся друг к другу
    if (!a.active && act && r < 0.3 && nowMs - a.lastFriend > 9000) {
      a.lastFriend = nowMs;
      const off = (Math.random() < 0.5 ? -1 : 1) * rand(30, 44);
      go(a, act.x + off, act.y + rand(-6, 8), 'walk', () => {
        emitRef.current('💕', a.x, a.y - 56, 2);
        a.st = 'act';
        a.g = 'play';
        a.t = 1500;
        if (act.st === 'idle' && !act.job) {
          act.st = 'act';
          act.g = 'play';
          act.t = 1400;
        }
      });
      return;
    }
    if (r < 0.5) {
      const [x, y] = floorPoint();
      go(a, x, y);
    } else if (r < 0.64) {
      a.st = 'act';
      a.g = 'sit';
      a.t = rand(2600, 4200);
    } else if (r < 0.74) {
      a.st = 'act';
      a.g = 'look';
      a.t = rand(1800, 3000);
    } else if (r < 0.8) {
      a.st = 'act';
      a.g = 'roll';
      a.t = 1700;
    } else if (r < 0.92) {
      const list = spotsFor(pr.room, pr.mates.length, pr.ny).filter((s) => s.ambient);
      const s = list[Math.floor(Math.random() * list.length)];
      if (s) {
        a.spot = s;
        go(a, s.stand[0] + rand(-8, 8), s.stand[1], 'walk', runSpot(a, s, false));
        return;
      }
      a.t = 1200;
    } else {
      a.t = rand(1500, 3000);
    }
  }

  /* ───── тапы ───── */
  const sceneXY = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = rootRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SCENE_W, ((e.clientY - r.top) / r.height) * SCENE_H];
  };

  const onFloor = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lying) return P.current.onTapSleeping(((e.clientX - rootRef.current!.getBoundingClientRect().left) / rootRef.current!.clientWidth) * 100);
    const a = agents.current.get(activeKey);
    if (a && a.job === 'dance') a.job = null;
    if (!a || a.job || a.st === 'jump') return;
    const [x, y] = sceneXY(e);
    a.spot = null;
    go(a, x, y, 'walk');
    emit('👣', clamp(x, 18, SCENE_W - 18), clamp(y, FLOOR_TOP, FLOOR_BOT) - 4, 1);
  };

  const onSpot = (s: SpotDef) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lying) {
      if (s.call === 'sleep' || s.id === 'bed') return P.current.onCall('sleep');
      return P.current.onTapSleeping(50);
    }
    const a = agents.current.get(activeKey);
    const asleep = activeMate?.pet.sleeping;
    if (!a || asleep) {
      if (s.call) P.current.onCall(s.call);
      return;
    }
    if (a.job && a.job !== 'dance') return;
    if (s.call) {
      // уход запускается сразу, без ожидания, пока питомец добежит
      emit(s.emoji ?? '✨', s.hit[0] + s.hit[2] / 2, s.hit[1] + s.hit[3] / 2, 1);
      P.current.onCall(s.call);
      return;
    }
    a.job = null;
    a.spot = s;
    if (s.toggle) flipToggle(s); // свет, шторы, ТВ реагируют мгновенно
    if (s.line && !s.call) {
      emit(s.emoji ?? '✨', s.hit[0] + s.hit[2] / 2, s.hit[1] + s.hit[3] / 2, 1);
    }
    go(a, s.stand[0], s.stand[1], 'run', runSpot(a, s, true));
  };

  const kickBall = (e: React.MouseEvent) => {
    e.stopPropagation();
    const b = ballRef.current;
    const ang = rand(-Math.PI, Math.PI);
    b.vx = Math.cos(ang) * rand(120, 200);
    b.vy = Math.sin(ang) * rand(60, 110);
    b.vz = rand(170, 230);
    b.moving = true;
    b.kickedAt = performance.now();
    emit('✨', b.x, b.y - 30, 1);
  };

  const tapPet = (slot: number) => (e: React.MouseEvent) => {
    e.stopPropagation();
    const a = agents.current.get(`s${slot}`);
    const pct = a ? (a.x / SCENE_W) * 100 : 50;
    if (a && slot === activeSlot && a.st !== 'jump') {
      emit(['♥', '💗', '💕'][Math.floor(Math.random() * 3)], a.x, a.y - 120 * a.scale * 0.36 * depthScale(a.y) * 1.5, 2);
    } else if (a) {
      emit('✨', a.x, a.y - 110 * a.scale * 0.36 * depthScale(a.y) * 1.4, 2);
    }
    P.current.onTapPet(slot, pct);
  };

  /* ───── разметка ───── */
  const regEl = (key: string, name: keyof Agent['els']) => (el: HTMLDivElement | null) => {
    const a = agents.current.get(key);
    if (a) {
      a.els[name] = el;
      if (name === 'gait') a.lastG = '';
      if (name === 'body') a.sc = 0;
      if (name === 'flip') a.lastFace = 0;
    }
  };

  const showActive = (m: StageMate) => !(m.slot === activeSlot && lying);

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-[2] overflow-hidden" data-tick={tick}>
      <div style={{ width: SCENE_W, height: SCENE_H, transform: `scale(${u})`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }}>
        {/* свет выключен: темнота, но тёплые источники (лампа, телевизор, ёлка) светят */}
        {(() => {
          const lightsOn = isOn(st, room, 'light', true);
          const holes: string[] = [];
          if (room === 'bedroom' && isOn(st, room, 'lamp')) holes.push('radial-gradient(circle at 300px 62px, rgba(255,226,150,.0) 0, rgba(12,6,30,0) 1px, transparent 60px, rgba(12,6,30,.62) 150px)');
          const glows: { x: number; y: number; c: string; r: number }[] = [];
          if (room === 'bedroom' && isOn(st, room, 'lamp')) glows.push({ x: 300, y: 62, c: '255,226,150', r: 120 });
          if (room === 'living' && isOn(st, room, 'tv')) glows.push({ x: 122, y: 160, c: '130,200,255', r: 110 });
          if (room === 'living' && ny && isOn(st, room, 'tree', true)) glows.push({ x: 44, y: 280, c: '255,214,120', r: 90 });
          return (
            <>
              <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-700"
                style={{ opacity: lightsOn ? 0 : 1, zIndex: 900, background: 'rgba(12,6,30,.58)' }}
              />
              {glows.map((g, k) => (
                <div
                  key={k}
                  className="pointer-events-none absolute transition-opacity duration-700"
                  style={{ left: g.x - g.r, top: g.y - g.r, width: g.r * 2, height: g.r * 2, zIndex: 901, opacity: lightsOn ? 0 : 1, borderRadius: '50%', background: `radial-gradient(circle, rgba(${g.c},.55) 0%, rgba(${g.c},.18) 45%, rgba(${g.c},0) 70%)`, mixBlendMode: 'screen' }}
                />
              ))}
            </>
          );
        })()}
        <FurnitureLayer room={room} st={st} ny={ny} count={mates.length} />
        {/* пол: тап — любимец бежит туда */}
        <div className="pointer-events-auto absolute inset-x-0" style={{ top: FLOOR_TOP - 6, bottom: 0, zIndex: 1 }} onClick={onFloor} />

        {/* интерактивные предметы */}
        {spotsFor(room, mates.length, ny).map((s) => {
          const [x, y, w, h] = s.hit;
          const hot = s.id === 'duck' ? 3 : 2;
          return (
            <div key={s.id}>
              <button
                type="button"
                aria-label={s.id}
                onClick={onSpot(s)}
                className="pointer-events-auto absolute rounded-2xl outline-none active:bg-white/10"
                style={{ left: x, top: y, width: w, height: h, zIndex: hot, WebkitTapHighlightColor: 'transparent' }}
              />
              <span
                className="pointer-events-none absolute grid place-items-center"
                style={{ left: x + w / 2 - 7, top: y + h / 2 - 7, width: 14, height: 14, zIndex: 2 }}
              >
                <span className="absolute h-3.5 w-3.5 rounded-full bg-white/30" style={{ animation: `mp-ring 2.6s ease-in-out ${(x % 7) * 0.2}s infinite` }} />
                <span className="h-1.5 w-1.5 rounded-full bg-white/80 shadow" />
              </span>
            </div>
          );
        })}

        {/* новогодняя улица: снегопад и мигающая гирлянда — лёгкие CSS-слои */}
        {room === 'outdoor' && ny && (
          <>
            {SNOW.map((f, i) => (
              <span key={i} className="pointer-events-none absolute rounded-full bg-white" style={{ left: f.x, top: 0, width: f.s, height: f.s, opacity: 0.85, zIndex: 850, willChange: 'transform', ['--sx' as string]: `${f.dx}px`, animation: `od-snow ${f.d}s linear -${f.o}s infinite` }} />
            ))}
            {Array.from({ length: 12 }, (_, i) => (
              <span key={`g${i}`} className="pointer-events-none absolute rounded-full" style={{ left: i * 30 + 12, top: 209, width: 6, height: 6, zIndex: 2, background: ['#FF6B6B', '#FFE066', '#7FD0FF', '#FF9FDF'][i % 4], boxShadow: '0 0 6px currentColor', animation: `od-blink ${1.2 + (i % 4) * 0.45}s ease-in-out ${i * 0.17}s infinite` }} />
            ))}
          </>
        )}

        {/* пар, листики, всплывашки */}
        {wiggle === 'plant' && <span className="pointer-events-none absolute text-lg" style={{ left: 196, top: 130, animation: 'pet-float-up 1s ease-out forwards' }}>🍃</span>}
        

        {/* мячик */}
        {showBall && (
          <div ref={ballEl} className="pointer-events-none absolute left-0 top-0" style={{ transform: 'translate3d(160px,312px,0)' }}>
            <span className="absolute block rounded-full bg-black/25 blur-[1px]" style={{ width: 16, height: 5, left: -8, top: -3 }} />
            <span ref={ballInner} className="absolute left-0 top-0 block text-[19px] leading-none" style={{ transform: 'translate(-50%,-11px)' }}>
              {props.toy}
            </span>
            <button
              type="button"
              aria-label="Бросить мячик"
              onClick={kickBall}
              className="pointer-events-auto absolute rounded-full"
              style={{ left: -20, top: -34, width: 40, height: 44, WebkitTapHighlightColor: 'transparent' }}
            />
          </div>
        )}

        {/* миска с едой */}
        {room === 'kitchen' && props.bowlFood && props.eatStage > 0 && (
          <div className="pointer-events-none absolute" style={{ left: bowlPos(mates.length, Math.max(0, mates.findIndex((m) => m.slot === activeSlot)))[0] - 30, top: BOWL_Y_FOOD, zIndex: 400 }}>
            <span key={props.bowlFood} className="block text-[30px] leading-none drop-shadow-lg" style={{ animation: 'food-eat 3.4s ease-in-out both' }}>
              {props.bowlFood}
            </span>
          </div>
        )}

        {/* питомцы */}
        {mates.filter(showActive).map((m) => {
          const key = `s${m.slot}`;
          const isActive = m.slot === activeSlot;
          const g = GAIT[m.pet.species];
          const sleepy = m.pet.sleeping;
          const mood: Mood = sleepy ? 'sleep' : m.mood;
          return (
            <div key={key} data-agent={key} ref={regEl(key, 'root')} className="pointer-events-none absolute left-0 top-0" style={{ transform: 'translate3d(-60px,300px,0)', width: 0, height: 0, willChange: 'transform' }}>
              {/* подсветка активного */}
              {isActive && <span className="absolute rounded-[50%] bg-amber-200/20" style={{ left: -38, top: -8, width: 76, height: 20, filter: 'blur(2px)' }} />}
              {/* тень */}
              <span className="absolute rounded-[50%]" style={{ left: -26, top: -5, width: 52, height: 11, background: 'radial-gradient(closest-side, rgba(10,4,24,.5), rgba(10,4,24,0))' }} />
              <div
                ref={regEl(key, 'body')}
                className="absolute"
                style={{ left: -112, top: -192, width: 224, height: 208, transformOrigin: '112px 192px', transform: 'scale(.3)' }}
              >
                <div
                  ref={regEl(key, 'gait')}
                  className="mp-gait h-full w-full"
                  data-g="idle"
                  style={{ ['--t' as string]: `${g.t}s`, ['--h' as string]: g.h, ['--hh' as string]: g.h, ['--tilt' as string]: g.tilt }}
                >
                  <div ref={regEl(key, 'flip')} className="h-full w-full" style={{ transition: 'transform .16s ease-out' }}>
                    <div className="relative h-full w-full" style={isActive && props.hop ? { animation: 'pet-hop 0.5s linear', transformOrigin: '50% 100%' } : undefined}>
                      {m.egg ? (
                        <PetEgg coat={m.pet.coat} progress={m.eggProgress} shake={false} />
                      ) : (
                        <CutePetAvatar
                          species={m.pet.species}
                          coat={m.pet.coat}
                          accessory={isActive && props.accessoryOverride ? props.accessoryOverride : m.pet.accessory}
                          outfit={m.pet.outfit}
                          mood={mood}
                          squish={isActive ? props.squish : false}
                          stage={m.stage}
                          dirty={m.dirty}
                          className="h-52 w-56"
                        />
                      )}
                      {isActive && props.dancing && !m.egg && <Headphones species={m.pet.species} />}
                    </div>
                  </div>
                </div>
                {/* зона касания питомца */}
                <button
                  type="button"
                  aria-label={m.pet.name}
                  onClick={tapPet(m.slot)}
                  className="pointer-events-auto absolute rounded-[40%] outline-none"
                  style={{ left: 40, top: 26, width: 144, height: 170, WebkitTapHighlightColor: 'transparent' }}
                />
              </div>
              {/* надстройка: имя, реплика, письмо, Zzz */}
              <div ref={regEl(key, 'ov')} className="pointer-events-none absolute left-0 top-0" style={{ width: 0, height: 0 }}>
                {isActive && props.bubble && !sleepy && (
                  <div key={props.bubble} className="absolute left-0 top-0 w-max max-w-[120px]" style={{ animation: 'mp-bubble .3s ease-out both', transform: 'translate(-50%,-100%)', marginTop: -6 }}>
                    <div className="rounded-2xl rounded-bl-sm bg-white/92 px-2 py-1 text-[10.5px] leading-snug font-medium text-[#2A1B24] shadow-lg">{props.bubble}</div>
                  </div>
                )}
                {isActive && props.postman && !sleepy && <div className="absolute" style={{ left: 40, top: 6, width: 0, height: 0 }}>{props.postman}</div>}
                {sleepy && (
                  <div className="absolute" style={{ left: 8, top: 4 }}>
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="absolute font-hand font-bold text-indigo-200/90" style={{ left: i * 7, top: -i * 5, fontSize: 11 + i * 4, animation: `pet-zzz 3s ease-out ${i}s infinite` }}>
                        {i === 2 ? 'Z' : 'z'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {/* имя */}
              <div className="absolute left-0 whitespace-nowrap" style={{ top: sleepy && room === 'bedroom' ? 56 : 8, transform: 'translateX(-50%)', zIndex: 700 }}>
                <span
                  className={`rounded-full px-1.5 py-px font-hand leading-none ${isActive ? 'bg-black/35 text-[13px] text-gold ring-1 ring-gold/40' : 'bg-black/25 text-[11px] text-lilac/80'}`}
                >
                  {m.pet.name}
                </span>
              </div>
            </div>
          );
        })}

        {/* одеяльца и изножье поверх спящих в кроватках */}
        {room === 'bedroom' &&
          mates.map((m, i) => {
            if (!m.pet.sleeping || m.egg) return null;
            const [bx, by] = bedPos(mates.length, i);
            return (
              <svg key={`q${m.slot}`} className="pointer-events-none absolute" width="120" height="70" viewBox="-60 -34 120 70" style={{ left: bx - 60, top: by - 34, zIndex: 600, overflow: 'visible' }}>
                <g transform={`scale(${bedScale(mates.length)})`}>
                  <BedFront i={i} occupied />
                </g>
              </svg>
            );
          })}

        {/* всплывающие эффекты */}
        {fx.map((f) => (
          <span
            key={f.id}
            className="pointer-events-none absolute text-[17px] leading-none drop-shadow"
            style={{ left: f.x, top: f.y, zIndex: 900, ['--dx' as string]: `${f.dx}px`, animation: 'mp-fx 1.15s ease-out forwards' }}
          >
            {f.e}
          </span>
        ))}
      </div>
    </div>
  );
});
