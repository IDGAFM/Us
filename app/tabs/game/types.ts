import type { G } from './gfx';

export type ActorId = 'me' | 'him' | 'cam' | 'sis' | 'g1' | 'g2' | 'g3' | 'fr' | 'clerk' | 'guest1' | 'guest2';
export type SceneId = 'home' | 'homeNight' | 'field' | 'entrance' | 'street' | 'shop' | 'yard' | 'path' | 'room' | 'kirovsk' | 'grey' | 'bedroom' | 'cafe';
export type Hold = 'bag' | 'eggs' | 'guitar' | 'phone' | null;
export type Pose = 'stand' | 'sit';
export type Fx = 'shake' | 'flash' | 'hearts' | 'notes' | 'snap';

export type ActSpec = {
  show?: boolean;
  x?: number;
  y?: number;
  from?: number; // с какого x выйти на сцену (потом дойдёт до x)
  face?: 1 | -1;
  emote?: string;
  pose?: Pose;
  hold?: Hold;
};
export type Acts = Partial<Record<ActorId, ActSpec>>;

/* ───── Сцены ───── */
export type Hotspot = {
  id: string;
  x: number; y: number; w: number; h: number;
  label: string;
  text: string[];            // реплики по кругу при каждом нажатии
  him?: string[];            // если исследует «он»
  stand?: { x: number; y: number };
  who?: string;
  needs?: string[];          // сначала надо сделать другие точки
  locked?: string;
  light?: boolean;           // нужен фонарик
  emote?: string;
  fx?: Fx | 'light' | 'sit';
  hold?: Hold;
  give?: { icon: string; name: string };
  face?: 1 | -1;
};

export type Layer = { par: number; front?: boolean; draw: (g: G, W: number, H: number) => void };

export type SceneDef = {
  id: SceneId;
  name: string;
  w: number;
  y0: number; y1: number;    // зона, где можно ходить
  spawn: { x: number; y: number };
  layers: Layer[];
  anim?: (g: G, t: number, w: World) => void;   // динамика позади людей
  over?: (g: G, t: number, w: World) => void;   // свет и эффекты поверх
  weather?: Array<'rain' | 'snow' | 'fireflies'>;
  hotspots: Hotspot[];
};

export type Actor = {
  id: ActorId;
  x: number; y: number; tx: number; ty: number;
  show: boolean; face: 1 | -1;
  emote: string; emoteUntil: number;
  pose: Pose; hold: Hold;
  moving: boolean; talk: boolean; seed: number;
};
export type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; ch: string; col: string };

export type World = {
  sceneId: SceneId;
  scene: SceneDef;
  actors: Record<ActorId, Actor>;
  camX: number;
  focus: ActorId;
  ctl: ActorId | null;
  explore: boolean;
  pending: Hotspot | null;
  arrived: Hotspot | null;
  used: Set<string>;
  near: Hotspot | null;
  shakeUntil: number;
  flashUntil: number;
  parts: Particle[];
  light: boolean;
  pend: { x: number; y: number; vy: number; s: 'on' | 'fall' | 'off' } | null;
};

/* ───── Сюжет ───── */
export type CM = { from: 'me' | 'him' | 'cam' | 'her' | 'sys' | 'sis'; text: string } | { ask: Array<{ text: string; then?: CM[] }> };

export type Beat =
  | { t: 'say'; text: string; who?: string; acts?: Acts; fx?: Fx; focus?: ActorId }
  | { t: 'choice'; text: string; who?: string; options: Array<{ text: string; then: Beat[] }> }
  | { t: 'scene'; id: SceneId; acts?: Acts; caption?: string; focus?: ActorId }
  | { t: 'act'; acts: Acts; wait?: number; fx?: Fx; focus?: ActorId }
  | { t: 'explore'; as: ActorId; goal: string; intro?: string; need: string[]; done?: string; torch?: boolean }
  | { t: 'game'; kind: 'timing' | 'tap' | 'rps' | 'football'; title: string; hint: string; zone?: number; time?: number; win: Beat[]; lose: Beat[] }
  | { t: 'chat'; title: string; sub: string; avatar: string; msgs: CM[] }
  | { t: 'end' };

export type ChapterDef = { id: number; title: string; hint: string; beats: Beat[] };
