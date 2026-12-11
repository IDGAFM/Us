'use client';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  Gamepad2,
  Heart,
  HeartHandshake,
  Moon,
  PawPrint,
  Settings2,
  Sparkles,
  Sun,
  Trophy,
  Utensils,
  X,
} from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from '../../lib/supabase';
import { esc, notifyPartner } from '../../lib/notify';
import { roomSocket, useNow } from '../shared/hooks';
import { card } from '../shared/ui';
import { Portal, useScrollLock } from '../Portal';
import { PageGuide } from './PageGuide';

interface Props {
  me: string;
  cfg: Record<string, string>;
  reload: () => Promise<unknown>;
}

type Species = 'cat' | 'dog' | 'bunny' | 'fox' | 'penguin' | 'bear' | 'panda' | 'hamster';
type CoatId = 'cream' | 'ginger' | 'choco' | 'gray';
type AccessoryId =
  | 'none' | 'bell' | 'bow' | 'scarf' | 'glasses' | 'crown' | 'shades' | 'flower'
  | 'cap' | 'chef' | 'beanie' | 'straw' | 'wizard' | 'party';
type OutfitId =
  | 'none' | 'tee' | 'pajamas' | 'hoodie' | 'dress' | 'sweater' | 'overalls'
  | 'cape' | 'raincoat' | 'sailor' | 'ring' | 'puffer' | 'tux';
type WalkId = 'park' | 'beach' | 'forest' | 'city' | 'winter' | 'fair';
type RoomId = 'living' | 'kitchen' | 'bath' | 'bedroom';

interface PetLog {
  id: string;
  by: string;
  text: string;
  at: number;
}

interface PetState {
  name: string;
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  hunger: number; // 0..100
  happiness: number; // 0..100
  energy: number; // 0..100
  hygiene: number; // чистота шёрстки 0..100
  potty: number; // 100 = в туалет не хочет, 0 = срочно
  teeth: number; // здоровье зубов 0..100
  mess: number; // сколько «сюрпризов» ждёт уборки
  outfit: OutfitId;
  found: string[]; // найденные на прогулках вещи
  visited: WalkId[]; // где уже гуляли
  xp: number;
  sleeping: boolean;
  updatedAt: number;
  createdAt: number;
  /** когда вылупится из яйца; нет поля — старый питомец, уже взрослый */
  hatchAt?: number;
  logs: PetLog[];
  counts: PetCounts; // сколько раз что делали (для наград)
  dq: DailyQuests; // задания дня, общие на двоих
  streak: number; // дней подряд, когда задания закрыты
  lastFullDay: string;
  best: number; // рекорд пары в мини-игре
  ach: string[]; // открытые награды
}

interface PetCounts {
  pet: number;
  feed: number;
  play: number;
  sleep: number;
  duo: number; // сколько раз заботились вместе
  bath: number;
  teeth: number;
  potty: number;
  clean: number;
  walk: number;
}

interface DailyQuests {
  day: string;
  pet: number;
  feed: number;
  play: number;
  care: number; // купание / зубки / туалет
  walk: number;
  by: string[]; // кто сегодня заботился
  done: boolean;
}

type Act = (p: PetState) => PetState;
type CareKind = 'pet' | 'feed' | 'play' | 'sleep' | 'hug' | 'bath' | 'teeth' | 'potty' | 'clean' | 'walk';
interface Treat {
  emoji: string;
  label: string;
  bonus: number;
  joy?: number;
  teeth?: number;
  potty?: number;
  fav?: boolean;
}
interface CareOpts {
  treat?: Treat;
  score?: number;
  duo?: boolean;
  sleep?: boolean;
  walk?: WalkId;
  found?: string;
  pottied?: boolean;
  puddle?: boolean;
}

/** Живой сигнал партнёру (broadcast, в БД не пишется) */
interface Signal {
  by: string;
  kind: 'pet' | 'feed' | 'hug' | 'play' | 'walk';
  emoji?: string;
  loc?: WalkId;
  x?: number;
}

interface CoatPalette {
  id: CoatId;
  label: string;
  swatch: string;
  mainTop: string;
  mainBottom: string;
  earOuter: string;
  earInner: string;
  belly: string;
  accent: string;
}

const SPECIES_META: Record<
  Species,
  {
    label: string;
    emoji: string;
    defaultName: string;
    toy: string;
    treats: { emoji: string; label: string; bonus: number }[];
  }
> = {
  cat: {
    label: 'Котёнок',
    emoji: '🐱',
    defaultName: 'Моти',
    toy: '🧶',
    treats: [
      { emoji: '🐟', label: 'Рыбка', bonus: 28 },
      { emoji: '🍤', label: 'Креветка', bonus: 34 },
      { emoji: '🥛', label: 'Молочко', bonus: 22 },
    ],
  },
  dog: {
    label: 'Корги',
    emoji: '🐶',
    defaultName: 'Коржик',
    toy: '🎾',
    treats: [
      { emoji: '🦴', label: 'Косточка', bonus: 28 },
      { emoji: '🥩', label: 'Мяско', bonus: 35 },
      { emoji: '🧀', label: 'Сырок', bonus: 22 },
    ],
  },
  bunny: {
    label: 'Кролик',
    emoji: '🐰',
    defaultName: 'Пушок',
    toy: '🦋',
    treats: [
      { emoji: '🥕', label: 'Морковка', bonus: 28 },
      { emoji: '🍓', label: 'Клубничка', bonus: 34 },
      { emoji: '🥬', label: 'Листик', bonus: 22 },
    ],
  },
  fox: {
    label: 'Лисёнок',
    emoji: '🦊',
    defaultName: 'Рыжик',
    toy: '🍃',
    treats: [
      { emoji: '🫐', label: 'Черника', bonus: 26 },
      { emoji: '🍗', label: 'Курочка', bonus: 35 },
      { emoji: '🍯', label: 'Медок', bonus: 24 },
    ],
  },
  penguin: {
    label: 'Пингвин',
    emoji: '🐧',
    defaultName: 'Пингви',
    toy: '❄️',
    treats: [
      { emoji: '🐟', label: 'Рыбка', bonus: 28 },
      { emoji: '🦐', label: 'Креветка', bonus: 34 },
      { emoji: '🦑', label: 'Кальмарчик', bonus: 24 },
    ],
  },
  bear: {
    label: 'Мишка',
    emoji: '🐻',
    defaultName: 'Бублик',
    toy: '🎈',
    treats: [
      { emoji: '🍯', label: 'Медок', bonus: 30 },
      { emoji: '🫐', label: 'Ягодки', bonus: 26 },
      { emoji: '🐟', label: 'Рыбка', bonus: 34 },
    ],
  },
  panda: {
    label: 'Панда',
    emoji: '🐼',
    defaultName: 'Бао',
    toy: '🎋',
    treats: [
      { emoji: '🎋', label: 'Бамбук', bonus: 28 },
      { emoji: '🥟', label: 'Пельмешек', bonus: 35 },
      { emoji: '🍎', label: 'Яблочко', bonus: 22 },
    ],
  },
  hamster: {
    label: 'Хомяк',
    emoji: '🐹',
    defaultName: 'Пончик',
    toy: '🌻',
    treats: [
      { emoji: '🌻', label: 'Семечки', bonus: 26 },
      { emoji: '🥜', label: 'Орешек', bonus: 32 },
      { emoji: '🌽', label: 'Кукурузка', bonus: 24 },
    ],
  },
};

const COATS: Record<CoatId, CoatPalette> = {
  cream: {
    id: 'cream',
    label: 'Пломбир',
    swatch: '#F6E6D0',
    mainTop: '#FFF7EB',
    mainBottom: '#E6CEB0',
    earOuter: '#DEC19F',
    earInner: '#F9A8B8',
    belly: '#FFFDF9',
    accent: '#C9A782',
  },
  ginger: {
    id: 'ginger',
    label: 'Персик',
    swatch: '#F4A261',
    mainTop: '#FFB978',
    mainBottom: '#D97B38',
    earOuter: '#C96A28',
    earInner: '#F7A1B2',
    belly: '#FFF1DF',
    accent: '#9E4716',
  },
  choco: {
    id: 'choco',
    label: 'Какао',
    swatch: '#8D6346',
    mainTop: '#A67958',
    mainBottom: '#6B472E',
    earOuter: '#593923',
    earInner: '#E895A7',
    belly: '#EFE0D1',
    accent: '#422817',
  },
  gray: {
    id: 'gray',
    label: 'Дымка',
    swatch: '#9BA3B5',
    mainTop: '#BCC3D4',
    mainBottom: '#7E879C',
    earOuter: '#6B748A',
    earInner: '#F59EB2',
    belly: '#F2F5FA',
    accent: '#535B70',
  },
};

const ACCESSORIES: { id: AccessoryId; label: string; emoji: string; minLevel: number; find?: WalkId }[] = [
  { id: 'none', label: 'Без всего', emoji: '✨', minLevel: 1 },
  { id: 'bell', label: 'Бубенчик', emoji: '🔔', minLevel: 1 },
  { id: 'bow', label: 'Бантик', emoji: '🎀', minLevel: 2 },
  { id: 'scarf', label: 'Шарфик', emoji: '🧣', minLevel: 3 },
  { id: 'glasses', label: 'Очки', emoji: '👓', minLevel: 4 },
  { id: 'crown', label: 'Корона', emoji: '👑', minLevel: 5 },
  { id: 'shades', label: 'Очки-звёзды', emoji: '😎', minLevel: 6 },
  { id: 'flower', label: 'Цветочек', emoji: '🌸', minLevel: 7 },
  { id: 'cap', label: 'Кепка', emoji: '🧢', minLevel: 8 },
  { id: 'chef', label: 'Колпак повара', emoji: '👨‍🍳', minLevel: 9 },
  { id: 'beanie', label: 'Шапка-бини', emoji: '⛄', minLevel: 99, find: 'winter' },
  { id: 'straw', label: 'Соломенная шляпа', emoji: '👒', minLevel: 99, find: 'beach' },
  { id: 'wizard', label: 'Колпак мага', emoji: '🧙', minLevel: 99, find: 'forest' },
  { id: 'party', label: 'Праздничный колпак', emoji: '🥳', minLevel: 99, find: 'fair' },
];
const HATS: AccessoryId[] = ['crown', 'cap', 'chef', 'beanie', 'straw', 'wizard', 'party'];

/** Одежда: открывается уровнем или находкой на прогулке */
const OUTFITS: { id: OutfitId; label: string; emoji: string; minLevel: number; find?: WalkId }[] = [
  { id: 'none', label: 'Без одежды', emoji: '✨', minLevel: 1 },
  { id: 'tee', label: 'Футболка', emoji: '👕', minLevel: 1 },
  { id: 'pajamas', label: 'Пижама', emoji: '🌙', minLevel: 2 },
  { id: 'hoodie', label: 'Худи', emoji: '🧥', minLevel: 3 },
  { id: 'dress', label: 'Платьице', emoji: '👗', minLevel: 4 },
  { id: 'sweater', label: 'Свитер', emoji: '🧶', minLevel: 5 },
  { id: 'overalls', label: 'Комбинезон', emoji: '👖', minLevel: 6 },
  { id: 'cape', label: 'Плащ героя', emoji: '🦸', minLevel: 9 },
  { id: 'raincoat', label: 'Дождевик', emoji: '☔', minLevel: 99, find: 'park' },
  { id: 'sailor', label: 'Матроска', emoji: '⚓', minLevel: 99, find: 'beach' },
  { id: 'ring', label: 'Круг для плавания', emoji: '🛟', minLevel: 99, find: 'beach' },
  { id: 'puffer', label: 'Пуховик', emoji: '❄️', minLevel: 99, find: 'winter' },
  { id: 'tux', label: 'Смокинг', emoji: '🤵', minLevel: 99, find: 'city' },
];
const isOwned = (it: { id: string; minLevel: number }, level: number, found: string[]) =>
  level >= it.minLevel || found.includes(it.id);

/* ── Еда ── */
type FoodCat = 'fav' | 'meal' | 'healthy' | 'snack' | 'sweet' | 'drink';
interface Food {
  id: string;
  emoji: string;
  label: string;
  cat: FoodCat;
  hunger: number; // +сытость
  joy: number; // +счастье
  teeth: number; // влияние на зубки (сладкое портит, хрустящее чистит)
  potty: number; // насколько быстрее захочется в туалет (отрицательное)
  minLevel: number;
}
const FOOD_CATS: { id: FoodCat; emoji: string; label: string }[] = [
  { id: 'fav', emoji: '⭐', label: 'Любимое' },
  { id: 'meal', emoji: '🍽️', label: 'Обед' },
  { id: 'healthy', emoji: '🥗', label: 'Полезное' },
  { id: 'snack', emoji: '🍖', label: 'Вкусняшки' },
  { id: 'sweet', emoji: '🍰', label: 'Сладкое' },
  { id: 'drink', emoji: '🥤', label: 'Напитки' },
];
const FOODS: Food[] = [
  { id: 'kibble', emoji: '🥣', label: 'Сухой корм', cat: 'meal', hunger: 30, joy: 2, teeth: 4, potty: -8, minLevel: 1 },
  { id: 'wet', emoji: '🥫', label: 'Консервы', cat: 'meal', hunger: 36, joy: 6, teeth: -2, potty: -10, minLevel: 1 },
  { id: 'porridge', emoji: '🍚', label: 'Каша', cat: 'meal', hunger: 34, joy: 3, teeth: 0, potty: -9, minLevel: 1 },
  { id: 'soup', emoji: '🍲', label: 'Супчик', cat: 'meal', hunger: 40, joy: 6, teeth: 0, potty: -12, minLevel: 2 },
  { id: 'pasta', emoji: '🍝', label: 'Паста', cat: 'meal', hunger: 42, joy: 10, teeth: -3, potty: -12, minLevel: 3 },
  { id: 'stew', emoji: '🍛', label: 'Рагу', cat: 'meal', hunger: 46, joy: 10, teeth: -2, potty: -14, minLevel: 4 },
  { id: 'pizza', emoji: '🍕', label: 'Пицца', cat: 'meal', hunger: 44, joy: 15, teeth: -5, potty: -14, minLevel: 5 },
  { id: 'sushi', emoji: '🍣', label: 'Суши', cat: 'meal', hunger: 42, joy: 13, teeth: -1, potty: -10, minLevel: 6 },

  { id: 'apple', emoji: '🍎', label: 'Яблочко', cat: 'healthy', hunger: 18, joy: 6, teeth: 3, potty: -4, minLevel: 1 },
  { id: 'carrot', emoji: '🥕', label: 'Морковка', cat: 'healthy', hunger: 18, joy: 6, teeth: 6, potty: -4, minLevel: 1 },
  { id: 'banana', emoji: '🍌', label: 'Банан', cat: 'healthy', hunger: 22, joy: 8, teeth: -1, potty: -6, minLevel: 2 },
  { id: 'broccoli', emoji: '🥦', label: 'Брокколи', cat: 'healthy', hunger: 15, joy: 2, teeth: 2, potty: -5, minLevel: 2 },
  { id: 'cucumber', emoji: '🥒', label: 'Огурчик', cat: 'healthy', hunger: 12, joy: 4, teeth: 3, potty: -7, minLevel: 3 },
  { id: 'strawberry', emoji: '🍓', label: 'Клубничка', cat: 'healthy', hunger: 14, joy: 10, teeth: -1, potty: -3, minLevel: 3 },
  { id: 'blueberry', emoji: '🫐', label: 'Черничка', cat: 'healthy', hunger: 12, joy: 9, teeth: 0, potty: -3, minLevel: 4 },
  { id: 'corn', emoji: '🌽', label: 'Кукуруза', cat: 'healthy', hunger: 20, joy: 6, teeth: -1, potty: -6, minLevel: 4 },
  { id: 'nuts', emoji: '🥜', label: 'Орешки', cat: 'healthy', hunger: 20, joy: 8, teeth: 1, potty: -4, minLevel: 5 },

  { id: 'fish', emoji: '🐟', label: 'Рыбка', cat: 'snack', hunger: 28, joy: 8, teeth: 0, potty: -8, minLevel: 1 },
  { id: 'shrimp', emoji: '🍤', label: 'Креветки', cat: 'snack', hunger: 30, joy: 10, teeth: 0, potty: -8, minLevel: 2 },
  { id: 'chicken', emoji: '🍗', label: 'Курочка', cat: 'snack', hunger: 34, joy: 10, teeth: -1, potty: -9, minLevel: 2 },
  { id: 'meat', emoji: '🥩', label: 'Мясо', cat: 'snack', hunger: 36, joy: 10, teeth: -1, potty: -10, minLevel: 3 },
  { id: 'cheese', emoji: '🧀', label: 'Сырок', cat: 'snack', hunger: 22, joy: 8, teeth: -2, potty: -6, minLevel: 1 },
  { id: 'bone', emoji: '🦴', label: 'Косточка', cat: 'snack', hunger: 22, joy: 12, teeth: 8, potty: -4, minLevel: 1 },
  { id: 'dental', emoji: '🦷', label: 'Зубная палочка', cat: 'snack', hunger: 10, joy: 4, teeth: 16, potty: -2, minLevel: 2 },

  { id: 'cookie', emoji: '🍪', label: 'Печенье', cat: 'sweet', hunger: 12, joy: 16, teeth: -8, potty: -4, minLevel: 1 },
  { id: 'candy', emoji: '🍭', label: 'Леденец', cat: 'sweet', hunger: 6, joy: 18, teeth: -12, potty: -2, minLevel: 4 },
  { id: 'cupcake', emoji: '🧁', label: 'Капкейк', cat: 'sweet', hunger: 15, joy: 18, teeth: -10, potty: -5, minLevel: 3 },
  { id: 'donut', emoji: '🍩', label: 'Пончик', cat: 'sweet', hunger: 16, joy: 19, teeth: -10, potty: -5, minLevel: 5 },
  { id: 'icecream', emoji: '🍦', label: 'Мороженое', cat: 'sweet', hunger: 10, joy: 20, teeth: -10, potty: -5, minLevel: 6 },
  { id: 'honey', emoji: '🍯', label: 'Мёд', cat: 'sweet', hunger: 14, joy: 14, teeth: -8, potty: -3, minLevel: 2 },
  { id: 'cake', emoji: '🍰', label: 'Тортик', cat: 'sweet', hunger: 18, joy: 24, teeth: -14, potty: -6, minLevel: 7 },

  { id: 'water', emoji: '💧', label: 'Водичка', cat: 'drink', hunger: 6, joy: 1, teeth: 1, potty: -16, minLevel: 1 },
  { id: 'milk', emoji: '🥛', label: 'Молочко', cat: 'drink', hunger: 14, joy: 6, teeth: -1, potty: -12, minLevel: 1 },
  { id: 'tea', emoji: '🍵', label: 'Травяной чай', cat: 'drink', hunger: 6, joy: 6, teeth: 0, potty: -14, minLevel: 3 },
  { id: 'juice', emoji: '🧃', label: 'Сок', cat: 'drink', hunger: 10, joy: 8, teeth: -5, potty: -10, minLevel: 4 },
];
/** Чего питомец не ест с радостью (id из FOODS) */
const DISLIKES: Record<Species, string[]> = {
  cat: ['broccoli', 'cucumber', 'porridge'],
  dog: ['tea', 'blueberry', 'cucumber'],
  bunny: ['meat', 'chicken', 'fish', 'shrimp', 'sushi', 'bone', 'wet'],
  fox: ['broccoli', 'porridge', 'tea'],
  penguin: ['soup', 'porridge', 'cheese'],
  bear: ['cucumber', 'tea'],
  panda: ['meat', 'chicken', 'fish', 'shrimp', 'sushi', 'cheese', 'wet', 'bone'],
  hamster: ['meat', 'fish', 'shrimp', 'sushi', 'soup', 'tea', 'wet'],
};
/** Меню питомца: его любимое (из SPECIES_META) + общий каталог */
function foodMenu(sp: Species): Food[] {
  const favs: Food[] = SPECIES_META[sp].treats.map((t, i) => {
    const base = FOODS.find((f) => f.emoji === t.emoji);
    return {
      id: `fav${i}`,
      emoji: t.emoji,
      label: t.label,
      cat: 'fav' as const,
      hunger: t.bonus,
      joy: 14,
      teeth: base?.teeth ?? 0,
      potty: base?.potty ?? -8,
      minLevel: 1,
    };
  });
  const taken = new Set(favs.map((f) => f.emoji));
  return [...favs, ...FOODS.filter((f) => !taken.has(f.emoji))];
}

/* ── Дом и прогулки ── */
const ROOMS: { id: RoomId; emoji: string; label: string }[] = [
  { id: 'living', emoji: '🛋️', label: 'Гостиная' },
  { id: 'kitchen', emoji: '🍳', label: 'Кухня' },
  { id: 'bath', emoji: '🛁', label: 'Ванная' },
  { id: 'bedroom', emoji: '🛏️', label: 'Спальня' },
];

type Tod = 'day' | 'dusk' | 'night';
const todOf = (h: number): Tod => (h >= 22 || h < 6 ? 'night' : h >= 19 || h < 8 ? 'dusk' : 'day');

interface Critter {
  emoji: string;
  label: string;
  line: string;
  air?: boolean;
}
interface Walk {
  id: WalkId;
  emoji: string;
  title: string;
  hint: string;
  cost: { energy: number; hunger: number; hygiene: number };
  joy: number;
  xp: number;
  teethHit?: number;
  cozy: string[]; // одежда/аксессуары «в тему»
  cozyText: string;
  critters: Critter[];
}
const WALKS: Walk[] = [
  {
    id: 'park',
    emoji: '🌳',
    title: 'Парк',
    hint: 'Фонтан, утки и скамейки',
    cost: { energy: 14, hunger: 8, hygiene: 12 },
    joy: 18,
    xp: 40,
    cozy: ['raincoat', 'hoodie', 'tee', 'cap'],
    cozyText: 'Удобно гулять в парке — «в тему»!',
    critters: [
      { emoji: '🦆', label: 'Утка', line: 'Кря-кря! Утка поплыла к хлебушку' },
      { emoji: '🐿️', label: 'Белка', line: 'Белка спряталась за деревом' },
      { emoji: '🦋', label: 'Бабочка', line: 'Бабочка села на носик!', air: true },
      { emoji: '🐦', label: 'Воробей', line: 'Воробей чирикнул в ответ', air: true },
      { emoji: '🧺', label: 'Пикник', line: 'Кто-то оставил корзинку для пикника' },
      { emoji: '🎈', label: 'Шарик', line: 'Шарик улетает ввысь!', air: true },
    ],
  },
  {
    id: 'beach',
    emoji: '🏖️',
    title: 'Пляж',
    hint: 'Море, ракушки и крабики',
    cost: { energy: 18, hunger: 10, hygiene: 22 },
    joy: 24,
    xp: 50,
    cozy: ['sailor', 'ring', 'straw', 'shades'],
    cozyText: 'Пляжный наряд — просто класс!',
    critters: [
      { emoji: '🦀', label: 'Крабик', line: 'Крабик боком убежал в нору' },
      { emoji: '🐚', label: 'Ракушка', line: 'В ракушке слышно море 🌊' },
      { emoji: '🐬', label: 'Дельфин', line: 'Дельфин выпрыгнул из воды!', air: true },
      { emoji: '🏐', label: 'Мячик', line: 'Поймали пляжный мячик' },
      { emoji: '⭐', label: 'Морская звезда', line: 'Морская звезда на песке' },
      { emoji: '🕊️', label: 'Чайка', line: 'Чайка кричит над волнами', air: true },
    ],
  },
  {
    id: 'forest',
    emoji: '🌲',
    title: 'Лес',
    hint: 'Грибы, ёжики и светлячки',
    cost: { energy: 16, hunger: 10, hygiene: 26 },
    joy: 20,
    xp: 46,
    cozy: ['overalls', 'wizard', 'hoodie'],
    cozyText: 'В лесу самое то!',
    critters: [
      { emoji: '🍄', label: 'Грибок', line: 'Красивый гриб — но не для еды!' },
      { emoji: '🐿️', label: 'Белка', line: 'Белка запасает орешки' },
      { emoji: '🦔', label: 'Ёжик', line: 'Ёжик фыркнул и свернулся' },
      { emoji: '🦉', label: 'Сова', line: 'Сова ухнула с ветки', air: true },
      { emoji: '🐛', label: 'Гусеница', line: 'Гусеница ползёт по листику' },
      { emoji: '🌰', label: 'Жёлудь', line: 'Нашли большой жёлудь' },
    ],
  },
  {
    id: 'city',
    emoji: '🏙️',
    title: 'Город',
    hint: 'Улицы, кафе и огни',
    cost: { energy: 12, hunger: 6, hygiene: 8 },
    joy: 16,
    xp: 36,
    cozy: ['tux', 'dress', 'glasses', 'cap'],
    cozyText: 'Модный выход в город!',
    critters: [
      { emoji: '🐦', label: 'Голубь', line: 'Голубь важно прошёлся рядом', air: true },
      { emoji: '🐈', label: 'Уличный кот', line: 'Уличный кот поздоровался' },
      { emoji: '🍦', label: 'Мороженое', line: 'Мороженщик помахал рукой' },
      { emoji: '🥐', label: 'Круассан', line: 'Из кафе пахнет круассанами' },
      { emoji: '📮', label: 'Почта', line: 'Красный почтовый ящик' },
      { emoji: '🎈', label: 'Шарик', line: 'Кто-то выпустил шарик', air: true },
    ],
  },
  {
    id: 'winter',
    emoji: '❄️',
    title: 'Зимний холм',
    hint: 'Снег, снеговик и санки',
    cost: { energy: 22, hunger: 12, hygiene: 10 },
    joy: 22,
    xp: 48,
    cozy: ['puffer', 'sweater', 'scarf', 'beanie', 'hoodie'],
    cozyText: 'Тепло одет — не замёрзнет!',
    critters: [
      { emoji: '⛄', label: 'Снеговик', line: 'Снеговик подмигнул морковным носом' },
      { emoji: '❄️', label: 'Снежинка', line: 'Поймали снежинку на язык', air: true },
      { emoji: '🦌', label: 'Олень', line: 'Олень вышел из-за ёлок' },
      { emoji: '🛷', label: 'Санки', line: 'Санки сами едут с горки!' },
      { emoji: '🧤', label: 'Варежка', line: 'Кто-то потерял варежку' },
      { emoji: '🕊️', label: 'Снегирь', line: 'Снегирь сел на ветку', air: true },
    ],
  },
  {
    id: 'fair',
    emoji: '🎡',
    title: 'Ярмарка',
    hint: 'Карусели, шарики и сладости',
    cost: { energy: 18, hunger: 12, hygiene: 14 },
    joy: 28,
    xp: 54,
    teethHit: 8,
    cozy: ['party', 'cape', 'crown', 'tee'],
    cozyText: 'Праздничный вид!',
    critters: [
      { emoji: '🎈', label: 'Шарик', line: 'Достался воздушный шарик!', air: true },
      { emoji: '🍭', label: 'Леденец', line: 'Сладкий леденец (зубки, держитесь!)' },
      { emoji: '🍿', label: 'Попкорн', line: 'Целое ведро попкорна' },
      { emoji: '🎠', label: 'Карусель', line: 'Покатались на карусели' },
      { emoji: '🧸', label: 'Приз', line: 'Выиграли плюшевый приз' },
      { emoji: '🎟️', label: 'Билетик', line: 'Счастливый билетик!' },
    ],
  },
];
const WALK_BY = Object.fromEntries(WALKS.map((w) => [w.id, w])) as Record<WalkId, Walk>;
const WALK_SECONDS = 36;
const findsOf = (loc: WalkId): { id: string; label: string; emoji: string }[] =>
  [...OUTFITS, ...ACCESSORIES].filter((x) => x.find === loc);
const itemLabel = (id: string) => {
  const it = [...OUTFITS, ...ACCESSORIES].find((x) => x.id === id);
  return it ? `${it.emoji} ${it.label}` : id;
};
/** Любит ли питомец воду (купание) */
const WATER: Record<Species, 'love' | 'ok' | 'hate'> = {
  cat: 'hate',
  dog: 'ok',
  bunny: 'hate',
  fox: 'ok',
  penguin: 'love',
  bear: 'ok',
  panda: 'ok',
  hamster: 'hate',
};
/** Что у питомца за «туалет» */
const LOO: Record<Species, 'tray' | 'pad' | 'toilet'> = {
  cat: 'tray',
  dog: 'pad',
  bunny: 'tray',
  fox: 'pad',
  penguin: 'toilet',
  bear: 'toilet',
  panda: 'toilet',
  hamster: 'tray',
};

const clamp = (v: number) => Math.max(0, Math.min(100, v));

/* ───────────────────── ОБЩАЯ ЛОГИКА (чистые функции) ───────────────────── */
const DAY_MS = 86_400_000;

/* ── Яйцо и взросление ── */
const EGG_MS = 60 * 60_000; // яйцо созревает час
const WARM_MS = 40_000; // каждое касание «греет» и приближает рождение на 40 с (вдвоём — вдвое)
const STAGES: { id: 'baby' | 'kid' | 'adult'; label: string; emoji: string; from: number; scale: number }[] = [
  { id: 'baby', label: 'Малыш', emoji: '🐣', from: 0, scale: 0.74 },
  { id: 'kid', label: 'Подрастает', emoji: '🌱', from: DAY_MS, scale: 0.87 },
  { id: 'adult', label: 'Взрослый', emoji: '⭐', from: 3 * DAY_MS, scale: 1 },
];
const isEggAt = (p: PetState, now: number) => typeof p.hatchAt === 'number' && now < p.hatchAt;
function stageInfo(p: PetState, now: number) {
  if (typeof p.hatchAt !== 'number') return { stage: STAGES[2], nextIn: null as number | null };
  const age = Math.max(0, now - p.hatchAt);
  let i = 0;
  while (i < STAGES.length - 1 && age >= STAGES[i + 1].from) i++;
  return { stage: STAGES[i], nextIn: i < STAGES.length - 1 ? STAGES[i + 1].from - age : null };
}
const fmtLeft = (ms: number) => {
  const m = Math.max(0, Math.ceil(ms / 60_000));
  if (m >= 60 * 24) return `${Math.floor(m / 1440)} д ${Math.floor((m % 1440) / 60)} ч`;
  if (m >= 60) return `${Math.floor(m / 60)} ч ${m % 60} мин`;
  return `${m} мин`;
};
const PLAY_SECONDS = 12;

const SOUND: Record<Species, string> = {
  cat: 'Мяу',
  dog: 'Гав',
  bunny: '*шмыг-шмыг*',
  fox: 'Тяф',
  penguin: 'Кви-кви',
  bear: 'Ррр~',
  panda: '*хрум-хрум*',
  hamster: 'Пи-пи',
};

const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const levelOf = (xp: number) => Math.max(1, Math.floor(xp / 100) + 1);

const QUEST_GOALS = { pet: 5, feed: 2, play: 1, care: 1, walk: 1 } as const;
type QuestKey = keyof typeof QUEST_GOALS;
const QUEST_ROWS: { key: QuestKey; emoji: string; label: string }[] = [
  { key: 'pet', emoji: '🤲', label: 'Погладить' },
  { key: 'feed', emoji: '🍽️', label: 'Покормить' },
  { key: 'play', emoji: '🎾', label: 'Поиграть' },
  { key: 'care', emoji: '🛁', label: 'Гигиена' },
  { key: 'walk', emoji: '🌳', label: 'Прогулка' },
];

const freshQuests = (day = dayKey()): DailyQuests => ({ day, pet: 0, feed: 0, play: 0, care: 0, walk: 0, by: [], done: false });
const emptyCounts = (): PetCounts => ({ pet: 0, feed: 0, play: 0, sleep: 0, duo: 0, bath: 0, teeth: 0, potty: 0, clean: 0, walk: 0 });

function parseQuests(raw?: Partial<DailyQuests>): DailyQuests {
  const today = dayKey();
  if (!raw || raw.day !== today) return freshQuests(today);
  return { ...freshQuests(today), ...raw, by: Array.isArray(raw.by) ? raw.by : [] };
}

/** Комната растёт вместе с уровнем */
const ROOM_ITEMS: { level: number; emoji: string; cls: string; text?: string; anim?: string }[] = [
  { level: 2, emoji: '🪴', cls: 'bottom-4 left-3 text-4xl' },
  { level: 3, emoji: '🖼️', cls: 'top-12 left-4 text-3xl' },
  { level: 4, emoji: '🧸', cls: 'bottom-4 right-3 text-4xl' },
  { level: 5, emoji: '🕯️', cls: 'bottom-4 left-16 text-2xl' },
  { level: 6, emoji: '🎈', cls: 'top-[6.2rem] left-3 text-3xl' },
  {
    level: 7,
    emoji: '✨',
    cls: 'inset-x-0 top-0.5 text-center text-[11px] tracking-[0.55em] text-gold/80',
    text: '✦ ✧ ✦ ✧ ✦ ✧ ✦ ✧ ✦',
    anim: 'pet-twinkle 2.4s ease-in-out infinite',
  },
];

const ACHIEVEMENTS: { id: string; emoji: string; label: string; test: (p: PetState) => boolean }[] = [
  { id: 'first_feed', emoji: '🍽️', label: 'Первый ужин', test: (p) => p.counts.feed >= 1 },
  { id: 'pet50', emoji: '🤲', label: '50 поглаживаний', test: (p) => p.counts.pet >= 50 },
  { id: 'play10', emoji: '🎾', label: '10 игр', test: (p) => p.counts.play >= 10 },
  { id: 'sleep5', emoji: '🌙', label: 'Сладкие сны', test: (p) => p.counts.sleep >= 5 },
  { id: 'duo5', emoji: '💞', label: '5 раз вдвоём', test: (p) => p.counts.duo >= 5 },
  { id: 'streak3', emoji: '🔥', label: '3 дня подряд', test: (p) => p.streak >= 3 },
  { id: 'lvl5', emoji: '👑', label: 'Уровень 5', test: (p) => levelOf(p.xp) >= 5 },
  { id: 'week', emoji: '🎂', label: 'Неделя вместе', test: (p) => Date.now() - p.createdAt >= 7 * DAY_MS },
  { id: 'bath5', emoji: '🛁', label: 'Чистюля: 5 купаний', test: (p) => p.counts.bath >= 5 },
  { id: 'teeth7', emoji: '🦷', label: 'Белая улыбка', test: (p) => p.counts.teeth >= 7 },
  { id: 'potty8', emoji: '🚽', label: 'Приучен к туалету', test: (p) => p.counts.potty >= 8 },
  { id: 'clean10', emoji: '🧹', label: 'Уборщик', test: (p) => p.counts.clean >= 10 },
  { id: 'walk10', emoji: '🌳', label: '10 прогулок', test: (p) => p.counts.walk >= 10 },
  { id: 'explorer', emoji: '🧭', label: 'Все локации', test: (p) => p.visited.length >= WALKS.length },
  {
    id: 'stylish',
    emoji: '👗',
    label: 'Модник: 6 нарядов',
    test: (p) => OUTFITS.filter((o) => o.id !== 'none' && isOwned(o, levelOf(p.xp), p.found)).length >= 6,
  },
  { id: 'gourmet', emoji: '🍰', label: 'Гурман: 30 кормлений', test: (p) => p.counts.feed >= 30 },
];

const addLog = (logs: PetLog[], by: string, text: string): PetLog[] => [
  { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, by, text, at: Date.now() },
  ...logs.slice(0, 7),
];

/** Применяет «прошедшее время» к показателям и сдвигает метку времени */
function withLive(p: PetState, now: number): PetState {
  const l = computeLiveStats(p, now);
  return { ...p, hunger: l.hunger, happiness: l.happiness, energy: l.energy, hygiene: l.hygiene, potty: l.potty, teeth: l.teeth, updatedAt: now };
}

function rollQuests(p: PetState, me: string, kind: QuestKey, n: number): PetState {
  const today = dayKey();
  const base = p.dq.day === today ? p.dq : freshQuests(today);
  const dq: DailyQuests = {
    ...base,
    [kind]: base[kind] + n,
    by: base.by.includes(me) ? base.by : [...base.by, me],
  };
  const full = (Object.keys(QUEST_GOALS) as QuestKey[]).every((k) => dq[k] >= QUEST_GOALS[k]);
  if (!full || dq.done) return { ...p, dq };
  const both = dq.by.length >= 2;
  const streak = p.lastFullDay === dayKey(Date.now() - DAY_MS) ? p.streak + 1 : 1;
  return {
    ...p,
    dq: { ...dq, done: true },
    streak,
    lastFullDay: today,
    xp: p.xp + (both ? 60 : 30),
    happiness: clamp(p.happiness + 15),
    logs: addLog(p.logs, me, both ? 'закрыли задания дня вдвоём 🎁' : 'закрыл(а) задания дня 🎁'),
  };
}

function unlock(p: PetState, me: string): PetState {
  const have = new Set(p.ach);
  const fresh = ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.test(p));
  if (!fresh.length) return p;
  let logs = p.logs;
  fresh.forEach((a) => {
    logs = addLog(logs, me, `открыли награду ${a.emoji} «${a.label}»`);
  });
  return { ...p, ach: [...p.ach, ...fresh.map((a) => a.id)], logs, xp: p.xp + fresh.length * 15 };
}

/**
 * Единая точка, где действие превращается в новое состояние питомца.
 * Чистая функция: её можно безопасно «переиграть» поверх свежей версии из БД,
 * если партнёр успел что-то сделать за это время.
 */
function applyCare(p0: PetState, me: string, kind: CareKind, o: CareOpts = {}): PetState {
  const now = Date.now();
  let p = withLive(p0, now);
  const n = p.name;
  const duo = Boolean(o.duo);

  switch (kind) {
    case 'pet': {
      const last = p.logs[0];
      const recent = Boolean(last && last.by === me && last.text.startsWith('погладил') && now - last.at < 25000);
      p = {
        ...p,
        sleeping: false,
        happiness: clamp(p.happiness + 7),
        xp: p.xp + 5,
        counts: { ...p.counts, pet: p.counts.pet + 1 },
        logs: recent ? p.logs : addLog(p.logs, me, `погладил(а) ${n}`),
      };
      p = rollQuests(p, me, 'pet', 1);
      break;
    }
    case 'feed': {
      const t = o.treat;
      if (!t) return p0;
      p = {
        ...p,
        sleeping: false,
        hunger: clamp(p.hunger + t.bonus),
        happiness: clamp(p.happiness + (t.joy ?? 6)),
        teeth: clamp(p.teeth + (t.teeth ?? 0)),
        potty: clamp(p.potty + (t.potty ?? 0)),
        xp: p.xp + 12,
        counts: { ...p.counts, feed: p.counts.feed + 1 },
        logs: addLog(p.logs, me, `угостил(а) вкусняшкой: ${t.emoji} ${t.label}`),
      };
      p = rollQuests(p, me, 'feed', 1);
      break;
    }
    case 'play': {
      const s = o.score ?? 0;
      p = {
        ...p,
        sleeping: false,
        hunger: clamp(p.hunger - 3),
        happiness: clamp(p.happiness + Math.min(40, 10 + s * 3) + (duo ? 10 : 0)),
        energy: clamp(p.energy - 7),
        xp: p.xp + 14 + Math.min(s, 30) + (duo ? 25 : 0),
        best: Math.max(p.best, s),
        counts: { ...p.counts, play: p.counts.play + 1, duo: p.counts.duo + (duo ? 1 : 0) },
        logs: addLog(p.logs, me, duo ? `сыграли с ${n} вместе (${s} очк.) 💞` : `поиграл(а) с ${n} (${s} очк.)`),
      };
      p = rollQuests(p, me, 'play', 1);
      break;
    }
    case 'sleep': {
      const want = o.sleep ?? !p.sleeping;
      if (want === p.sleeping) return p;
      p = {
        ...p,
        sleeping: want,
        xp: p.xp + 4,
        counts: { ...p.counts, sleep: p.counts.sleep + 1 },
        logs: addLog(p.logs, me, want ? `уложил(а) ${n} спать` : `разбудил(а) ${n}`),
      };
      break;
    }
    case 'bath': {
      const w = WATER[p.species];
      p = {
        ...p,
        sleeping: false,
        hygiene: 100,
        happiness: clamp(p.happiness + (w === 'love' ? 18 : w === 'ok' ? 9 : 2)),
        energy: clamp(p.energy - 4),
        xp: p.xp + 16,
        counts: { ...p.counts, bath: p.counts.bath + 1 },
        logs: addLog(p.logs, me, `искупал(а) ${n} 🛁`),
      };
      p = rollQuests(p, me, 'care', 1);
      break;
    }
    case 'teeth': {
      p = {
        ...p,
        sleeping: false,
        teeth: 100,
        happiness: clamp(p.happiness + 4),
        xp: p.xp + 12,
        counts: { ...p.counts, teeth: p.counts.teeth + 1 },
        logs: addLog(p.logs, me, `почистил(а) зубки ${n} 🪥`),
      };
      p = rollQuests(p, me, 'care', 1);
      break;
    }
    case 'potty': {
      const bad = p.potty <= 3;
      p = {
        ...p,
        sleeping: false,
        potty: 100,
        mess: Math.min(3, p.mess + 1),
        happiness: clamp(p.happiness + (bad ? 2 : 5)),
        xp: p.xp + 8,
        counts: { ...p.counts, potty: p.counts.potty + 1 },
        logs: addLog(p.logs, me, `сводил(а) ${n} в туалет 🚽`),
      };
      p = rollQuests(p, me, 'care', 1);
      break;
    }
    case 'clean': {
      if (o.puddle) {
        p = {
          ...p,
          potty: Math.max(p.potty, 55),
          hygiene: clamp(p.hygiene - 4),
          xp: p.xp + 4,
          counts: { ...p.counts, clean: p.counts.clean + 1 },
          logs: addLog(p.logs, me, 'убрал(а) лужицу 🧽'),
        };
      } else {
        if (p.mess <= 0) return p0;
        const left = p.mess - 1;
        p = {
          ...p,
          mess: left,
          happiness: clamp(p.happiness + 2),
          xp: p.xp + 4,
          counts: { ...p.counts, clean: p.counts.clean + 1 },
          logs: left === 0 ? addLog(p.logs, me, 'навёл(а) чистоту 🧹') : p.logs,
        };
      }
      break;
    }
    case 'walk': {
      const w = WALK_BY[o.walk ?? 'park'];
      const sc = o.score ?? 0;
      const cozy = w.cozy.includes(p.outfit) || w.cozy.includes(p.accessory);
      const chill = w.id === 'winter' && !cozy;
      const firstTime = !p.visited.includes(w.id);
      const gotNew = Boolean(o.found) && !p.found.includes(o.found as string);
      p = {
        ...p,
        sleeping: false,
        energy: clamp(p.energy - w.cost.energy),
        hunger: clamp(p.hunger - w.cost.hunger),
        hygiene: clamp(p.hygiene - w.cost.hygiene),
        teeth: clamp(p.teeth - (w.teethHit ?? 0)),
        potty: o.pottied ? 100 : Math.max(p.potty, 55),
        happiness: clamp(p.happiness + w.joy + Math.min(14, sc * 2) + (cozy ? 8 : 0) - (chill ? 8 : 0) + (duo ? 10 : 0)),
        xp: p.xp + w.xp + Math.min(sc * 3, 24) + (duo ? 25 : 0) + (firstTime ? 15 : 0),
        visited: firstTime ? [...p.visited, w.id] : p.visited,
        found: gotNew ? [...p.found, o.found as string] : p.found,
        counts: {
          ...p.counts,
          walk: p.counts.walk + 1,
          potty: p.counts.potty + (o.pottied ? 1 : 0),
          duo: p.counts.duo + (duo ? 1 : 0),
        },
        logs: addLog(
          p.logs,
          me,
          duo ? `погуляли с ${n}: ${w.emoji} ${w.title} вдвоём 💞` : `погулял(а) с ${n}: ${w.emoji} ${w.title}`
        ),
      };
      if (gotNew) p = { ...p, logs: addLog(p.logs, me, `нашли на прогулке ${itemLabel(o.found as string)} 🎁`) };
      p = rollQuests(p, me, 'walk', 1);
      break;
    }
    case 'hug': {
      p = {
        ...p,
        sleeping: false,
        happiness: clamp(p.happiness + (duo ? 22 : 12)),
        xp: p.xp + (duo ? 30 : 8),
        counts: { ...p.counts, duo: p.counts.duo + (duo ? 1 : 0) },
        logs: addLog(p.logs, me, duo ? `обняли ${n} вдвоём 💞` : `обнял(а) ${n}`),
      };
      p = rollQuests(p, me, 'pet', 2);
      break;
    }
  }
  return unlock(p, me);
}

function parsePet(raw?: string): PetState | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<PetState>;
    if (!o || typeof o.name !== 'string' || !o.species || !(o.species in SPECIES_META)) return null;
    return {
      name: o.name,
      species: o.species,
      coat: o.coat && o.coat in COATS ? o.coat : 'ginger',
      accessory: o.accessory ?? 'bell',
      hunger: typeof o.hunger === 'number' ? clamp(o.hunger) : 80,
      happiness: typeof o.happiness === 'number' ? clamp(o.happiness) : 85,
      energy: typeof o.energy === 'number' ? clamp(o.energy) : 90,
      hygiene: typeof o.hygiene === 'number' ? clamp(o.hygiene) : 85,
      potty: typeof o.potty === 'number' ? clamp(o.potty) : 80,
      teeth: typeof o.teeth === 'number' ? clamp(o.teeth) : 90,
      mess: typeof o.mess === 'number' ? Math.max(0, Math.min(3, Math.round(o.mess))) : 0,
      outfit: o.outfit && OUTFITS.some((x) => x.id === o.outfit) ? o.outfit : 'none',
      found: Array.isArray(o.found) ? o.found.filter((x): x is string => typeof x === 'string') : [],
      visited: Array.isArray(o.visited) ? o.visited.filter((x): x is WalkId => x in WALK_BY) : [],
      xp: typeof o.xp === 'number' ? o.xp : 0,
      sleeping: Boolean(o.sleeping),
      updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : Date.now(),
      createdAt: typeof o.createdAt === 'number' ? o.createdAt : Date.now(),
      hatchAt: typeof o.hatchAt === 'number' ? o.hatchAt : undefined,
      logs: Array.isArray(o.logs) ? o.logs.slice(0, 8) : [],
      counts: { ...emptyCounts(), ...(o.counts ?? {}) },
      dq: parseQuests(o.dq),
      streak: typeof o.streak === 'number' ? o.streak : 0,
      lastFullDay: typeof o.lastFullDay === 'string' ? o.lastFullDay : '',
      best: typeof o.best === 'number' ? o.best : 0,
      ach: Array.isArray(o.ach) ? o.ach.filter((x): x is string => typeof x === 'string') : [],
    };
  } catch {
    return null;
  }
}

function computeLiveStats(pet: PetState, now: number) {
  // Пока питомец в яйце, показатели не падают
  const from = Math.max(pet.updatedAt, pet.hatchAt ?? 0);
  const hours = Math.max(0, (now - from) / (1000 * 60 * 60));
  const hunger = clamp(pet.hunger - hours * 4.2);
  const hygiene = clamp(pet.hygiene - hours * (1.6 + pet.mess * 0.8));
  const potty = clamp(pet.potty - hours * (pet.sleeping ? 1.6 : 4.4));
  const teeth = clamp(pet.teeth - hours * 1.1);
  // грязный, терпит туалет, больные зубки или неубранный лоток — настроение падает быстрее
  const sulk = (hygiene < 25 ? 1.4 : 0) + (potty < 8 ? 2 : 0) + (teeth < 20 ? 0.8 : 0) + pet.mess * 1.0;
  const happiness = clamp(pet.happiness - hours * ((pet.sleeping ? 1.4 : 3.4) + sulk));
  const energy = pet.sleeping
    ? clamp(pet.energy + hours * 38)
    : clamp(pet.energy - hours * 3.2);
  const level = Math.max(1, Math.floor(pet.xp / 100) + 1);
  const levelPct = pet.xp % 100;
  return { hunger, happiness, energy, hygiene, potty, teeth, level, levelPct };
}

function fmtAgo(ts: number, now: number) {
  const sec = Math.max(1, Math.floor((now - ts) / 1000));
  if (sec < 60) return 'только что';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} мин назад`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} ч назад`;
  return `${Math.floor(hr / 24)} дн назад`;
}

/* ───────────────────── ОБЪЁМНЫЙ SVG ПИТОМЕЦ ───────────────────── */
// У каждого вида свой силуэт: голова, уши, тело, лапы, хвост, глаза, нос и рот.
// Окрас (coat) только перекрашивает, форма зависит от species.

const mirrorX = (x: number) => 220 - x;

type EyeKind = 'cat' | 'fox' | 'dog' | 'bead' | 'panda';
const EYES: Record<Species, { kind: EyeKind; x: number; y: number; r: number; iris: [string, string] }> = {
  cat: { kind: 'cat', x: 87, y: 83, r: 9, iris: ['#D8F59A', '#4E9A55'] },
  dog: { kind: 'dog', x: 87, y: 83, r: 8.5, iris: ['#B07A4F', '#4A2C1C'] },
  bunny: { kind: 'bead', x: 89, y: 86, r: 10, iris: ['#6B4A5E', '#1F141B'] },
  fox: { kind: 'fox', x: 88, y: 84, r: 9.5, iris: ['#FFE08A', '#D98A1C'] },
  penguin: { kind: 'bead', x: 95, y: 85, r: 7.5, iris: ['#5A4A66', '#160F1A'] },
  bear: { kind: 'bead', x: 89, y: 84, r: 7, iris: ['#6B4A3E', '#1F141B'] },
  panda: { kind: 'panda', x: 88, y: 85, r: 5.5, iris: ['#5A4A66', '#160F1A'] },
  hamster: { kind: 'bead', x: 90, y: 84, r: 8.5, iris: ['#6B4A5E', '#1F141B'] },
};

const BLUSH: Record<Species, { x: number; y: number }> = {
  cat: { x: 73, y: 94 },
  dog: { x: 74, y: 95 },
  bunny: { x: 78, y: 99 },
  fox: { x: 80, y: 97 },
  penguin: { x: 84, y: 100 },
  bear: { x: 74, y: 96 },
  panda: { x: 76, y: 102 },
  hamster: { x: 74, y: 104 },
};

// Пингвин и панда перекрашиваются по-своему: у пингвина окрас = цвет спинки, у панды = цвет пятен
const PENGUIN_COLORS: Record<CoatId, [string, string]> = {
  cream: ['#4D4A63', '#221F33'], // классический чёрный
  ginger: ['#FFB15C', '#D9772A'], // золотистый
  choco: ['#8A6249', '#4E3322'], // шоколадный
  gray: ['#8FA3C2', '#4F5F80'], // голубой
};
const PANDA_DARK: Record<CoatId, string> = {
  cream: '#2B2430',
  ginger: '#8A3B17',
  choco: '#4A2E1C',
  gray: '#3B4252',
};

/* ───────────────────── ОДЕЖДА (слои SVG, обрезаются по форме тела) ───────────────────── */
const FOAM: [number, number, number][] = [
  [110, 62, 16], [84, 70, 11], [138, 68, 12], [100, 40, 9], [124, 44, 10], [110, 122, 15], [80, 142, 13],
  [142, 144, 13], [100, 164, 12], [124, 168, 11], [66, 122, 9], [154, 124, 9], [92, 100, 10], [130, 102, 9],
];

/** Плащ рисуется ЗА телом */
function OutfitBack({ outfit }: { outfit: OutfitId }) {
  if (outfit !== 'cape') return null;
  return (
    <g>
      <path d="M 70 112 Q 34 152 40 192 L 180 192 Q 186 152 150 112 Z" fill="#E5395C" />
      <path d="M 78 120 Q 52 154 56 188 L 164 188 Q 168 154 142 120 Z" fill="#FF6B8B" opacity="0.55" />
    </g>
  );
}

/** Одежда поверх тела: clip = id clipPath с формой тела текущего вида */
function OutfitFront({ outfit, clip }: { outfit: OutfitId; clip: string }) {
  const cp = `url(#${clip})`;
  switch (outfit) {
    case 'tee':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="54" fill="#5BB8FF" />
            {[124, 134, 144, 154].map((y) => (
              <rect key={y} x="40" y={y} width="140" height="4" fill="#FFFFFF" opacity="0.5" />
            ))}
            <rect x="40" y="165" width="140" height="3.5" fill="#3C97E0" />
          </g>
          <path d="M 90 114 Q 110 129 130 114" fill="none" stroke="#3C97E0" strokeWidth="4.5" strokeLinecap="round" />
        </g>
      );
    case 'hoodie':
      return (
        <g>
          <ellipse cx="110" cy="119" rx="36" ry="11" fill="#8E7CFF" />
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#A594FF" />
            <path d="M 76 158 L 144 158 L 150 182 L 70 182 Z" fill="#8E7CFF" />
            <path d="M 76 158 L 144 158" stroke="#7967E6" strokeWidth="2" />
          </g>
          <path d="M 100 124 L 100 142 M 120 124 L 120 142" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="100" cy="143" r="2.4" fill="#FFFFFF" />
          <circle cx="120" cy="143" r="2.4" fill="#FFFFFF" />
        </g>
      );
    case 'sweater':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#FF8FA3" />
            {[140, 154].map((y) => (
              <path
                key={y}
                d={`M 40 ${y} ${Array.from({ length: 14 }, (_, i) => `L ${50 + i * 10} ${y + (i % 2 ? 0 : -8)}`).join(' ')}`}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinejoin="round"
                opacity="0.9"
              />
            ))}
            {[[84, 128], [136, 128], [96, 170], [124, 170]].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill="#FFE0E6" />
            ))}
            <rect x="40" y="174" width="140" height="8" fill="#E56E85" />
          </g>
          <path d="M 88 114 Q 110 130 132 114" fill="none" stroke="#E56E85" strokeWidth="6" strokeLinecap="round" />
        </g>
      );
    case 'dress':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="24" fill="#FF9EC0" />
          </g>
          <path d="M 72 134 Q 110 144 148 134 L 162 178 Q 110 190 58 178 Z" fill="#FF7FB0" />
          <path d="M 72 134 Q 110 144 148 134" fill="none" stroke="#E5629A" strokeWidth="3" />
          {[66, 80, 94, 108, 122, 136, 150].map((x) => (
            <circle key={x} cx={x} cy="181" r="6.5" fill="#FF7FB0" />
          ))}
          {[[84, 156], [110, 164], [136, 156], [96, 174], [124, 174]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill="#FFE0EC" />
          ))}
          <path d="M 110 139 L 98 132 L 98 146 Z M 110 139 L 122 132 L 122 146 Z" fill="#FFD58A" />
          <circle cx="110" cy="139" r="3" fill="#E5A82A" />
          <path d="M 90 114 Q 110 128 130 114" fill="none" stroke="#E5629A" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'overalls':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="50" fill="#FFE08A" />
            <rect x="40" y="158" width="140" height="34" fill="#5E8DF0" />
            <rect x="88" y="130" width="44" height="34" rx="4" fill="#5E8DF0" />
            <path d="M 40 158 L 180 158" stroke="#4A74D4" strokeWidth="2" />
          </g>
          <path d="M 90 132 L 84 114 M 130 132 L 136 114" stroke="#5E8DF0" strokeWidth="6" strokeLinecap="round" />
          <circle cx="91" cy="136" r="3" fill="#FFD58A" />
          <circle cx="129" cy="136" r="3" fill="#FFD58A" />
          <rect x="99" y="144" width="22" height="12" rx="3" fill="none" stroke="#4A74D4" strokeWidth="1.6" strokeDasharray="3 2" />
        </g>
      );
    case 'sailor':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#FFFFFF" />
            {[146, 156, 166, 176].map((y) => (
              <rect key={y} x="40" y={y} width="140" height="3.2" fill="#2B4B8C" opacity="0.85" />
            ))}
          </g>
          <path d="M 78 114 L 110 146 L 142 114 L 142 123 L 110 156 L 78 123 Z" fill="#2B4B8C" />
          <path d="M 86 118 L 110 142 M 134 118 L 110 142" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M 110 146 L 102 160 L 110 156 L 118 160 Z" fill="#E5395C" />
        </g>
      );
    case 'pajamas':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#A9B8FF" />
            {[[76, 134, 2.6], [96, 152, 2], [128, 140, 2.6], [142, 158, 2], [84, 170, 2], [112, 174, 2.6], [134, 178, 2]].map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#FFF6B0" />
            ))}
            <path d="M 100 146 a 8 8 0 1 0 9 10 a 6.5 6.5 0 1 1 -9 -10 z" fill="#FFF6B0" />
          </g>
          <path d="M 90 114 Q 110 129 130 114" fill="none" stroke="#7E90F0" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="110" cy="132" r="1.8" fill="#7E90F0" />
        </g>
      );
    case 'puffer':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="112" width="140" height="80" fill="#FF7A59" />
            {[127, 141, 155, 169].map((y) => (
              <path key={y} d={`M 40 ${y} Q 110 ${y + 5} 180 ${y}`} stroke="#E4593A" strokeWidth="2.6" fill="none" />
            ))}
            <path d="M 110 120 L 110 190" stroke="#FFD1C4" strokeWidth="2" strokeDasharray="3 3" />
          </g>
          <rect x="80" y="108" width="60" height="16" rx="8" fill="#FF7A59" stroke="#E4593A" strokeWidth="2" />
        </g>
      );
    case 'tux':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="80" fill="#2A2733" />
            <path d="M 92 114 L 110 156 L 128 114 Z" fill="#FFFFFF" />
            <path d="M 92 114 L 104 150 M 128 114 L 116 150" stroke="#4A4658" strokeWidth="2.5" />
            <circle cx="110" cy="148" r="1.8" fill="#2A2733" />
            <circle cx="110" cy="158" r="1.8" fill="#2A2733" />
          </g>
          <path d="M 110 124 L 94 116 L 94 132 Z M 110 124 L 126 116 L 126 132 Z" fill="#E5395C" />
          <circle cx="110" cy="124" r="3.2" fill="#C42848" />
        </g>
      );
    case 'raincoat':
      return (
        <g>
          <ellipse cx="110" cy="119" rx="38" ry="12" fill="#FFC21F" />
          <g clipPath={cp}>
            <rect x="40" y="112" width="140" height="80" fill="#FFD23F" />
            <rect x="40" y="170" width="140" height="4" fill="#FFFFFF" opacity="0.75" />
            <path d="M 110 122 L 110 190" stroke="#D99B00" strokeWidth="1.6" />
          </g>
          {[134, 148, 162].map((y) => (
            <circle key={y} cx="110" cy={y} r="3" fill="#D99B00" />
          ))}
        </g>
      );
    case 'ring':
      return (
        <g>
          <ellipse cx="110" cy="160" rx="54" ry="15" fill="none" stroke="#FF5A5F" strokeWidth="13" />
          <ellipse cx="110" cy="160" rx="54" ry="15" fill="none" stroke="#FFFFFF" strokeWidth="13" strokeDasharray="22 22" />
          <ellipse cx="110" cy="156" rx="54" ry="13" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" />
        </g>
      );
    case 'cape':
      return (
        <g>
          <path d="M 84 116 Q 110 128 136 116" fill="none" stroke="#FFD58A" strokeWidth="3.2" />
          <circle cx="84" cy="116" r="4" fill="#FFD58A" stroke="#D99B26" />
          <circle cx="136" cy="116" r="4" fill="#FFD58A" stroke="#D99B26" />
          <path
            d="M 110 138 l 4.5 9 l 10 1.4 l -7.3 7 l 1.8 10 l -9 -4.8 l -9 4.8 l 1.8 -10 l -7.3 -7 l 10 -1.4 z"
            fill="#FFD58A"
            stroke="#D99B26"
            strokeWidth="1"
          />
        </g>
      );
    default:
      return null;
  }
}

/** Шапки и колпаки — центр в точке (0,0) на макушке */
function HatArt({ id }: { id: AccessoryId }) {
  switch (id) {
    case 'beanie':
      return (
        <g>
          <path d="M -24 8 C -26 -22, 26 -22, 24 8 Z" fill="#7C9CFF" stroke="#5B78E6" strokeWidth="1.5" />
          {[-16, -8, 0, 8, 16].map((x) => (
            <line key={x} x1={x} y1={-14 + Math.abs(x) / 3} x2={x} y2="2" stroke="#5B78E6" strokeWidth="1.5" opacity="0.5" />
          ))}
          <rect x="-26" y="2" width="52" height="10" rx="5" fill="#9DB5FF" stroke="#5B78E6" strokeWidth="1.5" />
          <circle cx="0" cy="-21" r="6" fill="#FFFFFF" stroke="#D7E0FF" />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M -21 7 C -21 -16, 21 -16, 21 7 Z" fill="#FF6B6B" stroke="#D84A4A" strokeWidth="1.5" />
          <path d="M 6 5 Q 34 1 38 10 Q 18 13 6 9 Z" fill="#D84A4A" />
          <circle cx="0" cy="-12" r="2.6" fill="#FFD58A" />
        </g>
      );
    case 'party':
      return (
        <g transform="rotate(-12)">
          <path d="M 0 -36 L -15 7 L 15 7 Z" fill="#FF8AD8" stroke="#E25FB8" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M -9 -12 L 8 -16 M -12 -2 L 11 -7" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.8" />
          <circle cx="0" cy="-37" r="4.5" fill="#FFE27A" />
        </g>
      );
    case 'chef':
      return (
        <g>
          <circle cx="-13" cy="-9" r="11" fill="#FFFFFF" stroke="#E6DDD2" />
          <circle cx="13" cy="-9" r="11" fill="#FFFFFF" stroke="#E6DDD2" />
          <circle cx="0" cy="-17" r="13" fill="#FFFFFF" stroke="#E6DDD2" />
          <rect x="-18" y="-2" width="36" height="11" rx="3" fill="#FFFFFF" stroke="#E6DDD2" />
        </g>
      );
    case 'straw':
      return (
        <g>
          <ellipse cx="0" cy="5" rx="36" ry="8" fill="#F2D18B" stroke="#C9A24E" strokeWidth="1.5" />
          <path d="M -19 5 C -19 -16, 19 -16, 19 5 Z" fill="#F7DD9E" stroke="#C9A24E" strokeWidth="1.5" />
          <rect x="-19" y="-3" width="38" height="6" fill="#FF6B8B" />
          <circle cx="12" cy="-1" r="3.2" fill="#FFFFFF" />
        </g>
      );
    case 'wizard':
      return (
        <g>
          <path d="M -23 7 L 2 -44 L 23 7 Z" fill="#6A4FD6" stroke="#4A33A8" strokeWidth="1.5" strokeLinejoin="round" />
          <ellipse cx="0" cy="7" rx="32" ry="7" fill="#5A3FC0" stroke="#4A33A8" strokeWidth="1.5" />
          {[[-2, -22, 2.6], [8, -8, 2], [-10, -4, 2.2]].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#FFD58A" />
          ))}
          <rect x="-21" y="-2" width="42" height="5" fill="#FFD58A" opacity="0.9" />
        </g>
      );
    default:
      return null;
  }
}

type Stage = 'baby' | 'kid' | 'adult';

function CutePetAvatar({
  species,
  coat,
  accessory,
  outfit = 'none',
  mood,
  squish,
  stage = 'adult',
  foam = 0,
  dirty = false,
}: {
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit?: OutfitId;
  mood: 'happy' | 'love' | 'sleep' | 'hungry' | 'normal';
  squish: boolean;
  stage?: Stage;
  /** 0..1 — сколько пены на питомце (купание) */
  foam?: number;
  /** грязные пятнышки и запах */
  dirty?: boolean;
}) {
  // Уникальные id градиентов: иначе несколько аватаров на странице берут цвета у первого SVG
  const uid = useRef(`pet${Math.random().toString(36).slice(2, 9)}`).current;
  const g = (n: string) => `${uid}-${n}`;
  const url = (n: string) => `url(#${g(n)})`;

  const p = COATS[coat];
  const s = species;
  const joyful = mood === 'happy' || mood === 'love';
  const white = '#FFFDF9';
  const dark = '#2A1B24';
  const foxDark = '#3B2820';
  const pandaDark = PANDA_DARK[coat];

  let bodyTop = p.mainTop;
  let bodyBottom = p.mainBottom;
  let edge = p.earOuter;
  if (s === 'fox' && coat === 'ginger') {
    bodyTop = '#FF8C42';
    bodyBottom = '#C94E18';
  } else if (s === 'penguin') {
    [bodyTop, bodyBottom] = PENGUIN_COLORS[coat];
    edge = bodyBottom;
  } else if (s === 'panda') {
    bodyTop = '#FFFFFF';
    bodyBottom = '#E4DFEA';
    edge = '#CFC8D8';
  }
  const bellyFill = ['fox', 'dog', 'penguin', 'panda'].includes(s) ? white : p.belly;
  const eye = EYES[s];
  const eyeXs = [eye.x, mirrorX(eye.x)];
  const blush = BLUSH[s];
  const lineCol = s === 'panda' ? '#FFFFFF' : '#3A2631';

  /* ── ХВОСТ ── */
  const tailOrigin: Record<Species, string> = {
    cat: '146px 166px',
    fox: '142px 160px',
    dog: '150px 154px',
    bunny: '152px 152px',
    penguin: '140px 176px',
    bear: '150px 160px',
    panda: '150px 160px',
    hamster: '150px 160px',
  };
  let tail: ReactNode = null;
  if (s === 'cat') {
    const d = 'M 146 166 C 184 166, 192 136, 180 114 C 172 100, 180 86, 192 92';
    tail = (
      <g>
        <path d={d} fill="none" stroke={url('body')} strokeWidth="14" strokeLinecap="round" />
        <path d={d} fill="none" stroke={p.accent} strokeWidth="14" strokeDasharray="4 10" opacity="0.4" />
      </g>
    );
  } else if (s === 'fox') {
    tail = (
      <g>
        <path d="M 138 162 C 190 170, 214 128, 198 92 C 186 68, 154 80, 148 122 Z" fill={url('body')} />
        <path d="M 198 92 C 192 74, 172 74, 164 88 C 174 98, 188 102, 202 104 C 202 99, 200 95, 198 92 Z" fill={white} />
      </g>
    );
  } else if (s === 'dog') {
    tail = (
      <g>
        <ellipse cx="156" cy="146" rx="15" ry="11" transform="rotate(-28 156 146)" fill={url('body')} />
        <ellipse cx="163" cy="141" rx="7" ry="5.5" transform="rotate(-28 163 141)" fill={white} />
      </g>
    );
  } else if (s === 'bunny') {
    tail = (
      <g>
        <circle cx="154" cy="152" r="15" fill={white} />
        <circle cx="160" cy="146" r="8" fill="#FFFFFF" />
      </g>
    );
  } else if (s === 'penguin') {
    tail = <path d="M 132 174 L 156 182 L 136 184 Z" fill={bodyBottom} stroke={bodyBottom} strokeWidth="4" strokeLinejoin="round" />;
  } else if (s === 'bear' || s === 'panda') {
    tail = <circle cx="153" cy="160" r="9" fill={s === 'panda' ? '#FFFFFF' : bodyBottom} />;
  }

  /* ── ТЕЛО ── */
  const BODY: Record<Species, string> = {
    dog: 'M 56 158 C 54 128, 78 112, 110 112 C 142 112, 166 128, 164 158 C 162 176, 140 183, 110 183 C 80 183, 58 176, 56 158 Z',
    bunny: 'M 66 150 C 66 122, 86 110, 110 110 C 134 110, 154 122, 154 150 C 154 172, 136 183, 110 183 C 84 183, 66 172, 66 150 Z',
    fox: 'M 74 154 C 72 126, 88 110, 110 110 C 132 110, 148 126, 146 154 C 144 174, 130 182, 110 182 C 90 182, 76 174, 74 154 Z',
    cat: 'M 66 152 C 64 124, 82 108, 110 108 C 138 108, 156 124, 154 152 C 152 174, 134 182, 110 182 C 86 182, 68 174, 66 152 Z',
    penguin: 'M 68 150 C 64 118, 82 100, 110 100 C 138 100, 156 118, 152 150 C 150 172, 134 182, 110 182 C 86 182, 70 172, 68 150 Z',
    bear: 'M 58 154 C 56 124, 80 108, 110 108 C 140 108, 164 124, 162 154 C 160 175, 138 183, 110 183 C 82 183, 60 175, 58 154 Z',
    panda: 'M 58 154 C 56 124, 80 108, 110 108 C 140 108, 164 124, 162 154 C 160 175, 138 183, 110 183 C 82 183, 60 175, 58 154 Z',
    hamster: 'M 60 152 C 58 122, 82 110, 110 110 C 138 110, 162 122, 160 152 C 160 175, 138 184, 110 184 C 82 184, 60 175, 60 152 Z',
  };

  let hindFeet: ReactNode;
  if (s === 'bunny') {
    hindFeet = (
      <g>
        <ellipse cx="76" cy="178" rx="24" ry="8.5" fill={bodyBottom} />
        <ellipse cx="144" cy="178" rx="24" ry="8.5" fill={bodyBottom} />
        <ellipse cx="68" cy="179" rx="12" ry="5" fill={white} />
        <ellipse cx="152" cy="179" rx="12" ry="5" fill={white} />
        {[62, 68, 74, 146, 152, 158].map((x) => (
          <circle key={x} cx={x} cy="178.5" r="1.6" fill={p.earInner} />
        ))}
      </g>
    );
  } else if (s === 'penguin') {
    hindFeet = (
      <g fill="#FFA94D" stroke="#F08A2C" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M 80 176 L 74 186 L 84 183 L 90 188 L 94 182 L 100 186 L 98 176 Z" />
        <path d="M 140 176 L 146 186 L 136 183 L 130 188 L 126 182 L 120 186 L 122 176 Z" />
      </g>
    );
  } else if (s === 'hamster') {
    hindFeet = (
      <g>
        <ellipse cx="80" cy="180" rx="11" ry="6" fill={p.earInner} />
        <ellipse cx="140" cy="180" rx="11" ry="6" fill={p.earInner} />
      </g>
    );
  } else if (s === 'dog') {
    hindFeet = (
      <g>
        <ellipse cx="70" cy="178" rx="17" ry="8" fill={bodyBottom} />
        <ellipse cx="150" cy="178" rx="17" ry="8" fill={bodyBottom} />
        <ellipse cx="68" cy="179" rx="10" ry="5" fill={white} />
        <ellipse cx="152" cy="179" rx="10" ry="5" fill={white} />
      </g>
    );
  } else {
    const footCol = s === 'fox' ? foxDark : s === 'panda' ? pandaDark : bodyBottom;
    hindFeet = (
      <g>
        <ellipse cx="76" cy="176" rx={s === 'bear' || s === 'panda' ? 18 : 15} ry="10" fill={footCol} />
        <ellipse cx="144" cy="176" rx={s === 'bear' || s === 'panda' ? 18 : 15} ry="10" fill={footCol} />
        {s === 'cat' && (
          <>
            <ellipse cx="76" cy="177" rx="9" ry="5.5" fill={bellyFill} opacity="0.75" />
            <ellipse cx="144" cy="177" rx="9" ry="5.5" fill={bellyFill} opacity="0.75" />
          </>
        )}
        {s === 'bear' && (
          <>
            <ellipse cx="74" cy="177" rx="9" ry="5.5" fill={p.belly} />
            <ellipse cx="146" cy="177" rx="9" ry="5.5" fill={p.belly} />
          </>
        )}
      </g>
    );
  }

  let belly: ReactNode = null;
  if (s === 'dog') {
    belly = (
      <path
        d="M 84 116 L 136 116 C 142 132, 140 160, 132 172 C 124 180, 96 180, 88 172 C 80 160, 78 132, 84 116 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'fox') {
    belly = (
      <path
        d="M 92 118 C 100 126, 120 126, 128 118 C 136 134, 134 164, 124 174 C 116 180, 104 180, 96 174 C 86 164, 84 134, 92 118 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'penguin') {
    belly = (
      <path
        d="M 80 150 C 78 124, 92 112, 110 112 C 128 112, 142 124, 140 150 C 140 170, 128 180, 110 180 C 92 180, 80 170, 80 150 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'panda') {
    // Тёмная «жилетка» через плечи
    belly = (
      <path d="M 60 146 C 58 122, 82 108, 110 108 C 138 108, 162 122, 160 146 C 144 136, 76 136, 60 146 Z" fill={pandaDark} />
    );
  } else if (s === 'hamster' || s === 'bear') {
    belly = <ellipse cx="110" cy="154" rx={s === 'hamster' ? 34 : 30} ry="26" fill={url('belly')} />;
  } else {
    belly = (
      <path
        d="M 83 153 C 83 132, 95 121, 110 121 C 125 121, 137 132, 137 153 C 137 169, 125 177, 110 177 C 95 177, 83 169, 83 153 Z"
        fill={url('belly')}
      />
    );
  }

  let frontPaws: ReactNode;
  if (s === 'bunny') {
    frontPaws = (
      <g>
        <ellipse cx="97" cy="168" rx="9" ry="10" fill={url('body')} />
        <ellipse cx="123" cy="168" rx="9" ry="10" fill={url('body')} />
        <ellipse cx="97" cy="174" rx="6" ry="3.5" fill={white} />
        <ellipse cx="123" cy="174" rx="6" ry="3.5" fill={white} />
      </g>
    );
  } else if (s === 'dog') {
    frontPaws = (
      <g>
        <rect x="84" y="160" width="19" height="22" rx="9" fill={url('body')} />
        <rect x="117" y="160" width="19" height="22" rx="9" fill={url('body')} />
        <ellipse cx="93.5" cy="178" rx="8" ry="4.5" fill={white} />
        <ellipse cx="126.5" cy="178" rx="8" ry="4.5" fill={white} />
      </g>
    );
  } else if (s === 'fox') {
    frontPaws = (
      <g>
        <rect x="90" y="142" width="14" height="38" rx="7" fill={url('body')} />
        <rect x="116" y="142" width="14" height="38" rx="7" fill={url('body')} />
        <rect x="90" y="162" width="14" height="18" rx="7" fill={foxDark} />
        <rect x="116" y="162" width="14" height="18" rx="7" fill={foxDark} />
      </g>
    );
  } else if (s === 'penguin') {
    // Крылышки-ласты по бокам, машут когда радуется
    frontPaws = (
      <g>
        <g style={{ transformOrigin: '72px 122px', animation: joyful ? 'pet-ear-l 0.6s ease-in-out infinite' : undefined }}>
          <ellipse cx="66" cy="144" rx="9" ry="26" transform="rotate(20 66 144)" fill={url('body')} />
        </g>
        <g style={{ transformOrigin: '148px 122px', animation: joyful ? 'pet-ear-r 0.6s ease-in-out infinite' : undefined }}>
          <ellipse cx="154" cy="144" rx="9" ry="26" transform="rotate(-20 154 144)" fill={url('body')} />
        </g>
      </g>
    );
  } else if (s === 'hamster') {
    // Крошечные ладошки прижаты к груди
    frontPaws = (
      <g>
        <ellipse cx="98" cy="136" rx="7" ry="6" fill={p.earInner} />
        <ellipse cx="122" cy="136" rx="7" ry="6" fill={p.earInner} />
      </g>
    );
  } else {
    const pawFill = s === 'panda' ? pandaDark : url('body');
    frontPaws = (
      <g>
        <rect x="84" y="144" width="19" height="35" rx="9.5" fill={pawFill} />
        <rect x="117" y="144" width="19" height="35" rx="9.5" fill={pawFill} />
        {s === 'cat' && (
          <>
            <ellipse cx="93.5" cy="175" rx="7" ry="4.5" fill={bellyFill} />
            <ellipse cx="126.5" cy="175" rx="7" ry="4.5" fill={bellyFill} />
            <g stroke={p.accent} strokeWidth="1.4" strokeLinecap="round" opacity="0.6">
              <line x1="91" y1="174" x2="91" y2="178" />
              <line x1="96" y1="174" x2="96" y2="178" />
              <line x1="124" y1="174" x2="124" y2="178" />
              <line x1="129" y1="174" x2="129" y2="178" />
            </g>
          </>
        )}
        {s === 'bear' && (
          <>
            <ellipse cx="93.5" cy="174" rx="6" ry="4" fill={p.accent} opacity="0.55" />
            <ellipse cx="126.5" cy="174" rx="6" ry="4" fill={p.accent} opacity="0.55" />
          </>
        )}
      </g>
    );
  }

  /* ── УШИ ── */
  const earAnim = (side: 'l' | 'r', o: string, dur: string) => ({
    transformOrigin: o,
    animation: `pet-ear-${side} ${dur} ease-in-out infinite`,
  });
  let ears: ReactNode = null;
  if (s === 'cat') {
    ears = (
      <g>
        <g style={earAnim('l', '76px 64px', '4.5s')}>
          <path d="M 64 72 L 58 32 L 94 52 Z" fill={edge} stroke={edge} strokeWidth="6" strokeLinejoin="round" />
          <path d="M 67 66 L 63 39 L 87 53 Z" fill={url('ear')} />
          <path d="M 66 56 L 72 52 M 67 61 L 74 56" stroke={white} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
        </g>
        <g style={earAnim('r', '144px 64px', '5.2s')}>
          <path d="M 156 72 L 162 32 L 126 52 Z" fill={edge} stroke={edge} strokeWidth="6" strokeLinejoin="round" />
          <path d="M 153 66 L 157 39 L 133 53 Z" fill={url('ear')} />
          <path d="M 154 56 L 148 52 M 153 61 L 146 56" stroke={white} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
        </g>
      </g>
    );
  } else if (s === 'fox') {
    ears = (
      <g>
        {[
          { side: 'l' as const, o: '75px 64px', d: '4.2s', m: (x: number) => x },
          { side: 'r' as const, o: '145px 64px', d: '4.8s', m: mirrorX },
        ].map(({ side, o, d, m }) => (
          <g key={side} style={earAnim(side, o, d)}>
            <path d={`M ${m(64)} 72 L ${m(54)} 16 L ${m(98)} 50 Z`} fill={bodyBottom} stroke={bodyBottom} strokeWidth="6" strokeLinejoin="round" />
            <path d={`M ${m(54)} 16 L ${m(57)} 34 L ${m(68)} 27 Z`} fill={foxDark} stroke={foxDark} strokeWidth="6" strokeLinejoin="round" />
            <path d={`M ${m(68)} 66 L ${m(62)} 34 L ${m(90)} 52 Z`} fill="#FFF3E6" />
          </g>
        ))}
      </g>
    );
  } else if (s === 'dog') {
    ears = (
      <g>
        {[
          { side: 'l' as const, o: '74px 66px', d: '3.9s', m: (x: number) => x },
          { side: 'r' as const, o: '146px 66px', d: '4.4s', m: mirrorX },
        ].map(({ side, o, d, m }) => (
          <g key={side} style={earAnim(side, o, d)}>
            <path d={`M ${m(60)} 80 C ${m(42)} 54, ${m(44)} 14, ${m(62)} 12 C ${m(80)} 12, ${m(96)} 40, ${m(98)} 58 Z`} fill={edge} />
            <path d={`M ${m(65)} 72 C ${m(52)} 52, ${m(54)} 24, ${m(64)} 23 C ${m(76)} 23, ${m(86)} 42, ${m(89)} 57 Z`} fill={url('ear')} />
          </g>
        ))}
      </g>
    );
  } else if (s === 'bunny') {
    ears = (
      <g>
        <g style={earAnim('l', '88px 60px', '3.6s')}>
          <path d="M 80 64 C 70 40, 70 4, 86 2 C 102 2, 102 40, 98 64 Z" fill={url('head')} />
          <path d="M 84 58 C 78 40, 78 12, 87 11 C 96 11, 95 40, 93 58 Z" fill={url('ear')} />
        </g>
        <g style={earAnim('r', '132px 60px', '4.1s')}>
          <path d="M 122 62 C 120 34, 132 14, 148 18 C 164 22, 170 44, 162 60 C 158 52, 150 40, 140 42 C 136 48, 138 56, 140 62 Z" fill={url('head')} />
          <path d="M 128 56 C 128 36, 136 25, 147 27 C 157 30, 161 42, 158 50 C 152 42, 144 34, 134 38 C 131 44, 132 50, 133 56 Z" fill={url('ear')} />
        </g>
      </g>
    );
  } else if (s === 'bear' || s === 'panda') {
    const outer = s === 'panda' ? pandaDark : edge;
    const inner = s === 'panda' ? '#4A3F4F' : p.belly;
    ears = (
      <g>
        <g style={earAnim('l', '70px 62px', '4.6s')}>
          <circle cx="68" cy="58" r="17" fill={outer} />
          <circle cx="69" cy="60" r="9" fill={inner} opacity={s === 'panda' ? 0.6 : 1} />
        </g>
        <g style={earAnim('r', '150px 62px', '5.1s')}>
          <circle cx="152" cy="58" r="17" fill={outer} />
          <circle cx="151" cy="60" r="9" fill={inner} opacity={s === 'panda' ? 0.6 : 1} />
        </g>
      </g>
    );
  } else if (s === 'hamster') {
    ears = (
      <g>
        <g style={earAnim('l', '74px 64px', '3.4s')}>
          <circle cx="72" cy="60" r="12" fill={edge} />
          <circle cx="73" cy="61" r="7" fill={url('ear')} />
        </g>
        <g style={earAnim('r', '146px 64px', '3.9s')}>
          <circle cx="148" cy="60" r="12" fill={edge} />
          <circle cx="147" cy="61" r="7" fill={url('ear')} />
        </g>
      </g>
    );
  }

  /* ── ГОЛОВА ── */
  const HEAD: Record<Species, string> = {
    fox: 'M 54 80 C 58 54, 82 44, 110 44 C 138 44, 162 54, 166 80 L 172 92 L 158 96 C 146 106, 126 114, 110 124 C 94 114, 74 106, 62 96 L 48 92 Z',
    dog: 'M 56 86 C 56 58, 80 46, 110 46 C 140 46, 164 58, 164 86 C 166 106, 146 116, 110 116 C 74 116, 54 106, 56 86 Z',
    bunny: 'M 64 92 C 62 66, 84 54, 110 54 C 136 54, 158 66, 156 92 C 158 110, 140 120, 110 120 C 80 120, 62 110, 64 92 Z',
    cat: 'M 60 88 C 60 60, 82 48, 110 48 C 138 48, 160 60, 160 88 C 164 106, 146 118, 110 118 C 74 118, 56 106, 60 88 Z',
    penguin: 'M 64 88 C 64 60, 84 46, 110 46 C 136 46, 156 60, 156 88 C 158 108, 140 120, 110 120 C 80 120, 62 108, 64 88 Z',
    bear: 'M 58 90 C 58 62, 82 50, 110 50 C 138 50, 162 62, 162 90 C 164 110, 146 120, 110 120 C 74 120, 56 110, 58 90 Z',
    panda: 'M 58 90 C 58 62, 82 50, 110 50 C 138 50, 162 62, 162 90 C 164 110, 146 120, 110 120 C 74 120, 56 110, 58 90 Z',
    hamster: 'M 56 94 C 54 66, 82 54, 110 54 C 138 54, 166 66, 164 94 C 168 114, 146 124, 110 124 C 74 124, 52 114, 56 94 Z',
  };

  let faceMarks: ReactNode = null;
  if (s === 'fox') {
    faceMarks = (
      <path
        d="M 50 90 C 66 88, 90 94, 110 104 C 130 94, 154 88, 170 90 L 158 96 C 146 106, 126 114, 110 124 C 94 114, 74 106, 62 96 Z"
        fill={white}
      />
    );
  } else if (s === 'dog') {
    faceMarks = (
      <>
        <path d="M 103 58 Q 110 52 117 58 L 116 88 L 104 88 Z" fill={white} />
        <path
          d="M 58 92 C 66 86, 80 88, 90 94 C 98 90, 104 88, 110 88 C 116 88, 122 90, 130 94 C 140 88, 154 86, 162 92 C 162 108, 144 116, 110 116 C 76 116, 58 108, 58 92 Z"
          fill={white}
        />
        <ellipse cx="110" cy="101" rx="24" ry="15" fill={white} />
        {[97, 100, 120, 123].map((x, i) => (
          <circle key={x} cx={x} cy={i % 3 === 0 ? 100 : 104} r="1.1" fill={p.accent} opacity="0.5" />
        ))}
      </>
    );
  } else if (s === 'cat') {
    faceMarks = (
      <>
        <g stroke={p.accent} strokeWidth="3" strokeLinecap="round" opacity="0.55" fill="none">
          <path d="M 98 64 L 102 54 L 110 62 L 118 54 L 122 64" strokeLinejoin="round" />
          <path d="M 60 84 L 70 86 M 61 92 L 70 92" />
          <path d="M 160 84 L 150 86 M 159 92 L 150 92" />
        </g>
        <ellipse cx="110" cy="99" rx="20" ry="12" fill={url('belly')} opacity="0.92" />
      </>
    );
  } else if (s === 'bunny') {
    faceMarks = (
      <>
        <circle cx="102" cy="102" r="9.5" fill={url('belly')} />
        <circle cx="118" cy="102" r="9.5" fill={url('belly')} />
      </>
    );
  } else if (s === 'penguin') {
    // Белая «маска»-сердечко
    faceMarks = (
      <path
        d="M 110 68 C 100 56, 74 60, 74 84 C 74 104, 94 114, 110 116 C 126 114, 146 104, 146 84 C 146 60, 120 56, 110 68 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'bear') {
    faceMarks = <ellipse cx="110" cy="101" rx="20" ry="14" fill={p.belly} />;
  } else if (s === 'panda') {
    faceMarks = (
      <>
        {eyeXs.map((x, i) => (
          <ellipse
            key={x}
            cx={x}
            cy={eye.y + 2}
            rx="11"
            ry="14"
            transform={`rotate(${i === 0 ? 32 : -32} ${x} ${eye.y + 2})`}
            fill={pandaDark}
          />
        ))}
        <ellipse cx="110" cy="102" rx="16" ry="11" fill="#FFFFFF" />
      </>
    );
  } else if (s === 'hamster') {
    // Пухлые защёчные мешочки
    faceMarks = (
      <>
        <circle cx="78" cy="102" r="18" fill={url('belly')} />
        <circle cx="142" cy="102" r="18" fill={url('belly')} />
        <path d="M 104 56 Q 110 52 116 56 L 113 74 L 107 74 Z" fill={p.accent} opacity="0.35" />
      </>
    );
  }

  /* ── ГЛАЗА ── */
  let eyes: ReactNode;
  if (mood === 'sleep' || joyful) {
    eyes = (
      <g stroke={lineCol} strokeWidth="3" strokeLinecap="round" fill="none">
        {eyeXs.map((x) =>
          mood === 'sleep' ? (
            <path key={x} d={`M ${x - 7} ${eye.y + 1} Q ${x} ${eye.y + 7} ${x + 7} ${eye.y + 1}`} />
          ) : (
            <path key={x} d={`M ${x - 7} ${eye.y + 3} Q ${x} ${eye.y - 5} ${x + 7} ${eye.y + 3}`} />
          )
        )}
      </g>
    );
  } else {
    eyes = (
      <g style={{ transformOrigin: `110px ${eye.y}px`, animation: 'pet-blink 4.8s infinite' }}>
        {eyeXs.map((x, i) => {
          const side = i === 0 ? -1 : 1;
          const y = eye.y;
          switch (eye.kind) {
            case 'cat':
              return (
                <g key={x}>
                  <ellipse cx={x} cy={y} rx="9" ry="10" fill={url('iris')} stroke={dark} strokeWidth="1.6" />
                  <ellipse cx={x} cy={y + 0.5} rx="2.6" ry="7.5" fill={dark} />
                  <circle cx={x - 3} cy={y - 4} r="2.6" fill="#FFFFFF" />
                </g>
              );
            case 'fox':
              return (
                <g key={x} transform={`rotate(${side * 14} ${x} ${y})`}>
                  <ellipse cx={x} cy={y} rx="9.5" ry="6.5" fill={url('iris')} stroke={dark} strokeWidth="1.8" />
                  <circle cx={x} cy={y} r="3.4" fill={dark} />
                  <circle cx={x - 2.5} cy={y - 2.2} r="1.8" fill="#FFFFFF" />
                </g>
              );
            case 'dog':
              return (
                <g key={x}>
                  <circle cx={x} cy={y} r="8.5" fill={dark} />
                  <circle cx={x} cy={y + 1} r="6" fill={url('iris')} />
                  <circle cx={x} cy={y + 1} r="3.2" fill={dark} />
                  <circle cx={x - 2.8} cy={y - 3} r="2.8" fill="#FFFFFF" />
                  <circle cx={x + 2.6} cy={y + 3} r="1.3" fill="#FFFFFF" opacity="0.85" />
                </g>
              );
            case 'panda':
              return (
                <g key={x}>
                  <circle cx={x} cy={y} r="6" fill="#FFFFFF" />
                  <circle cx={x + side * -0.5} cy={y + 0.5} r="4.2" fill={dark} />
                  <circle cx={x - 1.5} cy={y - 1.2} r="1.5" fill="#FFFFFF" />
                </g>
              );
            default:
              return (
                <g key={x}>
                  <circle cx={x} cy={y} r={eye.r} fill={url('iris')} />
                  <circle cx={x - eye.r * 0.35} cy={y - eye.r * 0.35} r={eye.r * 0.36} fill="#FFFFFF" />
                  <circle cx={x + eye.r * 0.35} cy={y + eye.r * 0.35} r={eye.r * 0.18} fill="#FFFFFF" opacity="0.85" />
                </g>
              );
          }
        })}
      </g>
    );
  }

  /* ── НОС И РОТ ── */
  const smallMouth = (y: number, w = 8) => (
    <path
      d={`M ${110 - w} ${y} Q ${110 - w / 2} ${y + 4} 110 ${y} Q ${110 + w / 2} ${y + 4} ${110 + w} ${y}`}
      fill="none"
      stroke="#3A2631"
      strokeWidth="2"
      strokeLinecap="round"
    />
  );
  const openMouth = (y: number, w = 7, h = 9) => (
    <g>
      <path d={`M ${110 - w} ${y} Q 110 ${y + h * 1.6} ${110 + w} ${y} Z`} fill="#6E2D3B" />
      <path d={`M ${110 - w / 2} ${y + h * 0.35} Q 110 ${y + h} ${110 + w / 2} ${y + h * 0.35} Z`} fill="#FF7A93" />
    </g>
  );
  const hungryMouth = (y: number) => <ellipse cx="110" cy={y} rx="4" ry="3" fill="#6E3B49" />;
  const blackNose = (y: number, rx: number, ry: number) => (
    <>
      <ellipse cx="110" cy={y} rx={rx} ry={ry} fill={url('nose')} />
      <ellipse cx={110 - rx * 0.35} cy={y - ry * 0.35} rx={rx * 0.3} ry={ry * 0.25} fill="#FFFFFF" opacity="0.6" />
    </>
  );
  const teeth = (y: number) => (
    <>
      <rect x="106.5" y={y} width="7" height="6.5" rx="1.6" fill="#FFFFFF" stroke="#E7D9DE" strokeWidth="0.8" />
      <line x1="110" y1={y + 0.5} x2="110" y2={y + 6} stroke="#E7D9DE" strokeWidth="0.8" />
    </>
  );

  let snout: ReactNode;
  switch (s) {
    case 'dog':
      snout = (
        <g>
          {blackNose(93, 9, 6.5)}
          <line x1="110" y1="99" x2="110" y2="103" stroke="#3A2631" strokeWidth="2.2" strokeLinecap="round" />
          {joyful ? (
            <g>
              <path d="M 97 103 Q 110 120 123 103 Z" fill="#6E2D3B" />
              <path d="M 104 108 C 104 120, 116 120, 116 108 Z" fill="#FF7A93" />
            </g>
          ) : mood === 'hungry' ? (
            hungryMouth(107)
          ) : (
            smallMouth(102, 10)
          )}
        </g>
      );
      break;
    case 'bunny':
    case 'hamster': {
      const ny = s === 'bunny' ? 96 : 98;
      snout = (
        <g>
          <path d={`M 106 ${ny} L 114 ${ny} L 110 ${ny + 4.5} Z`} fill="#F48FB1" stroke="#F48FB1" strokeWidth="2.4" strokeLinejoin="round" />
          <path d={`M 110 ${ny + 4.5} L 110 ${ny + 7}`} stroke="#3A2631" strokeWidth="1.8" strokeLinecap="round" />
          {mood === 'hungry' ? (
            hungryMouth(ny + 10)
          ) : (
            <>
              {smallMouth(ny + 7, 6)}
              {teeth(ny + 8)}
            </>
          )}
        </g>
      );
      break;
    }
    case 'fox':
      snout = (
        <g>
          {blackNose(107, 6, 4.5)}
          {joyful ? openMouth(112, 7, 7) : mood === 'hungry' ? hungryMouth(115) : smallMouth(112, 6)}
        </g>
      );
      break;
    case 'bear':
    case 'panda':
      snout = (
        <g>
          {blackNose(s === 'bear' ? 95 : 97, 7.5, 5.5)}
          <line x1="110" y1={s === 'bear' ? 100 : 102} x2="110" y2={s === 'bear' ? 103 : 105} stroke="#3A2631" strokeWidth="2" strokeLinecap="round" />
          {joyful
            ? openMouth(s === 'bear' ? 103 : 105, 8, 8)
            : mood === 'hungry'
              ? hungryMouth(s === 'bear' ? 107 : 109)
              : smallMouth(s === 'bear' ? 102.5 : 104.5, 8)}
        </g>
      );
      break;
    case 'penguin':
      snout =
        joyful || mood === 'hungry' ? (
          <g fill="#FFA94D" stroke="#F08A2C" strokeWidth="1.2" strokeLinejoin="round">
            <path d="M 101 94 Q 110 86 119 94 Q 110 97 101 94 Z" />
            <path d="M 102 99 Q 110 98 118 99 Q 110 107 102 99 Z" />
            <ellipse cx="110" cy="97.5" rx="5" ry="1.8" fill="#6E2D3B" stroke="none" />
          </g>
        ) : (
          <g>
            <path d="M 100 95 Q 110 86 120 95 Q 110 104 100 95 Z" fill="#FFA94D" stroke="#F08A2C" strokeWidth="1.2" />
            <path d="M 101 95 L 119 95" stroke="#F08A2C" strokeWidth="1" />
          </g>
        );
      break;
    default:
      snout = (
        <g>
          <path d="M 105.5 93 L 114.5 93 L 110 98 Z" fill="#F48FB1" stroke="#F48FB1" strokeWidth="2.6" strokeLinejoin="round" />
          {joyful ? (
            <g>
              {smallMouth(101, 9)}
              <path d="M 106 103.5 Q 110 112 114 103.5 Z" fill="#FF7A93" />
            </g>
          ) : mood === 'hungry' ? (
            hungryMouth(104)
          ) : (
            smallMouth(101, 8)
          )}
        </g>
      );
  }

  /* ── УСЫ ── */
  let whiskers: ReactNode = null;
  if (s === 'cat') {
    whiskers = (
      <g stroke="#5A424E" strokeWidth="1.6" strokeLinecap="round" opacity="0.5">
        <line x1="46" y1="88" x2="72" y2="94" />
        <line x1="44" y1="98" x2="71" y2="98" />
        <line x1="47" y1="107" x2="72" y2="102" />
        <line x1="174" y1="88" x2="148" y2="94" />
        <line x1="176" y1="98" x2="149" y2="98" />
        <line x1="173" y1="107" x2="148" y2="102" />
      </g>
    );
  } else if (s === 'bunny' || s === 'hamster') {
    const y = s === 'bunny' ? 100 : 102;
    whiskers = (
      <g stroke="#5A424E" strokeWidth="1.3" strokeLinecap="round" opacity="0.4">
        <line x1="80" y1={y} x2="94" y2={y + 1} />
        <line x1="81" y1={y + 6} x2="94" y2={y + 4} />
        <line x1="140" y1={y} x2="126" y2={y + 1} />
        <line x1="139" y1={y + 6} x2="126" y2={y + 4} />
      </g>
    );
  }

  const headTop = s === 'bunny' || s === 'hamster' ? 54 : s === 'bear' || s === 'panda' ? 50 : s === 'fox' ? 44 : 48;

  return (
    <svg
      viewBox="0 0 220 205"
      className={`mx-auto h-52 w-56 select-none overflow-visible transition-transform duration-200 ${
        squish ? 'scale-x-[1.08] scale-y-[0.91]' : 'scale-100'
      }`}
    >
      <defs>
        <clipPath id={g('bodyclip')}>
          <path d={BODY[s]} />
        </clipPath>
        <radialGradient id={g('body')} cx="42%" cy="28%" r="72%">
          <stop offset="0%" stopColor={bodyTop} />
          <stop offset="72%" stopColor={bodyBottom} />
          <stop offset="100%" stopColor={edge} />
        </radialGradient>
        <radialGradient id={g('head')} cx="44%" cy="30%" r="70%">
          <stop offset="0%" stopColor={bodyTop} />
          <stop offset="78%" stopColor={bodyBottom} />
          <stop offset="100%" stopColor={edge} />
        </radialGradient>
        <radialGradient id={g('belly')} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor={bellyFill} />
        </radialGradient>
        <linearGradient id={g('ear')} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={p.earInner} />
          <stop offset="100%" stopColor="#E57A90" />
        </linearGradient>
        <radialGradient id={g('nose')} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#6D4C54" />
          <stop offset="100%" stopColor="#1E1418" />
        </radialGradient>
        <radialGradient id={g('iris')} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor={eye.iris[0]} />
          <stop offset="100%" stopColor={eye.iris[1]} />
        </radialGradient>
        <radialGradient id={g('shadow')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(10, 6, 20, 0.58)" />
          <stop offset="70%" stopColor="rgba(10, 6, 20, 0.22)" />
          <stop offset="100%" stopColor="rgba(10, 6, 20, 0)" />
        </radialGradient>
      </defs>

      <ellipse cx="110" cy="186" rx={s === 'dog' || s === 'bear' || s === 'panda' ? 72 : 64} ry="12" fill={url('shadow')} />

      <g
        style={{
          transformOrigin: tailOrigin[s],
          animation:
            mood === 'sleep'
              ? 'none'
              : joyful
                ? `pet-tail-fast ${s === 'dog' ? '0.45s' : '0.85s'} ease-in-out infinite`
                : 'pet-tail 2.4s ease-in-out infinite',
        }}
      >
        {tail}
      </g>

      <g
        style={{
          transformOrigin: '110px 182px',
          animation:
            mood === 'sleep' ? 'pet-breathe-slow 3.8s ease-in-out infinite' : 'pet-breathe 2.6s ease-in-out infinite',
        }}
      >
        <OutfitBack outfit={outfit} />
        {hindFeet}
        <path d={BODY[s]} fill={url('body')} />
        {belly}

        {s === 'cat' && (
          <g stroke={p.accent} strokeWidth="3" strokeLinecap="round" opacity="0.4" fill="none">
            <path d="M 70 136 Q 76 138 80 144" />
            <path d="M 68 148 Q 74 150 79 156" />
            <path d="M 150 136 Q 144 138 140 144" />
            <path d="M 152 148 Q 146 150 141 156" />
          </g>
        )}

        <OutfitFront outfit={outfit} clip={g('bodyclip')} />

        {dirty && (
          <g clipPath={`url(#${g('bodyclip')})`} opacity="0.55">
            {[[84, 150, 5], [132, 160, 6.5], [100, 128, 4], [126, 134, 3.5], [92, 172, 4.5], [148, 144, 3.5]].map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#7A5A3C" />
            ))}
          </g>
        )}

        {accessory === 'scarf' && (
          <g>
            <path d="M 74 114 Q 110 128 146 114 L 143 126 Q 110 139 77 126 Z" fill="#FF6B8B" />
            <path d="M 124 124 L 132 150 L 118 152 L 114 126 Z" fill="#E85374" />
            {[120, 125, 130].map((x, i) => (
              <line key={x} x1={x} y1={150 - i} x2={x + (i ? 1 : 0)} y2={155 - i} stroke="#FFD58A" strokeWidth="2" strokeLinecap="round" />
            ))}
          </g>
        )}

        {accessory === 'bell' && (
          <g>
            <path d="M 79 116 Q 110 128 141 116" fill="none" stroke="#FF6B8B" strokeWidth="5" strokeLinecap="round" />
            <circle cx="110" cy={s === 'fox' ? 128 : 126} r="7" fill="#FFD58A" stroke="#D99B26" strokeWidth="1.5" />
            <circle cx="108" cy={s === 'fox' ? 126 : 124} r="2" fill="#FFFDF5" />
            <circle cx="110" cy={s === 'fox' ? 130 : 128} r="1.5" fill="#8C5811" />
          </g>
        )}

        {frontPaws}
        {ears}
        <path d={HEAD[s]} fill={url('head')} />
        {faceMarks}
        {eyes}

        {s === 'dog' && mood !== 'sleep' && (
          <g>
            <ellipse cx="87" cy="70" rx="5" ry="2.6" fill={white} />
            <ellipse cx="133" cy="70" rx="5" ry="2.6" fill={white} />
          </g>
        )}

        {accessory === 'glasses' && (
          <g stroke="#3B2B35" strokeWidth="2.4" fill="rgba(255,255,255,0.14)">
            <circle cx={eyeXs[0]} cy={eye.y} r="13" />
            <circle cx={eyeXs[1]} cy={eye.y} r="13" />
            <line x1={eyeXs[0] + 13} y1={eye.y} x2={eyeXs[1] - 13} y2={eye.y} />
          </g>
        )}

        {[blush.x, mirrorX(blush.x)].map((x) => (
          <ellipse key={x} cx={x} cy={blush.y} rx="8" ry="4.5" fill="#FF7A93" opacity={joyful ? 0.65 : 0.36} />
        ))}

        {accessory === 'shades' && (
          <g>
            {eyeXs.map((x) => (
              <rect key={x} x={x - 15} y={eye.y - 10} width="30" height="20" rx="8" fill="#1F1830" />
            ))}
            <line x1={eyeXs[0] + 15} y1={eye.y - 2} x2={eyeXs[1] - 15} y2={eye.y - 2} stroke="#1F1830" strokeWidth="3" />
            {eyeXs.map((x) => (
              <path key={x} d={`M ${x - 9} ${eye.y - 4} L ${x + 3} ${eye.y - 4}`} stroke="rgba(255,255,255,0.4)" strokeWidth="2.2" strokeLinecap="round" />
            ))}
          </g>
        )}

        {accessory === 'flower' && (
          <g transform={`translate(80, ${headTop + 12})`}>
            {[0, 72, 144, 216, 288].map((a) => (
              <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 6} cy={Math.sin((a * Math.PI) / 180) * 6} r="4.5" fill="#FF9EC0" />
            ))}
            <circle r="3.6" fill="#FFD58A" />
          </g>
        )}

        {whiskers}
        {snout}

        {accessory === 'bow' && (
          <g transform={`translate(140, ${headTop + 8}) rotate(18)`}>
            <path d="M 0 0 L -11 -7 C -14 -2, -14 4, -11 7 Z" fill="#FF6B8B" />
            <path d="M 0 0 L 11 -7 C 14 -2, 14 4, 11 7 Z" fill="#FF6B8B" />
            <circle cx="0" cy="0" r="3.5" fill="#FFD58A" />
          </g>
        )}

        {/* Скорлупка на макушке у только что вылупившегося малыша */}
        {stage === 'baby' && !HATS.includes(accessory) && (
          <g transform={`translate(110, ${headTop + 2})`}>
            <path
              d="M -22 4 C -22 -16, 22 -16, 22 4 L 16 -2 L 10 6 L 4 -2 L -2 6 L -8 -2 L -14 6 Z"
              fill="#FFF6EA"
              stroke="#E3CFB4"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="-8" cy="-7" r="2.4" fill={p.swatch} opacity="0.7" />
            <circle cx="7" cy="-9" r="1.8" fill={p.swatch} opacity="0.7" />
          </g>
        )}

        {accessory === 'crown' && (
          <g transform={`translate(110, ${headTop})`}>
            <path
              d="M -14 5 L -16 -9 L -6 -2 L 0 -12 L 6 -2 L 16 -9 L 14 5 Z"
              fill="#FFD58A"
              stroke="#D99B26"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="-4" r="2" fill="#FF6B8B" />
          </g>
        )}

        {HATS.includes(accessory) && accessory !== 'crown' && (
          <g transform={`translate(110, ${headTop + 2})`}>
            <HatArt id={accessory} />
          </g>
        )}

        {/* Запах: пора купаться */}
        {dirty && (
          <g fill="none" stroke="#8FB04A" strokeWidth="2.4" strokeLinecap="round" style={{ animation: 'pet-twinkle 1.6s ease-in-out infinite' }}>
            <path d="M 66 40 q 6 -8 0 -16 q -6 -8 0 -16" />
            <path d="M 154 44 q 6 -8 0 -16 q -6 -8 0 -16" />
            <path d="M 110 22 q 5 -7 0 -14" opacity="0.7" />
          </g>
        )}

        {/* Пена при купании */}
        {foam > 0 &&
          FOAM.slice(0, Math.ceil(foam * FOAM.length)).map(([x, y, r], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r={r} fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1.5" opacity="0.96" />
              <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.28} fill="#E8F7FF" />
            </g>
          ))}
      </g>
    </svg>
  );
}

/* ───────────────────── ЯЙЦО ───────────────────── */
function PetEgg({ coat, progress, shake }: { coat: CoatId; progress: number; shake: boolean }) {
  const uid = useRef(`egg${Math.random().toString(36).slice(2, 9)}`).current;
  const p = COATS[coat];
  const speed = progress > 0.9 ? 0.5 : progress > 0.6 ? 1.1 : 2.4;
  return (
    <svg viewBox="0 0 220 205" className="mx-auto h-52 w-56 select-none overflow-visible">
      <defs>
        <radialGradient id={`${uid}-shell`} cx="38%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#FFF1DE" />
          <stop offset="100%" stopColor="#E3CFB4" />
        </radialGradient>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(255, 213, 138, 0.55)" />
          <stop offset="100%" stopColor="rgba(255, 213, 138, 0)" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="110" rx="92" ry="92" fill={`url(#${uid}-glow)`} opacity={0.4 + progress * 0.6} />
      <ellipse cx="110" cy="186" rx="50" ry="10" fill="rgba(10, 6, 20, 0.45)" />
      {/* Гнёздышко */}
      <path d="M 58 168 Q 110 196 162 168 L 158 182 Q 110 204 62 182 Z" fill="#B98A5A" />
      <g
        style={{
          transformOrigin: '110px 180px',
          animation: `pet-egg-wobble ${shake ? 0.35 : speed}s ease-in-out infinite`,
        }}
      >
        <path
          d="M 110 40 C 146 40, 166 104, 164 136 C 162 166, 140 184, 110 184 C 80 184, 58 166, 56 136 C 54 104, 74 40, 110 40 Z"
          fill={`url(#${uid}-shell)`}
          stroke="#E3CFB4"
          strokeWidth="1.5"
        />
        {/* Пятнышки цвета будущего окраса */}
        <ellipse cx="88" cy="96" rx="9" ry="11" fill={p.swatch} opacity="0.75" />
        <ellipse cx="132" cy="128" rx="12" ry="9" fill={p.swatch} opacity="0.75" />
        <ellipse cx="96" cy="150" rx="7" ry="6" fill={p.swatch} opacity="0.75" />
        <ellipse cx="128" cy="78" rx="5" ry="6" fill={p.swatch} opacity="0.75" />
        <ellipse cx="88" cy="70" rx="7" ry="12" transform="rotate(-20 88 70)" fill="#FFFFFF" opacity="0.7" />
        {/* Трещинки появляются по мере созревания */}
        <g fill="none" stroke="#8C6A4A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {progress > 0.35 && <path d="M 120 52 L 116 62 L 124 70 L 118 80" />}
          {progress > 0.65 && <path d="M 70 112 L 82 108 L 86 118 L 98 114 L 102 122" />}
          {progress > 0.88 && <path d="M 118 80 L 130 86 L 136 98 L 150 100" />}
        </g>
      </g>
    </svg>
  );
}

/* ───────────────────── МИНИ-ИГРЫ ───────────────────── */
type GameKind = 'toy' | 'cups' | 'memory' | 'rain';
const GAMES: { id: GameKind; emoji: string; title: string; hint: string }[] = [
  { id: 'toy', emoji: '🧶', title: 'Поймай игрушку', hint: 'Реакция и комбо' },
  { id: 'cups', emoji: '🥤', title: 'Где вкусняшка?', hint: 'Следи за стаканчиками' },
  { id: 'memory', emoji: '🃏', title: 'Мемори', hint: 'Найди все пары' },
  { id: 'rain', emoji: '🥷', title: 'Ниндзя-вкусняшки', hint: 'Режь свайпом, без бомб' },
];

const gameArea =
  'relative h-[22rem] touch-manipulation overflow-hidden rounded-3xl ring-1 ring-white/20 select-none';
const gameBg =
  'radial-gradient(120% 105% at 50% 0%, rgba(255, 196, 120, 0.22) 0%, rgba(44, 27, 68, 0.95) 64%, rgba(21, 14, 36, 1) 100%)';

function CupsGame({ treat, onDone }: { treat: string; onDone: (s: number) => void }) {
  const [round, setRound] = useState(1);
  const [slots, setSlots] = useState([0, 1, 2]); // slots[cup] = позиция
  const [target, setTarget] = useState(1);
  const [phase, setPhase] = useState<'show' | 'shuffle' | 'pick' | 'reveal'>('show');
  const [picked, setPicked] = useState<number | null>(null);
  const score = useRef(0);
  const alive = useRef(true);

  useEffect(() => () => {
    alive.current = false;
  }, []);

  useEffect(() => {
    setPhase('show');
    setPicked(null);
    setTarget(Math.floor(Math.random() * 3));
    const swaps = 4 + round * 2;
    const ms = Math.max(240, 520 - round * 90);
    const timers: ReturnType<typeof setTimeout>[] = [setTimeout(() => setPhase('shuffle'), 1100)];
    for (let i = 0; i < swaps; i++) {
      timers.push(
        setTimeout(
          () =>
            setSlots((prev) => {
              const a = Math.floor(Math.random() * 3);
              const b = (a + 1 + Math.floor(Math.random() * 2)) % 3;
              const next = [...prev];
              [next[a], next[b]] = [next[b], next[a]];
              return next;
            }),
          1200 + i * ms
        )
      );
    }
    timers.push(setTimeout(() => setPhase('pick'), 1300 + swaps * ms));
    return () => timers.forEach(clearTimeout);
  }, [round]);

  const pick = (cup: number) => {
    if (phase !== 'pick') return;
    setPicked(cup);
    setPhase('reveal');
    if (cup === target) score.current += 6 + round * 2;
    setTimeout(() => {
      if (!alive.current) return;
      if (round >= 3) onDone(score.current);
      else setRound((r) => r + 1);
    }, 1000);
  };

  const title =
    phase === 'show' ? 'Запомни, где вкусняшка!' : phase === 'shuffle' ? 'Следи внимательно…' : phase === 'pick' ? 'Где она?' : picked === target ? 'Угадал! 🎉' : 'Не там 🙈';

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>{title}</span>
        <span>Раунд {round}/3</span>
      </div>
      <div className={gameArea} style={{ background: gameBg }}>
        {[0, 1, 2].map((cup) => {
          const lifted = (phase === 'show' && cup === target) || (phase === 'reveal' && (cup === target || cup === picked));
          return (
            <div
              key={cup}
              onPointerDown={() => pick(cup)}
              style={{ left: `${slots[cup] * 33.3 + 3}%` }}
              className="absolute top-[38%] h-28 w-[28%] transition-all duration-300"
            >
              {cup === target && <div className="absolute inset-x-0 bottom-0 text-center text-4xl">{treat}</div>}
              <div
                style={{ transform: lifted ? 'translateY(-40px)' : 'translateY(0)' }}
                className="absolute inset-x-0 bottom-0 h-24 rounded-t-lg rounded-b-[2rem] bg-gradient-to-b from-coral to-[#C4506A] shadow-lg ring-1 ring-white/20 transition-transform duration-300"
              />
            </div>
          );
        })}
      </div>
    </>
  );
}

function MemoryGame({ onDone }: { onDone: (s: number) => void }) {
  const [cards] = useState(() => {
    const pool = ['🐟', '🦴', '🥕', '🍓', '🧶', '🎾', '🍯', '🧀', '🦋'].sort(() => Math.random() - 0.5).slice(0, 6);
    return [...pool, ...pool].sort(() => Math.random() - 0.5);
  });
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);

  const flip = (i: number) => {
    if (open.length >= 2 || open.includes(i) || done.includes(i)) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length < 2) return;
    setMoves((m) => m + 1);
    const ok = cards[next[0]] === cards[next[1]];
    setTimeout(
      () => {
        if (ok) {
          const nd = [...done, ...next];
          setDone(nd);
          if (nd.length === cards.length) setTimeout(() => onDone(Math.max(6, 30 - Math.max(0, moves + 1 - 6) * 2)), 500);
        }
        setOpen([]);
      },
      ok ? 350 : 800
    );
  };

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>Найди все пары</span>
        <span>Ходов: {moves}</span>
      </div>
      <div className={`${gameArea} grid grid-cols-3 gap-2 p-3`} style={{ background: gameBg }}>
        {cards.map((e, i) => {
          const shown = open.includes(i) || done.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => flip(i)}
              className={`grid place-items-center rounded-2xl text-4xl ring-1 transition active:scale-95 ${
                done.includes(i) ? 'bg-emerald-400/20 ring-emerald-400/40' : shown ? 'bg-white/15 ring-white/30' : 'bg-coral/25 ring-coral/40'
              }`}
            >
              {shown ? e : '❔'}
            </button>
          );
        })}
      </div>
    </>
  );
}

const NINJA_SECONDS = 25;

interface NinjaItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  emoji: string;
  bomb: boolean;
  dead: boolean;
}
interface NinjaHalf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  emoji: string;
  side: -1 | 0 | 1; // 0 — взрыв
  ttl: number;
}

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Fruit Ninja: фрукты летят вверх, режь их свайпом; бомбы нельзя, 3 пропуска — конец */
function RainGame({ good, onDone }: { good: string[]; onDone: (s: number) => void }) {
  const cvs = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const [hud, setHud] = useState({ score: 0, lives: 3, left: NINJA_SECONDS });
  const [note, setNote] = useState('');

  useEffect(() => {
    const canvas = cvs.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const pool = [...good, '🍎', '🍉', '🍓', '🍊', '🍋'];
    const R = 26;
    const G = H * 2.6;
    let items: NinjaItem[] = [];
    let halves: NinjaHalf[] = [];
    let trail: { x: number; y: number; t: number }[] = [];
    let score = 0;
    let lives = 3;
    let stroke = 0;
    let down = false;
    let ended = false;
    let flashT = 0;
    let lastPt = { x: 0, y: 0 };
    const t0 = performance.now();
    let last = t0;
    let lastHud = 0;
    let nextSpawn = t0 + 500;
    let raf = 0;
    let noteTimer: ReturnType<typeof setTimeout> | undefined;

    const syncHud = (now: number) =>
      setHud({
        score: Math.max(0, score),
        lives: Math.max(0, lives),
        left: Math.max(0, Math.ceil(NINJA_SECONDS - (now - t0) / 1000)),
      });

    const finish = () => {
      if (ended) return;
      ended = true;
      setTimeout(() => doneRef.current(Math.max(0, Math.min(30, score))), 350);
    };

    const spawn = () => {
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const bomb = Math.random() < 0.16;
        const x = R * 2 + Math.random() * (W - R * 4);
        const vy = -Math.sqrt(2 * G * H * (0.55 + Math.random() * 0.3));
        const flight = (-2 * vy) / G;
        const vx = (W / 2 + (Math.random() - 0.5) * W * 0.5 - x) / flight;
        items.push({
          x,
          y: H + R,
          vx,
          vy,
          rot: 0,
          vr: (Math.random() - 0.5) * 6,
          emoji: bomb ? '💣' : pool[Math.floor(Math.random() * pool.length)],
          bomb,
          dead: false,
        });
      }
    };

    const say = (text: string) => {
      setNote(text);
      if (noteTimer) clearTimeout(noteTimer);
      noteTimer = setTimeout(() => setNote(''), 700);
    };

    const slice = (it: NinjaItem) => {
      it.dead = true;
      if (it.bomb) {
        score = Math.max(0, score - 3);
        stroke = 0;
        flashT = 1;
        halves.push({ x: it.x, y: it.y, vx: 0, vy: 0, rot: 0, vr: 0, emoji: '💥', side: 0, ttl: 0.45 });
        say('Бум! −3');
        try {
          navigator.vibrate?.(60);
        } catch {
          /* ignore */
        }
      } else {
        stroke++;
        score += stroke >= 3 ? 2 : 1;
        for (const side of [-1, 1] as const) {
          halves.push({
            x: it.x,
            y: it.y,
            vx: it.vx + side * 90,
            vy: it.vy * 0.4 - 60,
            rot: it.rot,
            vr: side * 5,
            emoji: it.emoji,
            side,
            ttl: 2,
          });
        }
        if (stroke >= 3) say(`Комбо ×${stroke}!`);
        try {
          navigator.vibrate?.(8);
        } catch {
          /* ignore */
        }
      }
      syncHud(performance.now());
    };

    const cut = (ax: number, ay: number, bx: number, by: number) => {
      for (const it of items) if (!it.dead && distSeg(it.x, it.y, ax, ay, bx, by) < R + 6) slice(it);
    };

    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      down = true;
      stroke = 0;
      const p = pos(e);
      lastPt = p;
      trail.push({ ...p, t: performance.now() });
      cut(p.x, p.y, p.x, p.y);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const p = pos(e);
      trail.push({ ...p, t: performance.now() });
      cut(lastPt.x, lastPt.y, p.x, p.y);
      lastPt = p;
    };
    const onUp = () => {
      down = false;
      stroke = 0;
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      if (!ended) {
        if (now >= nextSpawn) {
          spawn();
          nextSpawn = now + 650 + Math.random() * 450;
        }
        if ((now - t0) / 1000 >= NINJA_SECONDS || lives <= 0) finish();
      }

      for (const it of items) {
        it.vy += G * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.rot += it.vr * dt;
        if (!it.dead && it.vy > 0 && it.y > H + R + 4) {
          it.dead = true;
          if (!it.bomb && !ended) {
            lives--;
            syncHud(now);
          }
        }
      }
      items = items.filter((i) => !i.dead);
      for (const h of halves) {
        h.vy += G * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.rot += h.vr * dt;
        h.ttl -= dt;
      }
      halves = halves.filter((h) => h.ttl > 0 && h.y < H + 60);
      trail = trail.filter((p) => now - p.t < 200);
      flashT = Math.max(0, flashT - dt * 2.5);
      if (now - lastHud > 250) {
        lastHud = now;
        syncHud(now);
      }

      ctx.clearRect(0, 0, W, H);
      ctx.font = `${R * 1.8}px serif`;
      for (const it of items) {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.rot);
        if (it.bomb) {
          ctx.shadowColor = 'rgba(255,80,80,0.9)';
          ctx.shadowBlur = 14;
        }
        ctx.fillText(it.emoji, 0, 0);
        ctx.restore();
      }
      for (const h of halves) {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rot);
        if (h.side !== 0) {
          ctx.beginPath();
          ctx.rect(h.side < 0 ? -R * 1.1 : 0, -R * 1.1, R * 1.1, R * 2.2);
          ctx.clip();
        } else {
          ctx.scale(1.6, 1.6);
        }
        ctx.globalAlpha = Math.min(1, h.ttl * 2);
        ctx.fillText(h.emoji, 0, 0);
        ctx.restore();
      }
      if (trail.length > 1) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < trail.length; i++) {
          const age = (now - trail[i].t) / 200;
          ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.9 - age)})`;
          ctx.lineWidth = 5 * (1 - age) + 1;
          ctx.beginPath();
          ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
          ctx.lineTo(trail[i].x, trail[i].y);
          ctx.stroke();
        }
      }
      if (flashT > 0) {
        ctx.fillStyle = `rgba(255,60,60,${flashT * 0.35})`;
        ctx.fillRect(0, 0, W, H);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      if (noteTimer) clearTimeout(noteTimer);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, []);

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>🍉 Очки: {hud.score}</span>
        <span>
          {'❤️'.repeat(hud.lives)}
          {'🖤'.repeat(3 - hud.lives)}
        </span>
        <span>{hud.left}с</span>
      </div>
      <div className={gameArea} style={{ background: gameBg }}>
        <canvas ref={cvs} className="absolute inset-0 h-full w-full touch-none" />
        {note && (
          <div className="pointer-events-none absolute inset-x-0 top-3 text-center font-hand text-3xl text-coral">
            {note}
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">
        Режь свайпом, 3 фрукта подряд — комбо. 💣 не трогай, пропустишь 3 — конец
      </p>
    </>
  );
}

/* ───────────────────── КОМНАТЫ ДОМА ───────────────────── */
const Stars = ({ list, op = 0.9 }: { list: number[][]; op?: number }) => (
  <g fill="#FFF6C9" opacity={op}>
    {list.map(([x, y, r], i) => (
      <circle key={i} cx={x} cy={y} r={r} style={{ animation: `pet-twinkle ${2 + (i % 3)}s ease-in-out ${(i % 4) * 0.4}s infinite` }} />
    ))}
  </g>
);

function LivingArt({ night }: { night: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="lv-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#2A2046' : '#6B4777'} />
          <stop offset="1" stopColor={night ? '#1E1636' : '#4A3159'} />
        </linearGradient>
        <linearGradient id="lv-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#4B3350' : '#A06E52'} />
          <stop offset="1" stopColor={night ? '#33223A' : '#6E4733'} />
        </linearGradient>
        <linearGradient id="lv-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#10143A' : '#78C6F5'} />
          <stop offset="1" stopColor={night ? '#2B2F6B' : '#CFEBFF'} />
        </linearGradient>
        <radialGradient id="lv-lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFD58A" stopOpacity={night ? 0.6 : 0.3} />
          <stop offset="1" stopColor="#FFD58A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height="280" fill="url(#lv-wall)" />
      {Array.from({ length: 15 }, (_, i) => (
        <rect key={i} x={i * 24 + 10} y="0" width="6" height="190" fill="#FFFFFF" opacity="0.04" />
      ))}
      <rect y="150" width="360" height="40" fill="#FFFFFF" opacity="0.06" />
      <line x1="0" y1="150" x2="360" y2="150" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="2" />

      {/* пол */}
      <rect y="190" width="360" height="90" fill="url(#lv-floor)" />
      {[204, 222, 242, 264].map((y, i) => (
        <g key={y}>
          <line x1="0" y1={y} x2="360" y2={y} stroke="#000000" strokeOpacity="0.16" />
          {Array.from({ length: 6 }, (_, k) => (
            <line key={k} x1={k * 64 + (i % 2) * 32 + 10} y1={y - 16} x2={k * 64 + (i % 2) * 32 + 10} y2={y} stroke="#000000" strokeOpacity="0.1" />
          ))}
        </g>
      ))}
      <rect y="186" width="360" height="6" fill="#E8D3B8" opacity="0.55" />

      {/* окно */}
      <g transform="translate(250 28)">
        <rect width="84" height="106" rx="6" fill="#EAD9BF" />
        <rect x="6" y="6" width="72" height="94" rx="3" fill="url(#lv-sky)" />
        {night ? (
          <>
            <Stars list={[[20, 22, 1.4], [58, 18, 1.2], [44, 44, 1.5], [24, 70, 1.1], [64, 66, 1.3]]} />
            <path d="M 52 26 a 11 11 0 1 0 12 14 a 9 9 0 1 1 -12 -14 z" fill="#FFF3B8" />
          </>
        ) : (
          <>
            <circle cx="58" cy="26" r="10" fill="#FFE27A" />
            <g fill="#FFFFFF" opacity="0.95">
              <ellipse cx="26" cy="46" rx="14" ry="6" />
              <ellipse cx="36" cy="42" rx="10" ry="6" />
            </g>
          </>
        )}
        <path d="M 42 6 V 100 M 6 52 H 78" stroke="#EAD9BF" strokeWidth="4" />
        <path d="M 0 0 Q 22 44 8 112 L -10 112 L -10 0 Z" fill="#E86A8A" opacity="0.92" />
        <path d="M 84 0 Q 62 44 76 112 L 94 112 L 94 0 Z" fill="#E86A8A" opacity="0.92" />
        <rect x="-6" y="102" width="96" height="7" rx="3" fill="#C9B08A" />
      </g>

      {/* диван под окном */}
      <g>
        <rect x="236" y="146" width="118" height="46" rx="12" fill="#7C5BB5" />
        <rect x="230" y="170" width="130" height="26" rx="10" fill="#8F6FCC" />
        <rect x="224" y="158" width="16" height="40" rx="8" fill="#6A4AA3" />
        <rect x="348" y="158" width="16" height="40" rx="8" fill="#6A4AA3" />
        <rect x="248" y="152" width="30" height="26" rx="8" fill="#FF9EC0" />
        <rect x="316" y="154" width="28" height="24" rx="8" fill="#FFD58A" />
        <rect x="238" y="196" width="8" height="8" rx="2" fill="#4A3159" />
        <rect x="342" y="196" width="8" height="8" rx="2" fill="#4A3159" />
      </g>

      {/* полка с книгами и рамкой */}
      <g transform="translate(116 62)">
        <rect x="0" y="40" width="124" height="6" rx="2" fill="#C9A06E" />
        {[[6, 14, 8, '#FF8FA3'], [15, 8, 7, '#7FD6C2'], [23, 16, 8, '#FFD58A'], [32, 11, 7, '#A594FF']].map(([x, h, w, c], i) => (
          <rect key={i} x={x as number} y={40 - (h as number)} width={w as number} height={h as number} rx="1.5" fill={c as string} />
        ))}
        <rect x="52" y="14" width="26" height="26" rx="3" fill="#FFF3D6" stroke="#C9A06E" strokeWidth="3" />
        <path d="M 56 36 L 64 26 L 70 32 L 74 28 L 74 36 Z" fill="#7FD6C2" />
        <circle cx="68" cy="22" r="3" fill="#FFD58A" />
        <rect x="92" y="28" width="16" height="12" rx="3" fill="#E58F6B" />
        <path d="M 100 28 Q 92 14 98 8 M 100 28 Q 108 14 104 6 M 100 28 Q 100 12 100 4" stroke="#6BBF6B" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>

      {/* торшер */}
      <circle cx="40" cy="118" r="56" fill="url(#lv-lamp)" />
      <g>
        <rect x="38.5" y="124" width="3" height="62" fill="#C9A06E" />
        <ellipse cx="40" cy="188" rx="13" ry="3.5" fill="#6E4733" />
        <path d="M 24 124 L 56 124 L 50 100 L 30 100 Z" fill="#FFE2A8" />
      </g>

      {/* ковёр */}
      <ellipse cx="180" cy="252" rx="132" ry="21" fill="#C94F6E" opacity="0.55" />
      <ellipse cx="180" cy="252" rx="104" ry="15" fill="none" stroke="#FFD58A" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="6 5" />
    </>
  );
}

function KitchenArt({ night, full }: { night: boolean; full: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="kt-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7E8CE" />
          <stop offset="1" stopColor="#E8D2AA" />
        </linearGradient>
        <pattern id="kt-tile" width="30" height="30" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="28" height="28" rx="3" fill="#FFF8EA" stroke="#E4D0A8" />
        </pattern>
        <pattern id="kt-floor" width="40" height="28" patternUnits="userSpaceOnUse">
          <rect width="20" height="14" fill="#F8EBD2" />
          <rect x="20" y="14" width="20" height="14" fill="#F8EBD2" />
          <rect x="20" width="20" height="14" fill="#E2C9A0" />
          <rect y="14" width="20" height="14" fill="#E2C9A0" />
        </pattern>
        <radialGradient id="kt-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFE9A8" stopOpacity="0.7" />
          <stop offset="1" stopColor="#FFE9A8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height="280" fill="url(#kt-wall)" />
      <rect y="98" width="360" height="62" fill="url(#kt-tile)" />
      <rect y="204" width="360" height="76" fill="url(#kt-floor)" />

      {/* верхние шкафчики */}
      {[14, 60, 106].map((x, i) => (
        <g key={x}>
          <rect x={x} y="22" width="42" height="62" rx="4" fill="#8CC7B0" stroke="#6BA692" strokeWidth="1.5" />
          <rect x={x + 4} y="26" width="34" height="54" rx="2" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" />
          <circle cx={x + (i === 1 ? 36 : 36)} cy="58" r="2.6" fill="#FFF8EA" />
        </g>
      ))}
      <rect x="10" y="84" width="142" height="5" rx="2" fill="#6BA692" />

      {/* окно */}
      <g transform="translate(168 30)">
        <rect width="62" height="68" rx="5" fill="#FFFFFF" stroke="#D9C7A2" strokeWidth="2" />
        <rect x="5" y="5" width="52" height="58" rx="2" fill={night ? '#20245A' : '#A9DEFA'} />
        {night ? <Stars list={[[16, 18, 1.3], [40, 14, 1.2], [30, 36, 1.4]]} /> : <circle cx="42" cy="20" r="7" fill="#FFE27A" />}
        <path d="M 31 5 V 63 M 5 34 H 57" stroke="#FFFFFF" strokeWidth="3" />
        <rect x="-4" y="66" width="70" height="5" rx="2" fill="#C9A06E" />
        <rect x="6" y="56" width="12" height="10" rx="2" fill="#E58F6B" />
        <path d="M 12 56 Q 6 44 10 38 M 12 56 Q 18 44 16 36" stroke="#6BBF6B" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>

      {/* лампа */}
      <line x1="198" y1="0" x2="198" y2="14" stroke="#8A6F4A" strokeWidth="2" />
      <path d="M 184 28 Q 198 8 212 28 Z" fill="#E58F6B" />
      <circle cx="198" cy="40" r="46" fill="url(#kt-glow)" opacity={night ? 1 : 0.45} />

      {/* столешница, шкафы, плита */}
      <rect x="0" y="150" width="252" height="10" rx="2" fill="#C99B6B" />
      <rect x="0" y="160" width="252" height="46" fill="#8CC7B0" />
      {[0, 63, 126, 189].map((x) => (
        <g key={x}>
          <rect x={x + 4} y="165" width="55" height="36" rx="3" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" />
          <circle cx={x + 52} cy="183" r="2.4" fill="#FFF8EA" />
        </g>
      ))}
      <g>
        <rect x="150" y="120" width="40" height="30" rx="5" fill="#B7B7C7" stroke="#8E8EA3" strokeWidth="2" />
        <rect x="146" y="116" width="48" height="6" rx="3" fill="#8E8EA3" />
        <g fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.75">
          <path d="M 160 108 q 5 -6 0 -12" style={{ animation: 'pet-twinkle 1.8s ease-in-out infinite' }} />
          <path d="M 172 108 q 5 -6 0 -12" style={{ animation: 'pet-twinkle 1.8s ease-in-out .5s infinite' }} />
        </g>
      </g>
      <g>
        <rect x="20" y="132" width="26" height="18" rx="3" fill="#FFD58A" />
        <rect x="22" y="126" width="22" height="6" rx="2" fill="#E5A82A" />
        <rect x="54" y="128" width="22" height="22" rx="3" fill="#FF9EC0" />
        <rect x="56" y="122" width="18" height="6" rx="2" fill="#E5629A" />
      </g>

      {/* холодильник */}
      <g>
        <rect x="262" y="30" width="82" height="176" rx="9" fill="#D3ECF5" stroke="#A0C9D8" strokeWidth="2" />
        <line x1="262" y1="94" x2="344" y2="94" stroke="#A0C9D8" strokeWidth="2" />
        <rect x="270" y="48" width="5" height="30" rx="2.5" fill="#8EB6C6" />
        <rect x="270" y="108" width="5" height="40" rx="2.5" fill="#8EB6C6" />
        <rect x="288" y="44" width="16" height="16" rx="2" fill="#FFFFFF" />
        <path d="M 291 56 l 4 -6 l 4 4 l 3 -3 l 0 5 z" fill="#7FD6C2" />
        <circle cx="318" cy="52" r="5" fill="#FF8FA3" />
        <rect x="302" y="68" width="18" height="6" rx="2" fill="#FFD58A" />
        <circle cx="296" cy="72" r="4" fill="#A594FF" />
      </g>

      {/* мисочки */}
      <g transform="translate(60 262)">
        <ellipse cx="0" cy="4" rx="26" ry="7" fill="#000000" opacity="0.18" />
        <path d="M -24 -2 Q 0 18 24 -2 L 20 -10 L -20 -10 Z" fill="#FF8FA3" stroke="#E5629A" strokeWidth="2" />
        <ellipse cx="0" cy="-10" rx="20" ry="5" fill="#C9456E" />
        {full && <path d="M -15 -10 Q -8 -22 0 -20 Q 8 -22 15 -10 Z" fill="#C98A52" />}
      </g>
      <g transform="translate(112 264)">
        <ellipse cx="0" cy="3" rx="20" ry="6" fill="#000000" opacity="0.18" />
        <path d="M -18 -2 Q 0 14 18 -2 L 15 -9 L -15 -9 Z" fill="#7FB8FF" stroke="#4F8BE0" strokeWidth="2" />
        <ellipse cx="0" cy="-9" rx="15" ry="4" fill="#AEE0FF" />
      </g>
      {night && <rect width="360" height="280" fill="#0B0620" opacity="0.22" />}
    </>
  );
}

function BathArt({ night, loo }: { night: boolean; loo: 'tray' | 'pad' | 'toilet' }) {
  return (
    <>
      <defs>
        <pattern id="bt-tile" width="26" height="26" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="24" height="24" rx="3" fill="#D9F1F5" stroke="#B3DCE4" />
        </pattern>
        <pattern id="bt-floor" width="40" height="28" patternUnits="userSpaceOnUse">
          <rect width="20" height="14" fill="#EAF6F8" />
          <rect x="20" y="14" width="20" height="14" fill="#EAF6F8" />
          <rect x="20" width="20" height="14" fill="#CFE6EC" />
          <rect y="14" width="20" height="14" fill="#CFE6EC" />
        </pattern>
        <linearGradient id="bt-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B7EBFA" />
          <stop offset="1" stopColor="#7BCDE6" />
        </linearGradient>
      </defs>
      <rect width="360" height="280" fill="url(#bt-tile)" />
      <rect y="82" width="360" height="10" fill="#7CC8D6" />
      <rect y="206" width="360" height="74" fill="url(#bt-floor)" />
      <rect y="202" width="360" height="6" fill="#FFFFFF" opacity="0.7" />

      {/* матовое окошко */}
      <g transform="translate(150 22)">
        <rect width="62" height="52" rx="4" fill="#FFFFFF" stroke="#B3DCE4" strokeWidth="2" />
        <rect x="4" y="4" width="54" height="44" rx="2" fill={night ? '#6C86C9' : '#CBEFFF'} opacity="0.9" />
        <path d="M 31 4 V 48 M 4 26 H 58" stroke="#FFFFFF" strokeWidth="2.5" />
      </g>

      {/* полотенца */}
      <g>
        <line x1="14" y1="40" x2="104" y2="40" stroke="#B88A55" strokeWidth="3" strokeLinecap="round" />
        <rect x="24" y="40" width="28" height="40" rx="3" fill="#FF9EC0" />
        <rect x="24" y="68" width="28" height="4" fill="#FFFFFF" opacity="0.7" />
        <rect x="60" y="40" width="28" height="36" rx="3" fill="#FFD58A" />
        <rect x="60" y="64" width="28" height="4" fill="#FFFFFF" opacity="0.7" />
      </g>

      {/* зеркало и раковина */}
      <g>
        <ellipse cx="288" cy="72" rx="30" ry="38" fill="#EAFAFF" stroke="#C9A24E" strokeWidth="4" />
        <path d="M 274 58 L 286 44 M 278 70 L 296 50" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
        <rect x="244" y="132" width="84" height="74" rx="6" fill="#FFFFFF" stroke="#D2E5EA" strokeWidth="2" />
        <path d="M 286 138 V 204 M 244 168 H 328" stroke="#D2E5EA" strokeWidth="2" />
        <rect x="240" y="124" width="92" height="14" rx="7" fill="#F4FBFD" stroke="#D2E5EA" strokeWidth="2" />
        <path d="M 286 124 V 112 Q 286 104 296 104" fill="none" stroke="#9DB6C0" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* ванна */}
      <g>
        <path d="M 30 118 V 140 M 22 118 H 40" stroke="#9DB6C0" strokeWidth="4" strokeLinecap="round" fill="none" />
        <rect x="6" y="146" width="140" height="58" rx="16" fill="#FFFFFF" stroke="#CFE3E8" strokeWidth="2.5" />
        <rect x="14" y="152" width="124" height="18" rx="8" fill="url(#bt-water)" />
        {[[28, 156, 5], [44, 160, 3.5], [62, 156, 4.5], [88, 159, 3], [112, 156, 5], [126, 160, 3.5]].map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1" />
        ))}
        <circle cx="22" cy="206" r="5" fill="#CFE3E8" />
        <circle cx="130" cy="206" r="5" fill="#CFE3E8" />
        <text x="96" y="156" fontSize="22">🐥</text>
      </g>

      {/* коврик */}
      <ellipse cx="180" cy="258" rx="76" ry="13" fill="#FFB5C8" opacity="0.85" />
      <ellipse cx="180" cy="258" rx="58" ry="9" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeDasharray="5 4" />

      {/* туалет питомца */}
      <g transform="translate(300 250)">
        {loo === 'tray' && (
          <g>
            <rect x="-34" y="-4" width="68" height="20" rx="7" fill="#6EC6C0" stroke="#4FA6A0" strokeWidth="2" />
            <rect x="-28" y="-9" width="56" height="10" rx="5" fill="#EAD9B0" />
            {[[-16, -5], [-4, -6], [10, -4], [20, -6]].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="#C9B07A" />
            ))}
          </g>
        )}
        {loo === 'pad' && (
          <g>
            <path d="M -36 8 L -26 -10 L 36 -10 L 28 8 Z" fill="#FFFFFF" stroke="#9FC7D6" strokeWidth="2" />
            <path d="M -24 4 L -17 -6 L 28 -6 L 22 4 Z" fill="none" stroke="#BFD9E4" strokeDasharray="4 3" />
            <circle cx="0" cy="-1" r="3" fill="#BFD9E4" />
            <circle cx="-6" cy="-5" r="1.6" fill="#BFD9E4" />
            <circle cx="6" cy="-5" r="1.6" fill="#BFD9E4" />
          </g>
        )}
        {loo === 'toilet' && (
          <g>
            <rect x="-16" y="-44" width="32" height="26" rx="5" fill="#FFFFFF" stroke="#CFE3E8" strokeWidth="2" />
            <rect x="-6" y="-48" width="12" height="5" rx="2" fill="#9DB6C0" />
            <ellipse cx="0" cy="-12" rx="25" ry="9" fill="#F4FBFD" stroke="#CFE3E8" strokeWidth="2" />
            <path d="M -22 -10 Q -20 12 0 14 Q 20 12 22 -10 Z" fill="#FFFFFF" stroke="#CFE3E8" strokeWidth="2" />
          </g>
        )}
      </g>
      {night && <rect width="360" height="280" fill="#0B0620" opacity="0.18" />}
    </>
  );
}

function BedroomArt({ sleeping }: { sleeping: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="bd-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3B2C6E" />
          <stop offset="1" stopColor="#261B4D" />
        </linearGradient>
        <linearGradient id="bd-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4A3873" />
          <stop offset="1" stopColor="#2C2150" />
        </linearGradient>
        <radialGradient id="bd-lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFD58A" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFD58A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="bd-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#DCE6FF" stopOpacity="0.35" />
          <stop offset="1" stopColor="#DCE6FF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="360" height="280" fill="url(#bd-wall)" />
      {/* звёздные обои */}
      <Stars
        list={[[20, 20, 1.3], [60, 54, 1.1], [100, 24, 1.4], [300, 20, 1.2], [330, 58, 1.1], [260, 34, 1.5], [20, 110, 1.1], [92, 120, 1.2], [236, 120, 1.1]]}
        op={0.45}
      />
      <rect y="190" width="360" height="90" fill="url(#bd-floor)" />
      <rect y="186" width="360" height="6" fill="#6B55A0" opacity="0.7" />

      {/* гирлянда со звёздами */}
      <path d="M 0 14 Q 90 38 180 14 T 360 14" fill="none" stroke="#FFD58A" strokeOpacity="0.5" strokeWidth="1.5" />
      {[30, 90, 150, 210, 270, 330].map((x, i) => (
        <path
          key={x}
          transform={`translate(${x} ${i % 2 ? 24 : 30})`}
          d="M 0 -6 l 2 4 l 4.5 .6 l -3.2 3 l .8 4.4 l -4.1 -2.2 l -4.1 2.2 l .8 -4.4 l -3.2 -3 l 4.5 -.6 z"
          fill="#FFD58A"
          style={{ animation: `pet-twinkle ${2 + (i % 3)}s ease-in-out ${i * 0.3}s infinite` }}
        />
      ))}

      {/* окно с луной */}
      <g transform="translate(138 44)">
        <rect width="84" height="92" rx="40" ry="14" fill="#E6D9FF" />
        <rect x="6" y="6" width="72" height="80" rx="36" ry="10" fill="#141848" />
        <Stars list={[[20, 26, 1.4], [58, 20, 1.2], [30, 56, 1.1], [62, 52, 1.5], [44, 34, 1]]} />
        <path d="M 46 22 a 14 14 0 1 0 16 18 a 11 11 0 1 1 -16 -18 z" fill="#FFF3B8" />
        <path d="M 42 6 V 86 M 6 48 H 78" stroke="#E6D9FF" strokeWidth="3.5" />
        <path d="M -4 0 Q 14 40 4 100 L -14 100 L -14 0 Z" fill="#8F7BD6" opacity="0.9" />
        <path d="M 88 0 Q 70 40 80 100 L 98 100 L 98 0 Z" fill="#8F7BD6" opacity="0.9" />
      </g>

      {/* тумбочка с ночником */}
      <circle cx="44" cy="136" r="48" fill="url(#bd-lamp)" opacity={sleeping ? 0.75 : 0.45} />
      <g>
        <rect x="18" y="156" width="52" height="48" rx="5" fill="#8C6BC4" stroke="#6E50A8" strokeWidth="2" />
        <line x1="18" y1="180" x2="70" y2="180" stroke="#6E50A8" strokeWidth="2" />
        <circle cx="44" cy="168" r="2.4" fill="#FFD58A" />
        <circle cx="44" cy="192" r="2.4" fill="#FFD58A" />
        <rect x="42" y="140" width="4" height="16" fill="#C9A06E" />
        <path d="M 28 140 L 60 140 L 54 120 L 34 120 Z" fill="#FFE2A8" />
      </g>

      {/* кровать */}
      <g>
        <rect x="250" y="96" width="98" height="92" rx="12" fill="#7A5AA8" />
        <rect x="244" y="150" width="112" height="38" rx="12" fill="#CDBDF3" />
        <ellipse cx="278" cy="150" rx="26" ry="10" fill="#FFFFFF" />
        <rect x="244" y="162" width="112" height="28" rx="9" fill="#FF9EC0" />
        {[258, 278, 298, 318, 338].map((x) => (
          <line key={x} x1={x} y1="164" x2={x} y2="188" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="3" />
        ))}
        <rect x="248" y="188" width="8" height="14" rx="2" fill="#5A4090" />
        <rect x="346" y="188" width="8" height="14" rx="2" fill="#5A4090" />
      </g>

      {/* ящик с игрушками */}
      <g transform="translate(92 168)">
        <rect width="46" height="34" rx="5" fill="#FFB86B" stroke="#E5953A" strokeWidth="2" />
        <rect y="8" width="46" height="5" fill="#E5953A" opacity="0.7" />
        <circle cx="12" cy="-4" r="8" fill="#FF8FA3" />
        <circle cx="30" cy="-6" r="7" fill="#7FD6C2" />
        <path d="M 38 -2 l 3 -8 l 3 8 z" fill="#FFD58A" />
      </g>

      {/* корзинка для питомца */}
      <ellipse cx="180" cy="252" rx="98" ry="22" fill="#6E50A8" />
      <ellipse cx="180" cy="250" rx="82" ry="16" fill="#A68FE0" />
      <ellipse cx="180" cy="249" rx="62" ry="11" fill="#C6B6F0" />
      {sleeping && (
        <>
          <path d="M 150 44 L 118 190 L 252 190 L 222 44 Z" fill="url(#bd-beam)" />
          <rect width="360" height="280" fill="#080420" opacity="0.4" />
        </>
      )}
    </>
  );
}

/** Комната: фон-иллюстрация + предметы + «сюрпризы» */
function RoomScene({
  room,
  level,
  night,
  sleeping,
  full,
  loo,
  mess,
  puddle,
  onClean,
  onPuddle,
}: {
  room: RoomId;
  level: number;
  night: boolean;
  sleeping: boolean;
  full: boolean;
  loo: 'tray' | 'pad' | 'toilet';
  mess: number;
  puddle: boolean;
  onClean: () => void;
  onPuddle: () => void;
}) {
  return (
    <>
      <div key={room} className="pointer-events-none absolute inset-0" style={{ animation: 'pet-fade 0.45s ease-out' }}>
        <svg viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
          {room === 'living' && <LivingArt night={night} />}
          {room === 'kitchen' && <KitchenArt night={night} full={full} />}
          {room === 'bath' && <BathArt night={night} loo={loo} />}
          {room === 'bedroom' && <BedroomArt sleeping={sleeping} />}
        </svg>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/30 to-transparent" />

      {room === 'living' &&
        ROOM_ITEMS.filter((it) => level >= it.level).map((it) => (
          <span
            key={it.level}
            style={it.anim ? { animation: it.anim } : undefined}
            className={`pointer-events-none absolute opacity-90 drop-shadow ${it.cls}`}
          >
            {it.text ?? it.emoji}
          </span>
        ))}

      {room === 'bath' && mess > 0 && (
        <div className="absolute right-[6%] bottom-[3.4rem] z-[5] flex gap-0.5">
          {Array.from({ length: mess }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClean();
              }}
              style={{ animation: 'walk-float 1.8s ease-in-out infinite', animationDelay: `${i * 0.25}s` }}
              className="pointer-events-auto text-2xl drop-shadow active:scale-75"
              title="Убрать"
            >
              💩
            </button>
          ))}
        </div>
      )}
      {room === 'bath' && mess > 0 && (
        <span className="pointer-events-none absolute right-2 bottom-1 z-[5] rounded-full bg-black/45 px-2 py-0.5 text-[10px] text-lilac/90">
          🧹 нажми на кучку, чтобы убрать
        </span>
      )}

      {puddle && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPuddle();
          }}
          className="absolute bottom-3 left-[14%] z-[5] flex items-center gap-1 rounded-full bg-sky-300/25 px-2.5 py-1 text-[11px] font-medium text-sky-100 ring-1 ring-sky-200/50 active:scale-90"
        >
          <span className="text-lg">💦</span>
          <span>Лужица! Убрать</span>
        </button>
      )}
    </>
  );
}

/* ───────────────────── ЛОКАЦИИ ДЛЯ ПРОГУЛОК ───────────────────── */
/** Слой, который бесконечно едет влево: контент рисуется в ширину 360 и дублируется */
function Scroll({ dur, children }: { dur: number; children: ReactNode }) {
  return (
    <g style={{ animation: `walk-scroll ${dur}s linear infinite` }}>
      {children}
      <g transform="translate(360 0)">{children}</g>
    </g>
  );
}

const SKY: Record<Tod, [string, string]> = {
  day: ['#63BBF2', '#D8F1FF'],
  dusk: ['#5B3F94', '#FFA880'],
  night: ['#080B2A', '#2A2F6E'],
};
const STARS_WALK = [[30, 20, 1.4], [74, 46, 1.1], [120, 16, 1.5], [168, 38, 1.2], [214, 14, 1.4], [262, 44, 1.2], [310, 22, 1.5], [344, 60, 1.1], [52, 84, 1.1], [196, 76, 1.2]];

function SkyArt({ id, tod, winter }: { id: string; tod: Tod; winter?: boolean }) {
  const [a, b] = SKY[tod];
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={winter && tod === 'day' ? '#9ACFF2' : a} />
          <stop offset="1" stopColor={winter && tod === 'day' ? '#EAF6FF' : b} />
        </linearGradient>
      </defs>
      <rect width="360" height="280" fill={`url(#${id}-sky)`} />
      {tod === 'night' && <Stars list={STARS_WALK} />}
      {tod === 'night' ? (
        <path d="M 296 40 a 16 16 0 1 0 18 22 a 13 13 0 1 1 -18 -22 z" fill="#FFF3B8" />
      ) : (
        <>
          <circle cx="300" cy={tod === 'dusk' ? 118 : 46} r={tod === 'dusk' ? 26 : 20} fill={tod === 'dusk' ? '#FFB36B' : '#FFE27A'} opacity="0.35" />
          <circle cx="300" cy={tod === 'dusk' ? 118 : 46} r={tod === 'dusk' ? 17 : 13} fill={tod === 'dusk' ? '#FF9150' : '#FFE27A'} />
        </>
      )}
      <Scroll dur={90}>
        <g fill="#FFFFFF" opacity={tod === 'night' ? 0.16 : tod === 'dusk' ? 0.45 : 0.9}>
          <ellipse cx="60" cy="52" rx="26" ry="9" />
          <ellipse cx="78" cy="46" rx="16" ry="9" />
          <ellipse cx="200" cy="82" rx="30" ry="10" />
          <ellipse cx="222" cy="75" rx="18" ry="9" />
          <ellipse cx="316" cy="60" rx="22" ry="8" />
        </g>
      </Scroll>
    </>
  );
}

function Tree({ x, y, r, dark }: { x: number; y: number; r: number; dark: boolean }) {
  const c = dark ? '#245B3A' : '#4FAE5C';
  const c2 = dark ? '#2C6B45' : '#66C474';
  return (
    <g>
      <rect x={x - 4} y={y} width="8" height={44} rx="2" fill="#7A5236" />
      <circle cx={x} cy={y - 6} r={r} fill={c} />
      <circle cx={x - r * 0.6} cy={y + 6} r={r * 0.62} fill={c} />
      <circle cx={x + r * 0.6} cy={y + 4} r={r * 0.66} fill={c2} />
    </g>
  );
}

function Pine({ x, y, s, snow, dark }: { x: number; y: number; s: number; snow?: boolean; dark?: boolean }) {
  const c = dark ? '#1C4A3B' : '#2F7A55';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-4" y="40" width="8" height="18" fill="#6B4A32" />
      <path d="M 0 -40 L 22 -6 L 8 -6 L 28 24 L -28 24 L -8 -6 L -22 -6 Z" fill={c} />
      <path d="M 0 -4 L 30 40 L -30 40 Z" fill={c} opacity="0.95" />
      {snow && (
        <g fill="#FFFFFF">
          <path d="M 0 -40 L 8 -28 Q 0 -24 -8 -28 Z" />
          <path d="M -12 -2 Q 0 4 12 -2 L 22 -6 L 8 -6 L 0 -14 L -8 -6 L -22 -6 Z" opacity="0.95" />
          <path d="M -22 30 Q 0 38 22 30 L 30 40 L -30 40 Z" opacity="0.95" />
        </g>
      )}
    </g>
  );
}

function ParkArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  return (
    <>
      <Scroll dur={70}>
        <path d="M 0 176 Q 60 134 120 170 T 240 164 T 360 176 L 360 232 L 0 232 Z" fill={night ? '#1E3B4A' : tod === 'dusk' ? '#6EA06E' : '#8ED38E'} />
      </Scroll>
      <Scroll dur={34}>
        {[44, 134, 226, 312].map((x, i) => (
          <Tree key={x} x={x} y={166 - (i % 2) * 4} r={26 - (i % 2) * 4} dark={night} />
        ))}
        {[90, 270].map((x) => (
          <g key={x}>
            <rect x={x - 1.5} y="152" width="3" height="58" fill="#4B4B5E" />
            <circle cx={x} cy="150" r="7" fill="#FFE9A8" />
            {night && <circle cx={x} cy="150" r="22" fill="#FFE9A8" opacity="0.25" />}
          </g>
        ))}
        <g>
          <rect x="172" y="190" width="40" height="5" rx="2" fill="#B8864F" />
          <rect x="172" y="180" width="40" height="4" rx="2" fill="#B8864F" />
          <rect x="176" y="195" width="3" height="14" fill="#6B4A32" />
          <rect x="205" y="195" width="3" height="14" fill="#6B4A32" />
        </g>
      </Scroll>
      <rect y="206" width="360" height="74" fill={night ? '#264B33' : tod === 'dusk' ? '#5E9A5C' : '#6CC46C'} />
      <rect y="230" width="360" height="34" fill={night ? '#4A4560' : '#E8D3A8'} />
      <rect y="230" width="360" height="3" fill="#000000" opacity="0.1" />
      <Scroll dur={9}>
        {[[30, 216, '#FF8FA3'], [86, 270, '#FFD58A'], [150, 214, '#FFFFFF'], [210, 272, '#FF8FA3'], [270, 218, '#FFD58A'], [326, 270, '#FFFFFF']].map(([x, y, c]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x as number} cy={y as number} r="4" fill={c as string} />
            <circle cx={x as number} cy={y as number} r="1.6" fill="#FFE27A" />
          </g>
        ))}
        {[56, 128, 204, 288].map((x) => (
          <ellipse key={x} cx={x} cy="262" rx="5" ry="2.4" fill="#BFA77A" />
        ))}
      </Scroll>
    </>
  );
}

function BeachArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  const wavePath = (y: number) => `M 0 ${y} q 30 -8 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0`;
  return (
    <>
      <defs>
        <linearGradient id="bc-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#16336B' : '#43C0E0'} />
          <stop offset="1" stopColor={night ? '#0E2250' : '#1F8FC0'} />
        </linearGradient>
      </defs>
      <rect y="146" width="360" height="66" fill="url(#bc-sea)" />
      <g transform="translate(250 140)" style={{ animation: 'walk-float 3.4s ease-in-out infinite' }}>
        <path d="M -14 6 L 14 6 L 9 14 L -9 14 Z" fill="#B8864F" />
        <path d="M 0 -18 L 0 6 L 12 6 Z" fill="#FFFFFF" />
        <line x1="0" y1="-20" x2="0" y2="6" stroke="#6B4A32" strokeWidth="1.5" />
      </g>
      {[158, 172, 188].map((y, i) => (
        <g key={y} style={{ animation: `walk-wave ${3 + i}s ease-in-out infinite` }}>
          <path d={wavePath(y)} fill="none" stroke="#FFFFFF" strokeWidth="2" opacity={0.55 - i * 0.1} />
        </g>
      ))}
      {night && <circle cx="300" cy="175" r="26" fill="#FFF3B8" opacity="0.12" />}
      <rect y="206" width="360" height="74" fill={night ? '#6E5F4E' : tod === 'dusk' ? '#E0B380' : '#F6DDA3'} />
      <Scroll dur={6}>
        <path d="M 0 206 q 30 -10 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 L 360 214 L 0 214 Z" fill="#FFFFFF" opacity="0.65" />
      </Scroll>
      <Scroll dur={34}>
        <g>
          <line x1="70" y1="150" x2="70" y2="214" stroke="#6B4A32" strokeWidth="3" />
          <path d="M 34 152 Q 70 108 106 152 Z" fill="#FF5A5F" />
          <path d="M 52 140 Q 58 150 52 152 L 70 152 Q 64 148 70 130 Z M 88 140 Q 82 150 88 152 L 70 152 Q 76 148 70 130 Z" fill="#FFFFFF" opacity="0.9" />
        </g>
        <g transform="translate(176 190)">
          <rect x="-24" y="4" width="48" height="20" fill="#E8C98A" />
          <rect x="-24" y="-6" width="12" height="10" fill="#E8C98A" />
          <rect x="12" y="-6" width="12" height="10" fill="#E8C98A" />
          <rect x="-8" y="-14" width="16" height="18" fill="#EED39A" />
          <line x1="0" y1="-14" x2="0" y2="-28" stroke="#6B4A32" strokeWidth="1.5" />
          <path d="M 0 -28 L 12 -24 L 0 -20 Z" fill="#FF5A5F" />
        </g>
        <g>
          <path d="M 296 214 Q 304 180 294 150" fill="none" stroke="#8A5A32" strokeWidth="7" strokeLinecap="round" />
          {[[-34, -6], [-26, -22], [4, -28], [30, -16], [34, 0]].map(([dx, dy], i) => (
            <path key={i} d={`M 294 150 q ${dx / 2} ${dy - 12} ${dx} ${dy}`} fill="none" stroke="#3FA15A" strokeWidth="8" strokeLinecap="round" />
          ))}
        </g>
      </Scroll>
      <rect y="230" width="360" height="34" fill={night ? '#5E5043' : '#E9C98A'} opacity="0.9" />
      <Scroll dur={9}>
        {[44, 140, 232, 310].map((x, i) => (
          <ellipse key={x} cx={x} cy={i % 2 ? 268 : 246} rx="6" ry="3.4" fill="#FF9EC0" />
        ))}
        <path d="M 90 262 l 3 -8 l 3 8 l 8 -3 l -6 6 l 5 7 l -8 -3 l -3 8 l -3 -8 l -8 3 l 5 -7 l -6 -6 z" fill="#FF8F6B" />
        {[196, 268].map((x) => (
          <g key={x} fill="#BFA060" opacity="0.55">
            <ellipse cx={x} cy="252" rx="3" ry="5" />
            <ellipse cx={x + 8} cy="258" rx="3" ry="5" />
          </g>
        ))}
      </Scroll>
    </>
  );
}

function ForestArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  return (
    <>
      <Scroll dur={70}>
        {[20, 70, 120, 170, 220, 270, 320].map((x, i) => (
          <Pine key={x} x={x} y={150 + (i % 3) * 6} s={0.9 + (i % 2) * 0.25} dark />
        ))}
      </Scroll>
      <rect y="150" width="360" height="70" fill="#FFFFFF" opacity={night ? 0.04 : 0.16} />
      <Scroll dur={34}>
        {[40, 112, 196, 282].map((x, i) => (
          <Pine key={x} x={x} y={146 + (i % 2) * 8} s={1.35 + (i % 2) * 0.3} dark={night} />
        ))}
        <g transform="translate(150 206)">
          <rect x="-26" y="-6" width="52" height="14" rx="6" fill="#7A5236" />
          <ellipse cx="26" cy="1" rx="3" ry="7" fill="#9A6B45" />
        </g>
      </Scroll>
      <rect y="214" width="360" height="66" fill={night ? '#1D4A31' : '#2F7A4A'} />
      <rect y="230" width="360" height="34" fill="#8B6B45" opacity="0.92" />
      <rect y="230" width="360" height="3" fill="#000000" opacity="0.12" />
      {tod === 'day' && (
        <g opacity="0.2" fill="#FFFFFF">
          <path d="M 40 0 L 72 0 L 150 232 L 96 232 Z" />
          <path d="M 190 0 L 214 0 L 270 232 L 232 232 Z" />
        </g>
      )}
      <Scroll dur={9}>
        <g>
          <rect x="52" y="250" width="5" height="12" rx="2" fill="#F3E9D2" />
          <path d="M 44 252 Q 54 238 64 252 Z" fill="#E5395C" />
          <circle cx="50" cy="248" r="1.6" fill="#FFFFFF" />
          <circle cx="58" cy="246" r="1.6" fill="#FFFFFF" />
        </g>
        <g>
          <rect x="220" y="260" width="4" height="9" rx="2" fill="#F3E9D2" />
          <path d="M 214 262 Q 222 252 230 262 Z" fill="#FF9F43" />
        </g>
        {[130, 296].map((x) => (
          <path key={x} d={`M ${x} 270 q -8 -14 -14 -16 M ${x} 270 q 0 -16 2 -22 M ${x} 270 q 8 -14 14 -16`} stroke="#4FAE5C" strokeWidth="3" fill="none" strokeLinecap="round" />
        ))}
      </Scroll>
      {tod !== 'day' &&
        Array.from({ length: 12 }, (_, i) => (
          <circle
            key={i}
            cx={20 + ((i * 47) % 330)}
            cy={120 + ((i * 29) % 110)}
            r="2.4"
            fill="#E8FF8A"
            style={{ animation: `pet-twinkle ${1.6 + (i % 4) * 0.5}s ease-in-out ${(i % 5) * 0.3}s infinite, walk-float ${3 + (i % 3)}s ease-in-out infinite` }}
          />
        ))}
    </>
  );
}

function CityArt({ tod }: { tod: Tod }) {
  const night = tod !== 'day';
  const win = night ? '#FFE9A8' : '#BFE3F5';
  const bld = (x: number, w: number, h: number, c: string) => (
    <g key={x}>
      <rect x={x} y={206 - h} width={w} height={h} fill={c} />
      {Array.from({ length: Math.floor(h / 22) }, (_, r) =>
        Array.from({ length: Math.floor(w / 18) }, (_, k) => (
          <rect key={`${r}-${k}`} x={x + 6 + k * 18} y={206 - h + 8 + r * 22} width="9" height="12" rx="1.5" fill={win} opacity={night && (r + k) % 3 === 0 ? 0.25 : 0.95} />
        ))
      )}
    </g>
  );
  return (
    <>
      <Scroll dur={70}>
        <g opacity="0.7">
          {[[10, 38, 90], [58, 30, 120], [100, 44, 80], [156, 34, 110], [200, 40, 96], [250, 30, 126], [292, 46, 84]].map(([x, w, h]) => (
            <rect key={x} x={x} y={206 - h} width={w} height={h} fill={night ? '#171B45' : '#8FA2C9'} />
          ))}
        </g>
      </Scroll>
      <Scroll dur={36}>
        {bld(8, 70, 110, night ? '#4A3A7A' : '#F2A7B8')}
        {bld(86, 58, 90, night ? '#2F4F7A' : '#9BD8C8')}
        {/* кафе с полосатым навесом */}
        <g>
          <rect x="152" y="142" width="86" height="64" fill={night ? '#6A4A5A' : '#FFE0B8'} />
          <path d="M 148 142 L 242 142 L 236 160 L 154 160 Z" fill="#E5395C" />
          {[158, 174, 190, 206, 222].map((x) => (
            <path key={x} d={`M ${x} 142 L ${x + 8} 142 L ${x + 6} 160 L ${x - 2} 160 Z`} fill="#FFFFFF" opacity="0.92" />
          ))}
          <rect x="164" y="170" width="28" height="36" rx="3" fill={night ? '#FFE9A8' : '#8FC8E8'} opacity="0.9" />
          <rect x="204" y="176" width="22" height="30" rx="2" fill="#7A5236" />
          <circle cx="222" cy="192" r="1.6" fill="#FFD58A" />
          <text x="170" y="136" fontSize="11" fill="#FFD58A">☕ КАФЕ</text>
        </g>
        {bld(250, 70, 126, night ? '#5A4A8A' : '#C9B8F0')}
        {[110, 244, 340].map((x) => (
          <g key={x}>
            <rect x={x - 1.5} y="160" width="3" height="48" fill="#3E3E52" />
            <circle cx={x} cy="158" r="6" fill="#FFE9A8" />
            {night && <circle cx={x} cy="158" r="20" fill="#FFE9A8" opacity="0.28" />}
          </g>
        ))}
      </Scroll>
      <rect y="206" width="360" height="18" fill="#555B75" />
      <g style={{ animation: 'walk-car 7s linear infinite' }}>
        <rect x="0" y="208" width="42" height="9" rx="3" fill="#FF8F3F" />
        <rect x="10" y="202" width="22" height="8" rx="3" fill="#FFB36B" />
        <circle cx="10" cy="218" r="4" fill="#2A2A38" />
        <circle cx="32" cy="218" r="4" fill="#2A2A38" />
        {night && <circle cx="44" cy="212" r="9" fill="#FFF3B8" opacity="0.5" />}
      </g>
      <rect y="224" width="360" height="56" fill={night ? '#6C6F8C' : '#D3D3DE'} />
      <rect y="224" width="360" height="4" fill="#000000" opacity="0.14" />
      <Scroll dur={9}>
        {[0, 60, 120, 180, 240, 300].map((x) => (
          <line key={x} x1={x} y1="228" x2={x} y2="280" stroke="#000000" strokeOpacity="0.08" strokeWidth="2" />
        ))}
        <rect x="150" y="262" width="26" height="12" rx="3" fill="#7A5236" />
        <path d="M 156 262 Q 150 248 156 242 M 163 262 Q 163 246 163 238 M 170 262 Q 176 248 170 242" stroke="#4FAE5C" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      </Scroll>
    </>
  );
}

function WinterArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  return (
    <>
      {tod !== 'day' && (
        <g style={{ animation: 'walk-float 6s ease-in-out infinite' }} opacity={night ? 0.5 : 0.25}>
          <path d="M 0 70 Q 90 20 180 66 T 360 54 L 360 96 Q 270 70 180 104 T 0 100 Z" fill="#6DF2B8" />
          <path d="M 40 90 Q 120 50 200 92 T 340 80 L 340 112 Q 240 94 160 124 T 40 114 Z" fill="#9D7BFF" opacity="0.7" />
        </g>
      )}
      <Scroll dur={80}>
        <path d="M 0 190 L 50 120 L 90 170 L 130 110 L 190 190 L 240 130 L 290 180 L 330 124 L 360 190 Z" fill={night ? '#32406E' : '#CFE0F5'} />
        <path d="M 50 120 L 38 138 L 52 134 L 60 140 Z M 130 110 L 116 134 L 132 128 L 142 138 Z M 240 130 L 228 148 L 242 144 L 252 150 Z M 330 124 L 318 144 L 332 140 L 342 146 Z" fill="#FFFFFF" />
      </Scroll>
      <Scroll dur={34}>
        {[44, 120, 262].map((x, i) => (
          <Pine key={x} x={x} y={156 + (i % 2) * 6} s={1.25 + (i % 2) * 0.2} snow dark={night} />
        ))}
        <g transform="translate(192 176)">
          <circle cx="0" cy="26" r="17" fill="#FFFFFF" stroke="#D4E4F5" />
          <circle cx="0" cy="4" r="12" fill="#FFFFFF" stroke="#D4E4F5" />
          <circle cx="0" cy="-12" r="9" fill="#FFFFFF" stroke="#D4E4F5" />
          <rect x="-8" y="-28" width="16" height="9" rx="2" fill="#3A3A52" />
          <rect x="-12" y="-20" width="24" height="3" fill="#3A3A52" />
          <path d="M 0 -12 l 11 3 l -11 2 z" fill="#FF8F3F" />
          <circle cx="-3" cy="-15" r="1.3" fill="#2A2A38" />
          <circle cx="3.5" cy="-15" r="1.3" fill="#2A2A38" />
          <path d="M -12 -2 Q 0 4 12 -2 L 12 3 Q 0 9 -12 3 Z" fill="#E5395C" />
        </g>
      </Scroll>
      <rect y="214" width="360" height="66" fill={night ? '#B9CBE6' : '#F3F9FF'} />
      <rect y="230" width="360" height="34" fill={night ? '#9FB4D4' : '#DDEBFA'} />
      <rect y="230" width="360" height="3" fill="#7BA0CF" opacity="0.35" />
      <Scroll dur={9}>
        {[30, 120, 210, 300].map((x, i) => (
          <ellipse key={x} cx={x} cy={i % 2 ? 270 : 246} rx="14" ry="4.5" fill="#FFFFFF" />
        ))}
        {[70, 160, 250].map((x) => (
          <g key={x} fill="#A9C4E6" opacity="0.7">
            <ellipse cx={x} cy="256" rx="3" ry="4.5" />
            <ellipse cx={x + 9} cy="262" rx="3" ry="4.5" />
          </g>
        ))}
      </Scroll>
      {Array.from({ length: 26 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 53) % 360}
          cy="-8"
          r={1.6 + (i % 3) * 0.7}
          fill="#FFFFFF"
          style={{ animation: `walk-snow ${6 + (i % 5) * 1.6}s linear ${(i % 9) * -1.2}s infinite` }}
        />
      ))}
    </>
  );
}

function FairArt({ tod }: { tod: Tod }) {
  const night = tod !== 'day';
  const colors = ['#FF6B8B', '#FFD58A', '#7FD6C2', '#A594FF', '#FF9F43'];
  return (
    <>
      <Scroll dur={70}>
        {[[30, '#FF6B8B'], [120, '#7FD6C2'], [220, '#FFD58A'], [310, '#A594FF']].map(([x, c]) => (
          <g key={x as number} opacity="0.85">
            <path d={`M ${(x as number) - 34} 190 L ${x as number} 138 L ${(x as number) + 34} 190 Z`} fill={c as string} />
            <rect x={(x as number) - 34} y="190" width="68" height="20" fill={c as string} />
            <path d={`M ${x as number} 138 L ${x as number} 126`} stroke="#FFFFFF" strokeWidth="2" />
            <path d={`M ${x as number} 126 l 14 4 l -14 4 z`} fill="#FFFFFF" />
          </g>
        ))}
      </Scroll>
      {/* колесо обозрения: одно на всю сцену, крутится */}
      <g transform="translate(250 130)">
        <path d="M -30 80 L 0 0 L 30 80" fill="none" stroke="#8C7AB0" strokeWidth="4" />
        <g style={{ transformOrigin: '0px 0px', animation: 'walk-spin 40s linear infinite' }}>
          <circle r="52" fill="none" stroke="#C9B8F0" strokeWidth="3" />
          <circle r="30" fill="none" stroke="#C9B8F0" strokeWidth="2" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return (
              <g key={i}>
                <line x1="0" y1="0" x2={Math.cos(a) * 52} y2={Math.sin(a) * 52} stroke="#C9B8F0" strokeWidth="2" />
                <circle cx={Math.cos(a) * 52} cy={Math.sin(a) * 52} r="6" fill={colors[i % colors.length]} />
              </g>
            );
          })}
        </g>
        <circle r="5" fill="#FFD58A" />
      </g>
      <Scroll dur={34}>
        <g transform="translate(86 188)">
          <ellipse cx="0" cy="22" rx="34" ry="6" fill="#7A5A9A" />
          <path d="M -34 -16 L 0 -44 L 34 -16 Z" fill="#FF6B8B" />
          <path d="M -34 -16 Q 0 -6 34 -16" fill="none" stroke="#FFD58A" strokeWidth="3" />
          {[-24, -8, 8, 24].map((x, i) => (
            <g key={x}>
              <line x1={x} y1="-12" x2={x} y2="22" stroke="#FFD58A" strokeWidth="2" />
              <circle cx={x} cy={4 + (i % 2) * 6} r="5" fill={colors[i]} />
            </g>
          ))}
        </g>
        <g transform="translate(200 190)">
          <rect x="-30" y="-10" width="60" height="32" fill="#FFF3D6" />
          {[-30, -18, -6, 6, 18].map((x, i) => (
            <rect key={x} x={x} y="-24" width="12" height="16" fill={i % 2 ? '#FFFFFF' : '#E5395C'} />
          ))}
          <rect x="-22" y="0" width="44" height="22" rx="3" fill="#8A5A32" opacity="0.85" />
          <text x="-12" y="-28" fontSize="12">🍭</text>
        </g>
        <g transform="translate(300 150)">
          {[[0, 0, '#FF6B8B'], [14, -8, '#FFD58A'], [-14, -4, '#7FD6C2']].map(([dx, dy, c]) => (
            <g key={dx as number} style={{ animation: 'walk-float 2.4s ease-in-out infinite' }}>
              <ellipse cx={dx as number} cy={dy as number} rx="11" ry="14" fill={c as string} />
              <path d={`M ${dx as number} ${(dy as number) + 14} Q ${(dx as number) - 3} ${(dy as number) + 36} 0 ${(dy as number) + 56}`} fill="none" stroke="#FFFFFF" strokeOpacity="0.7" />
            </g>
          ))}
        </g>
      </Scroll>
      {/* гирлянда флажков */}
      <path d="M 0 22 Q 90 48 180 22 T 360 22" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.5" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} transform={`translate(${14 + i * 30} ${i % 2 ? 36 : 30})`} d="M -6 0 L 6 0 L 0 12 Z" fill={colors[i % colors.length]} />
      ))}
      <rect y="214" width="360" height="66" fill={night ? '#5A3F82' : '#C9A3E0'} />
      <rect y="230" width="360" height="34" fill={night ? '#7A5AA8' : '#EBD3F5'} />
      <Scroll dur={9}>
        {[[26, 244, 0], [100, 266, 30], [170, 240, 60], [250, 262, 15], [320, 248, 45]].map(([x, y, r], i) => (
          <rect key={x as number} x={x as number} y={y as number} width="7" height="3.4" fill={colors[i % colors.length]} transform={`rotate(${r} ${x} ${y})`} />
        ))}
      </Scroll>
      {night &&
        [20, 90, 160, 230, 300].map((x, i) => (
          <circle key={x} cx={x} cy="214" r="3" fill="#FFE9A8" style={{ animation: `pet-twinkle ${1.4 + i * 0.3}s ease-in-out infinite` }} />
        ))}
    </>
  );
}

function WalkScene({ id, tod }: { id: WalkId; tod: Tod }) {
  return (
    <svg viewBox="0 0 360 280" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
      <SkyArt id={`ws-${id}`} tod={tod} winter={id === 'winter'} />
      {id === 'park' && <ParkArt tod={tod} />}
      {id === 'beach' && <BeachArt tod={tod} />}
      {id === 'forest' && <ForestArt tod={tod} />}
      {id === 'city' && <CityArt tod={tod} />}
      {id === 'winter' && <WinterArt tod={tod} />}
      {id === 'fair' && <FairArt tod={tod} />}
      {tod === 'dusk' && <rect width="360" height="280" fill="#FF8A5B" opacity="0.08" />}
      {tod === 'night' && <rect width="360" height="280" fill="#050722" opacity="0.18" />}
    </svg>
  );
}


/* ───────────────────── УХОД: купание, зубки, прогулка, панели ───────────────────── */
function toTreat(f: Food, sp: Species): Treat {
  const bad = DISLIKES[sp].includes(f.id);
  return {
    emoji: f.emoji,
    label: f.label,
    bonus: bad ? Math.round(f.hunger * 0.5) : f.hunger,
    joy: bad ? -6 : f.joy,
    teeth: f.teeth,
    potty: f.potty,
    fav: f.cat === 'fav',
  };
}

/** Купание: сначала намыливаем, потом смываем — водим пальцем по питомцу */
function BathGame({
  species,
  coat,
  accessory,
  outfit,
  dirty,
  onDone,
}: {
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit: OutfitId;
  dirty: boolean;
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<'soap' | 'rinse'>('soap');
  const [prog, setProg] = useState(0);
  const [finished, setFinished] = useState(false);
  const [drops, setDrops] = useState<{ id: number; x: number; y: number; e: string }[]>([]);
  const progRef = useRef(0);
  const phaseRef = useRef<'soap' | 'rinse'>('soap');
  const down = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const acc = useRef(0);
  const area = useRef<HTMLDivElement>(null);
  const water = WATER[species];

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!down.current || finished) return;
    const r = area.current?.getBoundingClientRect();
    if (!r) return;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const l = last.current;
    last.current = { x, y };
    if (!l) return;
    const d = Math.hypot(x - l.x, y - l.y);
    progRef.current = Math.min(100, progRef.current + d * 0.1);
    setProg(progRef.current);
    acc.current += d;
    if (acc.current > 30) {
      acc.current = 0;
      const id = Date.now() + Math.random();
      const emoji = phaseRef.current === 'soap' ? '🫧' : '💧';
      setDrops((p) => [...p.slice(-14), { id, x, y, e: emoji }]);
      setTimeout(() => setDrops((p) => p.filter((q) => q.id !== id)), 900);
    }
    if (progRef.current >= 100) {
      if (phaseRef.current === 'soap') {
        phaseRef.current = 'rinse';
        progRef.current = 0;
        setPhase('rinse');
        setProg(0);
      } else {
        setFinished(true);
        setTimeout(onDone, 900);
      }
    }
  };

  const foam = phase === 'soap' ? prog / 100 : 1 - prog / 100;
  const mood = finished ? 'love' : water === 'hate' ? 'normal' : 'happy';
  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>🛁 {phase === 'soap' ? 'Намыливаем' : 'Смываем пену'}</span>
        <span>{Math.round(prog)}%</span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-150 ${phase === 'soap' ? 'bg-gradient-to-r from-pink-300 to-fuchsia-400' : 'bg-gradient-to-r from-sky-300 to-cyan-400'}`}
          style={{ width: `${prog}%` }}
        />
      </div>
      <div
        ref={area}
        onPointerDown={(e) => {
          down.current = true;
          last.current = null;
          (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={onMove}
        onPointerUp={() => {
          down.current = false;
          last.current = null;
        }}
        onPointerCancel={() => {
          down.current = false;
        }}
        style={{
          touchAction: 'none',
          background:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.0) 0 25px, rgba(122,200,214,0.35) 25px 26px), repeating-linear-gradient(90deg, rgba(255,255,255,0.0) 0 25px, rgba(122,200,214,0.35) 25px 26px), linear-gradient(180deg,#D9F1F5,#BEE4EC)',
        }}
        className="relative h-[22rem] cursor-pointer overflow-hidden rounded-3xl ring-1 ring-white/20 select-none"
      >
        <span className="pointer-events-none absolute top-2 right-5 text-4xl">🚿</span>
        {phase === 'rinse' &&
          [0, 1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              style={{ right: `${1.2 + i * 0.5}rem`, top: '3rem', animation: `bath-drop 0.9s linear ${i * 0.15}s infinite` }}
              className="pointer-events-none absolute text-sm"
            >
              💧
            </span>
          ))}
        <div className="pointer-events-none absolute bottom-16 left-1/2 w-56 origin-bottom -translate-x-1/2 scale-[0.85]">
          <CutePetAvatar
            species={species}
            coat={coat}
            accessory={accessory}
            outfit={outfit}
            mood={mood}
            squish={false}
            foam={foam}
            dirty={dirty && phase === 'soap' && prog < 35}
          />
        </div>
        {/* борт ванны с водой — перекрывает лапки */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 h-[5.5rem] rounded-t-2xl rounded-b-[2.5rem] bg-gradient-to-b from-sky-200/85 to-sky-400/90 ring-2 ring-white/80">
          <div className="absolute inset-x-6 top-3 h-px bg-white/60" />
          <div className="absolute inset-x-12 top-7 h-px bg-white/40" />
          {[12, 30, 52, 74, 88].map((l, i) => (
            <span key={l} style={{ left: `${l}%`, top: `${8 + (i % 3) * 18}px` }} className="absolute text-base opacity-80">
              🫧
            </span>
          ))}
        </div>
        <span className="pointer-events-none absolute bottom-16 left-4 text-3xl" style={{ animation: 'walk-float 2.6s ease-in-out infinite' }}>
          🐥
        </span>
        {drops.map((d) => (
          <span key={d.id} style={{ left: d.x, top: d.y, animation: 'pet-float-up 0.9s ease-out forwards' }} className="pointer-events-none absolute -translate-x-1/2 text-xl">
            {d.e}
          </span>
        ))}
        {finished && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-white/25 backdrop-blur-[1px]">
            <p style={{ animation: 'pet-pop 0.3s ease-out' }} className="font-hand text-5xl text-sky-900">
              Чистенький! ✨
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">
        {water === 'love'
          ? 'Обожает воду — плещется от радости! 💦'
          : water === 'hate'
            ? 'Не любит воду, но терпит ради вас 😿'
            : phase === 'soap'
              ? '🧼 Води пальцем по питомцу — пена растёт'
              : '🚿 Води пальцем ещё раз — пена смывается'}
      </p>
    </>
  );
}

/** Чистка зубов: водим щёткой по грязным зубкам, пока не заблестят */
function TeethGame({ teeth, onDone }: { teeth: number; onDone: () => void }) {
  const [dirt, setDirt] = useState<number[]>(() => {
    const n = Math.max(4, Math.min(10, Math.round((100 - teeth) / 10) + 3));
    const ids = Array.from({ length: 10 }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, n);
    return Array.from({ length: 10 }, (_, i) => (ids.includes(i) ? 3 : 0));
  });
  const [brush, setBrush] = useState<{ x: number; y: number } | null>(null);
  const [finished, setFinished] = useState(false);
  const [sparks, setSparks] = useState<number[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const down = useRef(false);
  const lastHit = useRef<number[]>(Array(10).fill(0));
  const dirtRef = useRef(dirt);
  dirtRef.current = dirt;

  const rects = Array.from({ length: 10 }, (_, i) => ({
    x: 50 + (i % 5) * 40,
    y: i < 5 ? 56 : 120,
    w: 34,
    h: 46,
  }));
  const left = dirt.filter((d) => d > 0).length;

  const brushAt = (cx: number, cy: number) => {
    const el = svgRef.current;
    if (!el || finished) return;
    const r = el.getBoundingClientRect();
    const sx = ((cx - r.left) / r.width) * 300;
    const sy = ((cy - r.top) / r.height) * 220;
    setBrush({ x: cx - r.left, y: cy - r.top });
    const now = Date.now();
    let changed = false;
    const next = [...dirtRef.current];
    rects.forEach((t, i) => {
      if (next[i] > 0 && sx >= t.x - 4 && sx <= t.x + t.w + 4 && sy >= t.y - 4 && sy <= t.y + t.h + 4 && now - lastHit.current[i] > 130) {
        lastHit.current[i] = now;
        next[i] -= 1;
        changed = true;
        if (next[i] === 0) {
          setSparks((p) => [...p, i]);
          setTimeout(() => setSparks((p) => p.filter((q) => q !== i)), 700);
        }
      }
    });
    if (changed) {
      dirtRef.current = next;
      setDirt(next);
      if (next.every((d) => d === 0)) {
        setFinished(true);
        setTimeout(onDone, 900);
      }
    }
  };

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
        <span>🪥 Чистим зубки</span>
        <span>{left > 0 ? `Осталось: ${left}` : 'Блестят!'}</span>
      </div>
      <div
        onPointerDown={(e) => {
          down.current = true;
          (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
          brushAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (down.current) brushAt(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          down.current = false;
          setBrush(null);
        }}
        onPointerCancel={() => {
          down.current = false;
          setBrush(null);
        }}
        style={{
          touchAction: 'none',
          background: 'radial-gradient(120% 100% at 50% 0%, #BFE9F2 0%, #8CC9DB 70%, #6FB4C9 100%)',
        }}
        className="relative cursor-pointer overflow-hidden rounded-3xl p-2 ring-1 ring-white/20 select-none"
      >
        <svg ref={svgRef} viewBox="0 0 300 220" className="block w-full">
          <defs>
            <linearGradient id="tg-tooth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#E6EEF5" />
            </linearGradient>
          </defs>
          {[96, 204].map((x) => (
            <g key={x}>
              <circle cx={x} cy="22" r="13" fill="#FFFFFF" />
              <circle cx={x + 2} cy="24" r="6.5" fill="#2A1B24" />
              <circle cx={x + 4} cy="21" r="2" fill="#FFFFFF" />
            </g>
          ))}
          <rect x="30" y="40" width="240" height="160" rx="52" fill="#FF7D96" stroke="#E5527A" strokeWidth="4" />
          <rect x="40" y="50" width="220" height="140" rx="44" fill="#7A1F3D" />
          <ellipse cx="150" cy="176" rx="62" ry="22" fill="#FF6B8B" />
          <path d="M 150 160 V 186" stroke="#E5527A" strokeWidth="2" />
          {rects.map((t, i) => (
            <g key={i}>
              <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="9" fill="url(#tg-tooth)" />
              {dirt[i] > 0 && (
                <>
                  <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="9" fill="#B8923A" opacity={dirt[i] * 0.22} />
                  {Array.from({ length: dirt[i] + 1 }, (_, k) => (
                    <circle key={k} cx={t.x + 9 + ((k * 11) % 20)} cy={t.y + 12 + ((k * 13) % 26)} r={2.2 + (k % 2)} fill="#7A5A1E" opacity="0.65" />
                  ))}
                </>
              )}
              {sparks.includes(i) && (
                <path
                  transform={`translate(${t.x + t.w / 2} ${t.y + t.h / 2})`}
                  d="M 0 -12 L 3 -3 L 12 0 L 3 3 L 0 12 L -3 3 L -12 0 L -3 -3 Z"
                  fill="#FFF6B0"
                  style={{ animation: 'pet-pop 0.4s ease-out' }}
                />
              )}
            </g>
          ))}
        </svg>
        {brush && (
          <span style={{ left: brush.x + 8, top: brush.y - 8 }} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 -rotate-12 text-5xl drop-shadow">
            🪥
          </span>
        )}
        {finished && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-white/25">
            <p style={{ animation: 'pet-pop 0.3s ease-out' }} className="font-hand text-5xl text-sky-900">
              Улыбка 😁✨
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">Води щёткой по жёлтым зубкам — каждый нужно потереть несколько раз</p>
    </>
  );
}

interface WalkEv {
  id: number;
  kind: 'critter' | 'treasure' | 'potty';
  emoji: string;
  label: string;
  line: string;
  air: boolean;
  pos: number;
  dur: number;
}

/** Прогулка: мир едет мимо, нужно ловить встречи, находки и вовремя сводить в туалет */
function WalkGame({
  walk,
  species,
  coat,
  accessory,
  outfit,
  tod,
  needPotty,
  duo,
  finds,
  onDone,
  onCancel,
}: {
  walk: Walk;
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit: OutfitId;
  tod: Tod;
  needPotty: boolean;
  duo: boolean;
  finds: string[];
  onDone: (r: { score: number; found?: string; pottied: boolean }) => void;
  onCancel: () => void;
}) {
  const [left, setLeft] = useState(WALK_SECONDS);
  const [score, setScore] = useState(0);
  const [events, setEvents] = useState<WalkEv[]>([]);
  const [pops, setPops] = useState<{ id: number; x: number; y: number; emoji: string }[]>([]);
  const [caption, setCaption] = useState(`Пошли гулять: ${walk.emoji} ${walk.title}!`);
  const [wantPotty, setWantPotty] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const doneRef = useRef(false);
  const scoreRef = useRef(0);
  const foundRef = useRef<string | undefined>(undefined);
  const pottiedRef = useRef(false);
  const pottyShown = useRef(false);
  const startedAt = useRef(Date.now());
  const cb = useRef({ onDone, onCancel });
  cb.current = { onDone, onCancel };

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    cb.current.onDone({ score: scoreRef.current, found: foundRef.current, pottied: pottiedRef.current });
  };

  useEffect(() => {
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left <= 0) finish();
  }, [left]); // eslint-disable-line

  useEffect(() => {
    const spawn = () => {
      if (doneRef.current) return;
      const elapsed = (Date.now() - startedAt.current) / 1000;
      setEvents((prev) => {
        const t = Date.now();
        const alive = prev.filter((e) => t - e.id < e.dur + 200);
        if (alive.length >= 4) return alive;
        seq.current += 1;
        const base = { id: t + seq.current, pos: Math.random() };
        let ev: WalkEv;
        if (needPotty && !pottiedRef.current && !pottyShown.current && elapsed > 9) {
          pottyShown.current = true;
          setWantPotty(true);
          ev = { ...base, kind: 'potty', emoji: '🌳', label: 'Туалет', line: 'Ему срочно надо… вот подходящее местечко! 🚽', air: false, dur: 9000 };
        } else if (!foundRef.current && finds.length && Math.random() < 0.15) {
          ev = { ...base, kind: 'treasure', emoji: '🎁', label: 'Находка', line: 'Что-то блестит на земле!', air: false, dur: 6500 };
        } else {
          const c = walk.critters[Math.floor(Math.random() * walk.critters.length)];
          ev = { ...base, kind: 'critter', emoji: c.emoji, label: c.label, line: c.line, air: Boolean(c.air), dur: 6500 };
        }
        return [...alive, ev];
      });
    };
    const first = setTimeout(spawn, 700);
    const iv = setInterval(spawn, 2200);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
    };
  }, []); // eslint-disable-line

  const tap = (e: WalkEv, ev: React.PointerEvent<HTMLButtonElement>) => {
    ev.stopPropagation();
    const st = stageRef.current?.getBoundingClientRect();
    const r = ev.currentTarget.getBoundingClientRect();
    const px = r.left - (st?.left ?? 0) + r.width / 2;
    const py = r.top - (st?.top ?? 0);
    setEvents((p) => p.filter((x) => x.id !== e.id));
    let gain = 1;
    let pop = e.emoji;
    if (e.kind === 'potty') {
      pottiedRef.current = true;
      setWantPotty(false);
      gain = 2;
      pop = '✅';
      setCaption('Фух, полегчало! Молодец 🌟');
    } else if (e.kind === 'treasure') {
      const pick = finds[Math.floor(Math.random() * finds.length)];
      foundRef.current = pick;
      gain = 3;
      pop = '🎁';
      setCaption(`Находка: ${itemLabel(pick)}!`);
    } else {
      setCaption(e.line);
    }
    scoreRef.current += gain;
    setScore(scoreRef.current);
    const id = Date.now() + Math.random();
    setPops((p) => [...p.slice(-8), { id, x: px, y: py, emoji: pop }]);
    setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 1000);
    try {
      navigator.vibrate?.(10);
    } catch {
      /* no-op */
    }
  };

  const leave = () => {
    if (doneRef.current) return;
    if (Date.now() - startedAt.current < 8000) {
      doneRef.current = true;
      cb.current.onCancel();
    } else finish();
  };

  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold text-gold">
        <span className="truncate">
          {walk.emoji} {walk.title}
          {duo ? ' · 💞 вдвоём' : ''}
        </span>
        <span>✨ {score}</span>
        <span>{Math.max(0, left)}с</span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-gold transition-all duration-1000 ease-linear"
          style={{ width: `${(Math.max(0, left) / WALK_SECONDS) * 100}%` }}
        />
      </div>
      <div ref={stageRef} className="relative h-[21rem] touch-manipulation overflow-hidden rounded-3xl ring-1 ring-white/20 select-none">
        <WalkScene id={walk.id} tod={tod} />

        {/* поводок */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          <path d="M 29 76 Q 14 74 0 58" fill="none" stroke="#FF6B8B" strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
        </svg>

        {/* питомец шагает */}
        <div className="pointer-events-none absolute bottom-5 left-[8%] z-[2] w-56 origin-bottom-left scale-[0.62]" style={{ animation: 'walk-bob 0.6s ease-in-out infinite' }}>
          <CutePetAvatar species={species} coat={coat} accessory={accessory} outfit={outfit} mood={wantPotty ? 'hungry' : 'happy'} squish={false} />
        </div>
        {wantPotty && (
          <span style={{ animation: 'pet-pop 0.3s ease-out' }} className="pointer-events-none absolute bottom-[10.5rem] left-[10%] z-[3] rounded-2xl rounded-bl-sm bg-white/90 px-2 py-1 text-[11px] font-medium text-[#2A1B24] shadow">
            Мне надо… 🚽
          </span>
        )}

        {/* встречи по пути */}
        {events.map((e) => (
          <button
            key={e.id}
            type="button"
            onPointerDown={(ev) => tap(e, ev)}
            style={{
              animation: `walk-drift ${e.dur}ms linear forwards`,
              ...(e.air ? { top: `${12 + e.pos * 28}%` } : { bottom: `${6 + e.pos * 9}%` }),
            }}
            className={`absolute z-[4] -translate-x-1/2 rounded-full p-1.5 leading-none drop-shadow-lg active:scale-75 ${
              e.kind === 'treasure'
                ? 'bg-amber-300/30 text-4xl ring-2 ring-amber-300'
                : e.kind === 'potty'
                  ? 'bg-emerald-300/30 text-4xl ring-2 ring-emerald-300'
                  : 'text-3xl'
            }`}
            aria-label={e.label}
          >
            {e.emoji}
          </button>
        ))}

        {pops.map((p) => (
          <span key={p.id} style={{ left: p.x, top: p.y, animation: 'pet-float-up 1s ease-out forwards' }} className="pointer-events-none absolute z-[5] -translate-x-1/2 text-2xl">
            {p.emoji}
          </span>
        ))}

        <div className="pointer-events-none absolute inset-x-0 top-2 z-[6] flex justify-center px-3">
          <span key={caption} style={{ animation: 'pet-pop 0.25s ease-out' }} className="rounded-full bg-ink/80 px-3 py-1 text-center text-[11px] font-medium text-lilac ring-1 ring-gold/30 backdrop-blur">
            {caption}
          </span>
        </div>
        <button
          type="button"
          onClick={leave}
          className="absolute right-2 bottom-2 z-[6] rounded-full bg-black/45 px-3 py-1 text-[11px] text-lilac/85 ring-1 ring-white/20 active:scale-95"
        >
          🏠 Домой
        </button>
      </div>
      <p className="mt-2 text-center text-[11px] text-lilac/60">
        Ловите встречи по пути 🦆, ищите 🎁 и не пропустите 🌳, если малышу срочно надо
      </p>
    </>
  );
}

/* ───────────────────── ПАНЕЛИ ───────────────────── */
function FoodPanel({
  species,
  level,
  tab,
  setTab,
  onFeed,
}: {
  species: Species;
  level: number;
  tab: FoodCat;
  setTab: (t: FoodCat) => void;
  onFeed: (t: Treat) => void;
}) {
  const menu = foodMenu(species);
  const list = menu.filter((f) => f.cat === tab);
  const bad = DISLIKES[species];
  return (
    <div className="grid gap-2 rounded-2xl bg-ink/65 p-2.5 ring-1 ring-gold/30">
      <div className="flex gap-1 overflow-x-auto pb-0.5">
        {FOOD_CATS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setTab(c.id)}
            className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ring-1 transition active:scale-95 ${
              tab === c.id ? 'bg-gold/25 font-semibold text-gold ring-gold/50' : 'bg-white/5 text-lilac/70 ring-white/10'
            }`}
          >
            <span>{c.emoji}</span>
            <span>{c.label}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {list.map((f) => {
          const locked = level < f.minLevel;
          const dislike = bad.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              disabled={locked}
              onClick={() => onFeed(toTreat(f, species))}
              className={`relative grid justify-items-center gap-0.5 rounded-xl py-2 text-xs ring-1 transition active:scale-95 ${
                locked ? 'bg-black/25 opacity-55 ring-white/5' : 'bg-white/5 ring-white/10 hover:bg-white/10'
              }`}
            >
              <span className="absolute top-1 right-1.5 text-[10px]">{f.cat === 'fav' ? '❤️' : dislike ? '🚫' : ''}</span>
              <span className={`text-2xl ${locked ? 'grayscale' : ''}`}>{locked ? '🔒' : f.emoji}</span>
              <span className="px-0.5 text-center font-medium leading-tight text-lilac">{f.label}</span>
              {locked ? (
                <span className="text-[10px] text-lilac/50">Ур. {f.minLevel}</span>
              ) : (
                <span className="text-[10px] text-gold">
                  +{dislike ? Math.round(f.hunger * 0.5) : f.hunger}%
                  {f.teeth >= 6 ? ' 🦷↑' : f.teeth <= -8 ? ' 🦷↓' : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-lilac/45">❤️ любимое · 🚫 не любит · 🦷 влияет на зубки · от еды и питья хочется в туалет</p>
    </div>
  );
}

function WardrobePanel({
  pet,
  level,
  onOutfit,
  onAccessory,
}: {
  pet: PetState;
  level: number;
  onOutfit: (id: OutfitId) => void;
  onAccessory: (id: AccessoryId) => void;
}) {
  const [tab, setTab] = useState<'outfit' | 'acc'>('outfit');
  const items = tab === 'outfit' ? OUTFITS : ACCESSORIES;
  return (
    <div className="grid gap-2 rounded-2xl bg-ink/70 p-2.5 ring-1 ring-white/15">
      <div className="grid grid-cols-2 gap-1.5">
        {(
          [
            ['outfit', '👕 Одежда'],
            ['acc', '🎩 Аксессуары и шапки'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl py-1.5 text-[11px] ring-1 transition active:scale-95 ${
              tab === id ? 'bg-coral/20 font-semibold text-lilac ring-coral/50' : 'bg-white/5 text-lilac/65 ring-white/10'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {items.map((it) => {
          const owned = isOwned(it, level, pet.found);
          const active = tab === 'outfit' ? pet.outfit === it.id : pet.accessory === it.id;
          const w = it.find ? WALK_BY[it.find] : null;
          return (
            <button
              key={it.id}
              type="button"
              disabled={!owned}
              onClick={() => (tab === 'outfit' ? onOutfit(it.id as OutfitId) : onAccessory(it.id as AccessoryId))}
              className={`grid justify-items-center gap-0.5 rounded-xl px-1 py-2 text-[11px] ring-1 transition ${
                active
                  ? 'bg-coral/20 font-semibold text-lilac ring-coral/50'
                  : owned
                    ? 'bg-white/5 text-lilac/80 ring-white/10 active:scale-95'
                    : 'bg-black/25 text-lilac/40 ring-white/5'
              }`}
            >
              <span className="text-xl">{owned ? it.emoji : '🔒'}</span>
              <span className="text-center leading-tight">{it.label}</span>
              {!owned && (
                <span className="text-[9px] text-lilac/50">{w ? `найти: ${w.emoji} ${w.title}` : `Ур. ${it.minLevel}`}</span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-lilac/45">Часть вещей можно только найти на прогулках 🎁 — загляни в каждую локацию</p>
    </div>
  );
}

function WalkPicker({
  pet,
  partnerLoc,
  onGo,
}: {
  pet: PetState;
  partnerLoc: WalkId | null;
  onGo: (id: WalkId) => void;
}) {
  return (
    <div className="grid gap-2 rounded-2xl bg-ink/65 p-2.5 ring-1 ring-gold/30">
      <p className="text-[11px] text-lilac/60">🌤️ Куда пойдём гулять? Погода и время суток — как у вас сейчас</p>
      <div className="grid grid-cols-2 gap-2">
        {WALKS.map((w) => {
          const seen = pet.visited.includes(w.id);
          const left = findsOf(w.id).filter((f) => !pet.found.includes(f.id));
          const cozy = w.cozy.includes(pet.outfit) || w.cozy.includes(pet.accessory);
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => onGo(w.id)}
              className={`relative grid gap-0.5 rounded-xl p-2 text-left ring-1 transition active:scale-95 ${
                partnerLoc === w.id ? 'bg-coral/20 ring-coral/60' : 'bg-white/5 ring-white/10 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="text-2xl">{w.emoji}</span>
                <span className="grid">
                  <span className="text-xs font-semibold text-lilac">{w.title}</span>
                  <span className="text-[10px] text-lilac/55">{w.hint}</span>
                </span>
              </span>
              <span className="flex flex-wrap gap-x-2 text-[10px] text-lilac/60">
                <span>⚡−{w.cost.energy}</span>
                <span>🛁−{w.cost.hygiene}</span>
                {w.teethHit ? <span>🦷−{w.teethHit}</span> : null}
              </span>
              <span className="flex flex-wrap gap-x-2 text-[10px]">
                {seen ? <span className="text-emerald-300">✅ были</span> : <span className="text-gold">✨ новое +XP</span>}
                {left.length > 0 && <span className="text-lilac/55">🎁 {left.map((f) => f.emoji).join('')}</span>}
                {cozy && <span className="text-coral">👗 в тему</span>}
              </span>
              {partnerLoc === w.id && <span className="absolute top-1 right-1.5 text-[10px] text-coral">💞 зовёт</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}


/* ───────────────────── ШКАЛА ПОКАЗАТЕЛЯ ───────────────────── */
function StatPill({
  icon,
  label,
  value,
  barClass,
}: {
  icon: string;
  label: string;
  value: number;
  barClass: string;
}) {
  const pct = Math.round(value);
  return (
    <div className="grid gap-1 rounded-2xl bg-black/25 p-2.5 ring-1 ring-white/10">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1 text-lilac/75">
          <span>{icon}</span>
          <span>{label}</span>
        </span>
        <span className="tabular-nums font-bold text-lilac">{pct}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* ───────────────────── ОСНОВНОЙ ТАБ ───────────────────── */
export function PetsTab({ me, cfg, reload }: Props) {
  const now = useNow();
  const savedPet = useMemo(() => parsePet(cfg.pet_state), [cfg.pet_state]);

  /* Локальный оптимистичный стейт для мгновенного отклика */
  const [draft, setDraft] = useState<PetState | null>(null);
  const savedRef = useRef<PetState | null>(savedPet);
  const draftRef = useRef<PetState | null>(null);
  savedRef.current = savedPet;
  const pet = draft ?? savedPet;

  const pending = useRef<Act[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (pending.current.length) return;
    draftRef.current = null;
    setDraft(null);
  }, [cfg.pet_state]);

  /**
   * Сохраняем не «снимок, который у меня на экране», а САМИ ДЕЙСТВИЯ:
   * перед записью тянем свежее состояние из БД и переигрываем действия поверх него.
   * Так, если вы вдвоём кормите/гладите одновременно, ничего не затирается.
   */
  const flush = () => {
    chain.current = chain.current.then(async () => {
      const fns = pending.current;
      if (!fns.length) return;
      pending.current = [];
      try {
        const { data, error } = await sb
          .from('settings')
          .select('value')
          .eq('key', 'pet_state')
          .maybeSingle();
        let base = parsePet((data as { value?: string } | null)?.value);
        if (!base && error) base = savedRef.current; // нет сети — работаем от того, что видим
        if (base) {
          const next = fns.reduce((acc, fn) => fn(acc), base);
          const { error: werr } = await sb
            .from('settings')
            .upsert({ key: 'pet_state', value: JSON.stringify(next) });
          if (werr) throw werr;
        }
        await reload();
        roomSocket.broadcastSync('settings');
      } catch {
        flash('Не получилось сохранить — проверь сеть');
      } finally {
        if (!pending.current.length) {
          draftRef.current = null;
          setDraft(null);
        }
      }
    });
    return chain.current;
  };

  /** Применить действие: мгновенно на экране + отложенно/сразу в БД */
  const act = (fn: Act, debounceMs = 0) => {
    const base = draftRef.current ?? savedRef.current;
    if (!base) return;
    const next = fn(base);
    draftRef.current = next;
    setDraft(next);
    pending.current.push(fn);

    if (levelOf(next.xp) > levelOf(base.xp)) tell('level', `Я подрос! Теперь у меня уровень ${levelOf(next.xp)} 🎉`);
    else if (next.dq.done && !base.dq.done) tell('quests', 'Задания дня выполнены! 🎁');

    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (debounceMs > 0) saveTimer.current = setTimeout(() => void flush(), debounceMs);
    else void flush();
  };

  /** Прямая запись (только для создания питомца) */
  const persist = async (next: PetState) => {
    draftRef.current = next;
    setDraft(next);
    const { error } = await sb.from('settings').upsert({ key: 'pet_state', value: JSON.stringify(next) });
    if (!error) {
      await reload();
      roomSocket.broadcastSync('settings');
    }
  };

  /* ───── Экран создания питомца (если ещё не завели) ───── */
  const [newSpecies, setNewSpecies] = useState<Species>('cat');
  const [newCoat, setNewCoat] = useState<CoatId>('ginger');
  const [newName, setNewName] = useState('Моти');
  const [creating, setCreating] = useState(false);

  const handleSelectSpecies = (sp: Species) => {
    setNewSpecies(sp);
    setNewName(SPECIES_META[sp].defaultName);
  };

  const handleAdopt = async () => {
    const cleanName = newName.trim() || SPECIES_META[newSpecies].defaultName;
    setCreating(true);
    // Вторая половинка могла успеть раньше — не затираем её питомца
    const { data: existing } = await sb.from('settings').select('value').eq('key', 'pet_state').maybeSingle();
    if (parsePet((existing as { value?: string } | null)?.value)) {
      await reload();
      setCreating(false);
      return;
    }
    const created: PetState = {
      name: cleanName,
      species: newSpecies,
      coat: newCoat,
      accessory: 'bell',
      hunger: 88,
      happiness: 92,
      energy: 95,
      hygiene: 100,
      potty: 90,
      teeth: 100,
      mess: 0,
      outfit: 'none',
      found: [],
      visited: [],
      xp: 20,
      sleeping: false,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      hatchAt: Date.now() + EGG_MS,
      logs: addLog([], me, `принёс(ла) яичко 🥚 — скоро вылупится ${cleanName}`),
      counts: emptyCounts(),
      dq: freshQuests(),
      streak: 0,
      lastFullDay: '',
      best: 0,
      ach: [],
    };
    await persist(created);
    setCreating(false);
  };

  /* ───── Реакции, частицы, панели ───── */
  const [squish, setSquish] = useState(false);
  const [hop, setHop] = useState(false);
  const [reaction, setReaction] = useState<'none' | 'love' | 'eat'>('none');
  const [particles, setParticles] = useState<{ id: number; x: number; emoji: string }[]>([]);
  const [showTreats, setShowTreats] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [showAch, setShowAch] = useState(false);
  const [showGames, setShowGames] = useState(false);
  const [release, setRelease] = useState<'ask' | 'bye' | null>(null);
  const [other, setOther] = useState<Exclude<GameKind, 'toy'> | null>(null);
  const [editName, setEditName] = useState('');
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [invite, setInvite] = useState<{ kind: 'hug' | 'play' | 'walk'; at: number; loc?: WalkId } | null>(null);
  const [celebrate, setCelebrate] = useState<{ title: string; sub: string } | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [partnerHere, setPartnerHere] = useState(false);
  const [room, setRoom] = useState<RoomId>('living');
  const [showWardrobe, setShowWardrobe] = useState(false);
  const [showWalks, setShowWalks] = useState(false);
  const [foodTab, setFoodTab] = useState<FoodCat>('fav');
  const [care, setCare] = useState<'bath' | 'teeth' | null>(null);
  const [walk, setWalk] = useState<{ id: WalkId; duo: boolean } | null>(null);
  const [walkRes, setWalkRes] = useState<{
    loc: WalkId;
    score: number;
    stars: number;
    found?: string;
    duo: boolean;
    cozy: boolean;
  } | null>(null);
  const [potting, setPotting] = useState(false);

  const flash = (text: string) => {
    const id = Date.now() + Math.random();
    setToast({ id, text });
    setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 3200);
  };

  const buzz = (ms = 12) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* iOS не умеет — и ладно */
    }
  };

  const spawnBurst = (emoji: string, count = 3, x?: number) => {
    const batch = Array.from({ length: count }, (_, i) => ({
      id: Date.now() + Math.random() + i,
      x: x != null ? Math.max(8, Math.min(92, x + (Math.random() - 0.5) * 12)) : 28 + Math.random() * 44,
      emoji,
    }));
    setParticles((prev) => [...prev.slice(-10), ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 1100);
  };

  const triggerReaction = (kind: 'love' | 'eat') => {
    setReaction(kind);
    setSquish(true);
    setHop(true);
    setTimeout(() => setSquish(false), 210);
    setTimeout(() => setHop(false), 480);
    setTimeout(() => setReaction('none'), 1300);
  };

  /* ───── Комната на двоих: присутствие + живые сигналы ───── */
  const chanRef = useRef<RealtimeChannel | null>(null);
  const partnerAt = useRef({ play: 0, hug: 0, walk: 0 });
  const onSignalRef = useRef<(s: Signal) => void>(() => {});
  const lastTap = useRef(0);
  const lastHug = useRef(0);
  const lastNote = useRef<Record<string, number>>({});

  const signal = (s: Omit<Signal, 'by'>) => {
    chanRef.current?.send({ type: 'broadcast', event: 'sig', payload: { ...s, by: me } }).catch(() => {});
  };

  /** Пуш второй половинке — только если её нет рядом, и не чаще раза в 25 с на вид события */
  const tell = (kind: string, text: string) => {
    if (partnerHere) return;
    const t = Date.now();
    if (t - (lastNote.current[kind] ?? 0) < 25_000) return;
    lastNote.current[kind] = t;
    const p = draftRef.current ?? savedRef.current;
    notifyPartner(esc(p?.name ?? 'Питомец'), text);
  };

  useEffect(() => {
    const ch = sb.channel('pet-room', { config: { presence: { key: me }, broadcast: { self: false } } });
    ch.on('presence', { event: 'sync' }, () => {
      setPartnerHere(Object.keys(ch.presenceState()).some((k) => k !== me));
    })
      .on('broadcast', { event: 'sig' }, (msg) => onSignalRef.current(msg.payload as Signal))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void ch.track({ at: Date.now() });
      });
    chanRef.current = ch;
    return () => {
      chanRef.current = null;
      setPartnerHere(false);
      void sb.removeChannel(ch);
    };
  }, [me]);

  const openInvite = (kind: 'hug' | 'play' | 'walk', loc?: WalkId) => {
    const at = Date.now();
    setInvite({ kind, at, loc });
    setTimeout(() => setInvite((i) => (i && i.at === at ? null : i)), 20_000);
  };

  const handleSignal = (s: Signal) => {
    if (!s || s.by === me) return;
    const nm = (draftRef.current ?? savedRef.current)?.name ?? 'малыша';
    if (s.kind === 'pet') {
      triggerReaction('love');
      spawnBurst('♥', 2, s.x);
    } else if (s.kind === 'feed') {
      triggerReaction('eat');
      spawnBurst(s.emoji ?? '🍖', 3);
      flash(`Половинка угощает ${nm} ${s.emoji ?? ''}`);
    } else if (s.kind === 'hug') {
      triggerReaction('love');
      spawnBurst('💞', 4);
      partnerAt.current.hug = Date.now();
      openInvite('hug');
    } else if (s.kind === 'play') {
      partnerAt.current.play = Date.now();
      if (!playing) openInvite('play');
    } else if (s.kind === 'walk') {
      partnerAt.current.walk = Date.now();
      if (!walk) openInvite('walk', s.loc);
    }
  };
  onSignalRef.current = handleSignal;

  /* ───── Действия ───── */
  const handlePet = (x?: number) => {
    if (!pet) return;
    triggerReaction('love');
    spawnBurst('♥', 3, x);
    buzz();
    const t = Date.now();
    if (t - lastTap.current > 450) {
      lastTap.current = t;
      signal({ kind: 'pet', x });
    }
    act((p) => applyCare(p, me, 'pet'), 650);
  };

  const closePanels = () => {
    setShowTreats(false);
    setShowCustom(false);
    setShowGames(false);
    setShowWardrobe(false);
    setShowWalks(false);
  };

  const handleFeed = (treat: Treat) => {
    if (!pet) return;
    if (computeLiveStats(pet, Date.now()).hunger >= 96) {
      flash(`${pet.name} сыт — больше не лезет 🙈`);
      return;
    }
    triggerReaction('eat');
    spawnBurst(treat.emoji, 4);
    if ((treat.joy ?? 0) < 0) flash(`${pet.name} морщится — это не его любимое 😖`);
    else if (treat.fav) flash(`${pet.name} в восторге — любимое! ❤️`);
    buzz(18);
    signal({ kind: 'feed', emoji: treat.emoji });
    tell('feed', `Меня покормили: ${treat.emoji} ${treat.label}. Ням-ням!`);
    act((p) => applyCare(p, me, 'feed', { treat }));
  };

  const handleToggleSleep = () => {
    if (!pet) return;
    const want = !pet.sleeping;
    if (want) setRoom('bedroom');
    spawnBurst(want ? '💤' : '☀️', 2);
    act((p) => applyCare(p, me, 'sleep', { sleep: want }));
  };

  const handleHug = () => {
    if (!pet) return;
    const t = Date.now();
    if (t - lastHug.current < 8000) {
      flash('Дай малышу передохнуть 😌');
      return;
    }
    lastHug.current = t;
    const duo = t - partnerAt.current.hug < 20_000;
    triggerReaction('love');
    spawnBurst(duo ? '💞' : '🫶', duo ? 6 : 3);
    buzz(duo ? 30 : 14);
    setInvite(null);
    signal({ kind: 'hug' });
    if (duo) {
      partnerAt.current.hug = 0;
      flash('Обнялись вдвоём — большой бонус! 💞');
    } else {
      tell('hug', 'Меня обнимают… приходи обниматься вместе 🫶');
    }
    act((p) => applyCare(p, me, 'hug', { duo }));
  };

  /* ───── Уход: купание, зубки, туалет, уборка ───── */
  const startCare = (kind: 'bath' | 'teeth') => {
    if (!pet) return;
    const l = computeLiveStats(pet, Date.now());
    if (pet.sleeping) return flash('Сначала разбуди малыша ☀️');
    if (kind === 'bath' && l.hygiene >= 92) return flash('Он и так чистенький ✨');
    if (kind === 'teeth' && l.teeth >= 95) return flash('Зубки и так блестят 😁');
    closePanels();
    setRoom('bath');
    setCare(kind);
  };

  const finishCare = () => {
    const k = care;
    setCare(null);
    if (!k) return;
    triggerReaction('love');
    spawnBurst(k === 'bath' ? '🫧' : '✨', 5);
    buzz(25);
    act((p) => applyCare(p, me, k));
  };

  const handlePotty = () => {
    if (!pet || potting) return;
    const l = computeLiveStats(pet, Date.now());
    if (pet.sleeping) return flash('Сначала разбуди малыша ☀️');
    if (l.potty > 85) return flash('Пока не хочет в туалет 🙅');
    closePanels();
    setRoom('bath');
    setPotting(true);
    setTimeout(() => {
      setPotting(false);
      spawnBurst('✨', 3);
      act((p) => applyCare(p, me, 'potty'));
      flash('Всё сделал — молодец! Не забудь убрать за ним 🧹');
    }, 3300);
  };

  const handleCleanMess = () => {
    spawnBurst('✨', 2);
    buzz(10);
    act((p) => applyCare(p, me, 'clean'));
  };
  const handlePuddle = () => {
    spawnBurst('🧽', 2);
    act((p) => applyCare(p, me, 'clean', { puddle: true }));
    flash('Лужицу убрали 🧽');
  };

  /* ───── Прогулки ───── */
  const startWalk = (id: WalkId) => {
    if (!pet) return;
    const l = computeLiveStats(pet, Date.now());
    if (pet.sleeping) return flash('Сначала разбуди малыша ☀️');
    if (l.energy < 15) return flash('Слишком устал для прогулки — пусть поспит 🌙');
    if (l.hunger < 10) return flash('Голодный — сначала покорми 🍽️');
    const duo = Date.now() - partnerAt.current.walk < 90_000;
    closePanels();
    setInvite(null);
    setResult(null);
    setWalkRes(null);
    setWalk({ id, duo });
    signal({ kind: 'walk', loc: id });
    tell('walk', `Мы идём гулять: ${WALK_BY[id].emoji} ${WALK_BY[id].title}! Присоединяйся 🐾`);
  };

  const finishWalk = (r: { score: number; found?: string; pottied: boolean }) => {
    if (!walk || !pet) return;
    const w = WALK_BY[walk.id];
    const cozy = w.cozy.includes(pet.outfit) || w.cozy.includes(pet.accessory);
    const stars = r.score >= 10 ? 3 : r.score >= 6 ? 2 : r.score >= 3 ? 1 : 0;
    const id = walk.id;
    const duo = walk.duo;
    setWalkRes({
      loc: id,
      score: r.score,
      stars,
      found: r.found && !pet.found.includes(r.found) ? r.found : undefined,
      duo,
      cozy,
    });
    if (duo) partnerAt.current.walk = 0;
    setWalk(null);
    triggerReaction('love');
    spawnBurst('🐾', 4);
    act((p) => applyCare(p, me, 'walk', { walk: id, score: r.score, found: r.found, pottied: r.pottied, duo }));
  };

  /* ───── Мини-игра «Поймай игрушку» (на весь экран) ───── */
  const [playing, setPlaying] = useState(false);
  const [toyPos, setToyPos] = useState({ x: 50, y: 45 });
  const [golden, setGolden] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [playLeft, setPlayLeft] = useState(PLAY_SECONDS);
  const [result, setResult] = useState<{ score: number; duo: boolean; record: boolean; stars: number } | null>(null);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const hitSinceJump = useRef(true);

  useScrollLock(
    playing || Boolean(result) || Boolean(celebrate) || Boolean(other) || Boolean(release) || Boolean(care) || Boolean(walk) || Boolean(walkRes)
  );

  const jumpToy = () => {
    setToyPos({ x: 16 + Math.random() * 68, y: 18 + Math.random() * 58 });
    setGolden(Math.random() < 0.18);
  };

  const startPlay = () => {
    if (!pet) return;
    setShowTreats(false);
    setShowCustom(false);
    setInvite(null);
    setResult(null);
    scoreRef.current = 0;
    comboRef.current = 0;
    hitSinceJump.current = true;
    setScore(0);
    setCombo(0);
    setPlayLeft(PLAY_SECONDS);
    jumpToy();
    setPlaying(true);
    signal({ kind: 'play' });
    tell('play', 'Со мной хотят поиграть — заходи, сыграем вдвоём! 🎾');
  };

  const finishPlay = (sc?: number) => {
    setPlaying(false);
    const s = sc ?? scoreRef.current;
    const duo = Date.now() - partnerAt.current.play < 45_000;
    if (duo) partnerAt.current.play = 0;
    const bestNow = (draftRef.current ?? savedRef.current)?.best ?? 0;
    setResult({
      score: s,
      duo,
      record: s > 0 && s > bestNow,
      stars: s >= 26 ? 3 : s >= 16 ? 2 : s >= 8 ? 1 : 0,
    });
    triggerReaction('love');
    spawnBurst('✨', 4);
    act((p) => applyCare(p, me, 'play', { score: s, duo }));
  };

  useEffect(() => {
    if (!playing) return;
    const jump = setInterval(() => {
      if (!hitSinceJump.current) {
        comboRef.current = 0;
        setCombo(0);
      }
      hitSinceJump.current = false;
      jumpToy();
    }, 950);
    const tick = setInterval(() => setPlayLeft((s) => s - 1), 1000);
    return () => {
      clearInterval(jump);
      clearInterval(tick);
    };
  }, [playing]);

  useEffect(() => {
    if (playing && playLeft <= 0) finishPlay();
  }, [playLeft, playing]);

  const hitToy = () => {
    hitSinceJump.current = true;
    const c = comboRef.current + 1;
    comboRef.current = c;
    setCombo(c);
    const gain = (golden ? 3 : 1) * (1 + Math.min(2, Math.floor(c / 4)));
    scoreRef.current += gain;
    setScore(scoreRef.current);
    spawnBurst(golden ? '🌟' : '⭐', 1);
    buzz(8);
    jumpToy();
  };

  const launchGame = (kind: GameKind) => {
    setShowGames(false);
    if (kind === 'toy') return startPlay();
    setShowTreats(false);
    setShowCustom(false);
    setInvite(null);
    setResult(null);
    setOther(kind);
    signal({ kind: 'play' });
    tell('play', 'Со мной хотят поиграть — заходи, сыграем вдвоём! 🎾');
  };

  const endOther = (s: number) => {
    setOther(null);
    finishPlay(s);
  };

  /** Отпустить питомца на волю: он пропадает у обоих, можно завести нового */
  const doRelease = () => {
    setRelease('bye');
    const nm = pet?.name ?? '';
    setTimeout(async () => {
      pending.current = [];
      if (saveTimer.current) clearTimeout(saveTimer.current);
      try {
        const { error } = await sb.from('settings').upsert({ key: 'pet_state', value: '' });
        if (error) throw error;
        tell('release', `${nm} убежал на волю 🕊️ Можно завести нового!`);
        await reload();
        roomSocket.broadcastSync('settings');
      } catch {
        flash('Не получилось отпустить — проверь сеть');
      }
      draftRef.current = null;
      setDraft(null);
      setRelease(null);
    }, 2300);
  };

  const closeGame = () => {
    setCare(null);
    setWalkRes(null);
    setPlaying(false);
    setOther(null);
    setResult(null);
  };

  const missTap = () => {
    comboRef.current = 0;
    setCombo(0);
  };

  /* ───── Праздники: новый уровень / награда — видно обоим ───── */
  const seen = useRef<{ level: number; ach: number } | null>(null);
  useEffect(() => {
    if (!pet) {
      seen.current = null;
      return;
    }
    const cur = { level: levelOf(pet.xp), ach: pet.ach.length };
    const prev = seen.current;
    seen.current = cur;
    if (!prev) return;
    if (cur.level > prev.level) {
      const opened = [
        ...ACCESSORIES.filter((a) => a.minLevel === cur.level).map((a) => a.emoji),
        ...OUTFITS.filter((a) => a.minLevel === cur.level).map((a) => a.emoji),
        ...FOODS.filter((f) => f.minLevel === cur.level).map((f) => f.emoji),
        ...ROOM_ITEMS.filter((r) => r.level === cur.level).map((r) => r.emoji),
      ];
      setCelebrate({
        title: `Уровень ${cur.level}!`,
        sub: opened.length ? `Открыто: ${opened.join(' ')}` : `${pet.name} вырос и любит вас ещё сильнее`,
      });
    } else if (cur.ach > prev.ach) {
      const a = ACHIEVEMENTS.find((x) => x.id === pet.ach[pet.ach.length - 1]);
      if (a) flash(`🏆 Награда: ${a.emoji} ${a.label}`);
    }
  }, [pet?.xp, pet?.ach.length]);

  /* ───── Вылупление и новые стадии роста ───── */
  const eggNow = pet ? isEggAt(pet, now) : false;
  const stageNow = pet && !eggNow ? stageInfo(pet, now).stage.id : null;
  const seenGrow = useRef<{ egg: boolean; stage: string | null } | null>(null);
  useEffect(() => {
    if (!pet) {
      seenGrow.current = null;
      return;
    }
    const prev = seenGrow.current;
    seenGrow.current = { egg: eggNow, stage: stageNow };
    if (!prev) return;
    if (prev.egg && !eggNow) {
      buzz(60);
      setCelebrate({ title: 'Вылупился! 🐣', sub: `Встречайте: ${pet.name}. Теперь он будет расти вместе с вами` });
    } else if (stageNow && prev.stage && stageNow !== prev.stage) {
      const st = STAGES.find((x) => x.id === stageNow)!;
      setCelebrate({ title: `${st.emoji} ${st.label}!`, sub: `${pet.name} подрос` });
    }
  }, [eggNow, stageNow]); // eslint-disable-line

  useEffect(() => {
    if (!celebrate) return;
    const t = setTimeout(() => setCelebrate(null), 5200);
    return () => clearTimeout(t);
  }, [celebrate]);

  /* ───── Реплики питомца ───── */
  const bubbleCtx = useRef({ pet, partnerHere });
  bubbleCtx.current = { pet, partnerHere };
  useEffect(() => {
    const say = () => {
      const { pet: p, partnerHere: both } = bubbleCtx.current;
      if (!p || p.sleeping || isEggAt(p, Date.now())) return;
      const l = computeLiveStats(p, Date.now());
      const snd = SOUND[p.species];
      const pool: string[] = [];
      if (l.hunger < 35) pool.push(`${snd}… пузико урчит 🥺`, 'Кто-нибудь, угостите меня?');
      if (l.energy < 30) pool.push('Глазки слипаются… уложите спать?');
      if (l.potty < 25) pool.push('Мне срочно надо в туалет 🚽', 'Ой-ой, потерплю совсем чуть-чуть…');
      if (l.hygiene < 30) pool.push('Я такой чумазый… искупаешь меня? 🛁');
      if (l.teeth < 30) pool.push('Зубки просят щёточку 🪥');
      if (p.mess > 0) pool.push('Кто-нибудь, уберите за мной 🧹');
      if (l.happiness < 40) pool.push('Мне скучно… поиграем?', 'Погладь меня, пожалуйста');
      if (both) pool.push('Вы оба тут — лучший день! 💞', 'Обнимите меня вдвоём!');
      else pool.push('Позови вторую половинку — вдвоём веселее', 'Без вас обоих тихо…');
      if (p.dq.day === dayKey() && !p.dq.done) pool.push('Сегодня есть задания — глянь ниже 🎁');
      pool.push(`${snd}!`, 'Я вас так люблю ♥');
      setBubble(pool[Math.floor(Math.random() * pool.length)]);
      setTimeout(() => setBubble(null), 4500);
    };
    const first = setTimeout(say, 2500);
    const iv = setInterval(say, 12000);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
    };
  }, []);

  /* ───────────────────── ЕСЛИ ПИТОМЕЦ ЕЩЁ НЕ СОЗДАН ───────────────────── */
  if (!pet) {
    return (
      <section className={card + ' grid gap-4'}>
        <style>{`
          @keyframes pet-breathe { 0%,100%{transform:scaleY(1)} 50%{transform:scaleY(1.028)} }
          @keyframes pet-breathe-slow { 0%,100%{transform:scaleY(1)} 50%{transform:scaleY(1.02)} }
          @keyframes pet-tail { 0%,100%{transform:rotate(-5deg)} 50%{transform:rotate(8deg)} }
          @keyframes pet-tail-fast { 0%,100%{transform:rotate(-12deg)} 50%{transform:rotate(14deg)} }
          @keyframes pet-ear-l { 0%,90%,100%{transform:rotate(0deg)} 94%{transform:rotate(-7deg)} }
          @keyframes pet-ear-r { 0%,86%,100%{transform:rotate(0deg)} 91%{transform:rotate(7deg)} }
          @keyframes pet-blink { 0%,94%,100%{transform:scaleY(1)} 97%{transform:scaleY(0.08)} }
        `}</style>

        <PageGuide page="petStart" />

        <div className="text-center">
          <p className="font-hand text-3xl text-coral">🐾 Наш питомец</p>
          <p className="mt-0.5 text-xs text-lilac/65">
            Выберите малыша вдвоём: сначала будет яйцо, грейте его вместе — и он вылупится и начнёт расти
          </p>
        </div>

        <div
          style={{
            background:
              'radial-gradient(110% 100% at 50% 0%, rgba(255, 183, 77, 0.22) 0%, rgba(35, 22, 58, 0.9) 70%)',
          }}
          className="rounded-3xl pt-4 pb-2 ring-1 ring-white/10"
        >
          <CutePetAvatar species={newSpecies} coat={newCoat} accessory="bell" mood="happy" squish={false} />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(SPECIES_META) as Species[]).map((sp) => {
            const active = newSpecies === sp;
            return (
              <button
                key={sp}
                type="button"
                onClick={() => handleSelectSpecies(sp)}
                className={`grid justify-items-center gap-1 rounded-2xl py-2.5 text-xs ring-1 transition active:scale-95 ${
                  active
                    ? 'bg-coral/20 font-semibold text-lilac ring-coral/60'
                    : 'bg-ink/50 text-lilac/65 ring-white/10'
                }`}
              >
                <span className="text-xl">{SPECIES_META[sp].emoji}</span>
                <span>{SPECIES_META[sp].label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-ink/50 px-3 py-2.5 ring-1 ring-white/10">
          <span className="text-xs text-lilac/70">Окрас:</span>
          <div className="flex items-center gap-2">
            {(Object.keys(COATS) as CoatId[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewCoat(c)}
                title={COATS[c].label}
                style={{ backgroundColor: COATS[c].swatch }}
                className={`h-7 w-7 rounded-full transition active:scale-90 ${
                  newCoat === c ? 'scale-110 ring-2 ring-gold ring-offset-2 ring-offset-ink' : 'opacity-80'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs text-lilac/65">Как назовём?</label>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={18}
            placeholder="Имя питомца"
            className="rounded-2xl bg-ink/60 px-4 py-2.5 text-base text-lilac outline-none ring-1 ring-white/15 focus:ring-gold/60"
          />
        </div>

        <button
          type="button"
          disabled={creating}
          onClick={() => void handleAdopt()}
          className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-coral to-[#FF9472] py-3 text-sm font-bold text-ink shadow-lg shadow-coral/20 transition active:scale-[0.98] disabled:opacity-50"
        >
          <PawPrint size={16} />
          <span>{creating ? 'Несём яичко...' : `Получить яйцо 🥚 ${newName.trim() || SPECIES_META[newSpecies].defaultName}`}</span>
        </button>
      </section>
    );
  }

  /* ───────────────────── ЯЙЦО: ещё не вылупился ───────────────────── */
  if (eggNow && pet.hatchAt) {
    const left = pet.hatchAt - now;
    const progress = Math.min(1, Math.max(0, 1 - left / EGG_MS));
    const warmEgg = () => {
      buzz(15);
      setSquish(true);
      setTimeout(() => setSquish(false), 360);
      spawnBurst(partnerHere ? '💞' : '🔥', 2);
      const gain = partnerHere ? WARM_MS * 2 : WARM_MS;
      act(
        (p) => ({
          ...p,
          hatchAt: Math.max(Date.now() + 3000, (p.hatchAt ?? Date.now()) - gain),
          updatedAt: Date.now(),
        }),
        1500
      );
    };
    return (
      <section className={card + ' grid gap-3'}>
        <style>{`
          @keyframes pet-egg-wobble {
            0%,100% { transform: rotate(0deg); }
            20% { transform: rotate(-5deg); }
            40% { transform: rotate(4deg); }
            60% { transform: rotate(-2deg); }
            80% { transform: rotate(1deg); }
          }
          @keyframes pet-float-up {
            0% { transform: translateY(0px) scale(0.7); opacity: 0; }
            20% { opacity: 1; }
            100% { transform: translateY(-58px) scale(1.2); opacity: 0; }
          }
        `}</style>

        <PageGuide page="petStart" />

        <div className="text-center">
          <p className="font-hand text-3xl text-coral">🥚 {pet.name}</p>
          <p className="text-[11px] text-lilac/65">
            {progress > 0.88 ? 'Скорлупка трескается… вот-вот!' : progress > 0.5 ? 'Внутри кто-то шевелится' : 'Яичко ждёт вашего тепла'}
          </p>
        </div>

        <button
          type="button"
          onClick={warmEgg}
          style={{
            background:
              'radial-gradient(110% 100% at 50% 0%, rgba(255, 183, 77, 0.22) 0%, rgba(35, 22, 58, 0.9) 70%)',
          }}
          className="relative overflow-hidden rounded-3xl pt-4 pb-2 ring-1 ring-white/10 outline-none touch-manipulation"
        >
          <span className="pointer-events-none absolute top-3 left-3.5 z-10 rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] text-lilac/65 ring-1 ring-white/10">
            Нажимай, чтобы согреть 🔥
          </span>
          <PetEgg coat={pet.coat} progress={progress} shake={squish} />
          {particles.map((pt) => (
            <span
              key={pt.id}
              className="pointer-events-none absolute bottom-24 text-2xl"
              style={{ left: `${pt.x}%`, animation: 'pet-float-up 1.1s ease-out forwards' }}
            >
              {pt.emoji}
            </span>
          ))}
        </button>

        <div className="grid gap-1.5 rounded-2xl bg-ink/50 px-3 py-2.5 ring-1 ring-white/10">
          <div className="flex items-center justify-between text-xs text-lilac/75">
            <span>До рождения</span>
            <span className="font-bold text-gold">{fmtLeft(left)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-[width] duration-500"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <p className="text-[10px] text-lilac/55">
            {partnerHere
              ? 'Вы оба рядом — греете вдвое быстрее 💞'
              : 'Каждое касание приближает рождение. Вдвоём — вдвое быстрее'}
          </p>
        </div>

        {pet.logs.length > 0 && (
          <div className="grid gap-1 rounded-2xl bg-ink/40 px-3 py-2 text-[11px] text-lilac/60 ring-1 ring-white/10">
            {pet.logs.slice(0, 3).map((l) => (
              <p key={l.id} className="truncate">
                <span className="font-semibold text-coral">{l.by === me ? 'Ты' : 'Половинка'}</span> {l.text} · {fmtAgo(l.at, now)}
              </p>
            ))}
          </div>
        )}
      </section>
    );
  }

  /* ───────────────────── ЖИВОЙ ЭКРАН ПИТОМЦА ───────────────────── */
  const live = computeLiveStats(pet, now);
  const grow = stageInfo(pet, now);
  const meta = SPECIES_META[pet.species];

  const hour = new Date(now).getHours();
  const night = pet.sleeping || hour >= 21 || hour < 7;
  const dq = pet.dq.day === dayKey(now) ? pet.dq : freshQuests(dayKey(now));
  const streakNow =
    pet.lastFullDay === dayKey(now) || pet.lastFullDay === dayKey(now - DAY_MS) ? pet.streak : 0;
  const meDid = dq.by.includes(me);
  const partnerDid = dq.by.some((b) => b !== me);
  const petScale = (0.9 + Math.min(live.level, 5) * 0.02) * grow.stage.scale;
  const glowColor =
    partnerHere && !pet.sleeping
      ? 'rgba(255, 107, 139, 0.4)'
      : live.level >= 5
        ? 'rgba(255, 213, 138, 0.22)'
        : 'transparent';
  const nextUnlock = (() => {
    const cand = [
      ...ACCESSORIES.filter((a) => a.minLevel > live.level && a.minLevel < 99).map((a) => ({ level: a.minLevel, emoji: a.emoji })),
      ...OUTFITS.filter((a) => a.minLevel > live.level && a.minLevel < 99).map((a) => ({ level: a.minLevel, emoji: a.emoji })),
      ...FOODS.filter((f) => f.minLevel > live.level).map((f) => ({ level: f.minLevel, emoji: f.emoji })),
      ...ROOM_ITEMS.filter((r) => r.level > live.level).map((r) => ({ level: r.level, emoji: r.emoji })),
    ];
    if (!cand.length) return null;
    const lvl = Math.min(...cand.map((c) => c.level));
    return {
      level: lvl,
      emojis: cand
        .filter((c) => c.level === lvl)
        .map((c) => c.emoji)
        .join(' '),
    };
  })();

  const mood: 'happy' | 'love' | 'sleep' | 'hungry' | 'normal' = pet.sleeping
    ? 'sleep'
    : reaction === 'love'
      ? 'love'
      : reaction === 'eat'
        ? 'happy'
        : live.hunger < 30
          ? 'hungry'
          : live.happiness > 78 || partnerHere
            ? 'happy'
            : 'normal';

  const statusText = pet.sleeping
    ? 'Сладко спит и набирается сил...'
    : reaction === 'love'
      ? 'Мурчит от нежности ♥'
      : reaction === 'eat'
        ? 'Ням-ням, очень вкусно!'
        : live.hunger < 30
          ? 'Проголодался и ждёт вкусняшку'
          : live.potty < 20
            ? 'Топчется на месте — хочет в туалет 🚽'
            : live.hygiene < 25
              ? 'Весь чумазый — пора мыться 🛁'
              : live.teeth < 25
                ? 'Зубки просят щётку 🪥'
                : live.energy < 25
            ? 'Устал, пора укладывать спать'
            : live.happiness < 35
              ? 'Скучает — погладь или поиграй!'
              : partnerHere
                ? 'Вы оба рядом — он сияет ✨'
                : 'Счастлив рядом с вами';

  return (
    <section className={card + ' grid gap-3'}>
      <style>{`
        @keyframes pet-breathe { 0%,100%{transform:scaleY(1)} 50%{transform:scaleY(1.028)} }
        @keyframes pet-breathe-slow { 0%,100%{transform:scaleY(1)} 50%{transform:scaleY(1.02)} }
        @keyframes pet-tail { 0%,100%{transform:rotate(-5deg)} 50%{transform:rotate(8deg)} }
        @keyframes pet-tail-fast { 0%,100%{transform:rotate(-12deg)} 50%{transform:rotate(14deg)} }
        @keyframes pet-ear-l { 0%,90%,100%{transform:rotate(0deg)} 94%{transform:rotate(-7deg)} }
        @keyframes pet-ear-r { 0%,86%,100%{transform:rotate(0deg)} 91%{transform:rotate(7deg)} }
        @keyframes pet-blink { 0%,94%,100%{transform:scaleY(1)} 97%{transform:scaleY(0.08)} }
        @keyframes pet-float-up {
          0% { transform: translateY(0px) scale(0.7); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translateY(-58px) scale(1.2); opacity: 0; }
        }
        @keyframes pet-zzz {
          0% { transform: translate(0, 0) scale(0.75); opacity: 0; }
          30% { opacity: 0.9; }
          100% { transform: translate(14px, -34px) scale(1.15); opacity: 0; }
        }
        @keyframes pet-hop {
          0% { transform: translateY(0); }
          40% { transform: translateY(-14px); }
          100% { transform: translateY(0); }
        }
        @keyframes pet-glow {
          0%,100% { opacity: 0.6; transform: scale(0.94); }
          50% { opacity: 1; transform: scale(1.1); }
        }
        @keyframes pet-leave {
          0% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 0; transform: translate(70px, -50px) scale(0.55); }
        }
        @keyframes pet-twinkle { 0%,100% { opacity: 0.4; } 50% { opacity: 1; } }
        @keyframes pet-pop {
          0% { transform: scale(0.82); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes pet-confetti {
          0% { transform: translateY(-12vh) rotate(0deg); opacity: 1; }
          100% { transform: translateY(112vh) rotate(360deg); opacity: 0.9; }
        }
        @keyframes pet-fade { 0% { opacity: 0; } 100% { opacity: 1; } }
        @keyframes pet-to-toilet {
          0% { transform: translateX(0); }
          26% { transform: translateX(108px); }
          34%, 70% { transform: translateX(108px) translateY(3px) scale(1.03, 0.94); }
          80% { transform: translateX(108px); }
          100% { transform: translateX(0); }
        }
        @keyframes walk-scroll { from { transform: translateX(0); } to { transform: translateX(-360px); } }
        @keyframes walk-drift { from { left: 108%; } to { left: -18%; } }
        @keyframes walk-bob {
          0%,100% { transform: translateY(0) rotate(-1.5deg); }
          50% { transform: translateY(-5px) rotate(1.5deg); }
        }
        @keyframes walk-snow { 0% { transform: translate(0, -10px); } 100% { transform: translate(14px, 290px); } }
        @keyframes walk-wave { 0%,100% { transform: translateX(0); } 50% { transform: translateX(-18px); } }
        @keyframes walk-spin { to { transform: rotate(360deg); } }
        @keyframes walk-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes walk-car { from { transform: translateX(420px); } to { transform: translateX(-120px); } }
        @keyframes bath-drop { 0% { transform: translateY(0); opacity: 0; } 20% { opacity: 1; } 100% { transform: translateY(150px); opacity: 0; } }
      `}</style>

      {/* не перекрываем праздничные окна («Вылупился!», новый уровень) */}
      {!celebrate && !release && <PageGuide page="pets" />}

      {/* Шапка: имя + уровень дружбы + настройки */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate font-hand text-3xl text-coral">{pet.name}</p>
            <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-[11px] font-bold text-gold ring-1 ring-gold/35">
              <Sparkles size={11} />
              <span>Ур. {live.level}</span>
            </span>
            <span
              title={grow.nextIn != null ? `Следующая стадия через ${fmtLeft(grow.nextIn)}` : 'Совсем взрослый'}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-lilac/80 ring-1 ring-white/15"
            >
              {grow.stage.emoji} {grow.stage.label}
              {grow.nextIn != null && <span className="text-lilac/50">· {fmtLeft(grow.nextIn)}</span>}
            </span>
          </div>
          <p className="text-[11px] text-lilac/65">{statusText}</p>
          <div className="mt-1 flex items-center gap-1.5 text-[10px]">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-emerald-300 ring-1 ring-emerald-400/30">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Ты
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ring-1 ${
                partnerHere
                  ? 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30'
                  : 'bg-white/5 text-lilac/40 ring-white/10'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${partnerHere ? 'bg-emerald-400' : 'bg-lilac/30'}`} />
              Половинка{partnerHere ? ' здесь' : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditName(pet.name);
            const open = !showCustom;
            closePanels();
            setShowCustom(open);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-lilac/75 ring-1 ring-white/15 transition hover:bg-white/10 active:scale-95"
          title="Имя, окрас и настройки"
        >
          {showCustom ? <X size={15} /> : <Settings2 size={15} />}
        </button>
      </div>

      {/* Прогресс уровня привязанности */}
      <div className="grid gap-1">
        <div className="flex justify-between text-[10px] text-lilac/50">
          <span>Привязанность пары</span>
          <span>{live.levelPct} / 100 XP</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-coral via-[#FF9E7D] to-gold transition-all duration-500"
            style={{ width: `${live.levelPct}%` }}
          />
        </div>
        {nextUnlock && (
          <p className="text-[10px] text-lilac/40">
            Уровень {nextUnlock.level} откроет: {nextUnlock.emojis}
          </p>
        )}
      </div>

      {/* Панель кастомизации и аксессуаров */}
      {showCustom && (
        <div className="grid gap-3 rounded-2xl bg-ink/70 p-3 ring-1 ring-white/15">
          <div className="flex items-center gap-2">
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={18}
              className="w-full rounded-xl bg-black/35 px-3 py-1.5 text-sm text-lilac outline-none ring-1 ring-white/15 focus:ring-gold/60"
            />
            <button
              type="button"
              onClick={() => {
                const clean = editName.trim();
                if (!clean || clean === pet.name) return;
                act((p) => ({ ...p, name: clean, logs: addLog(p.logs, me, `переименовал(а) в ${clean}`) }));
              }}
              className="flex items-center gap-1 rounded-xl bg-gold/20 px-3 py-1.5 text-xs font-semibold text-gold ring-1 ring-gold/40 active:scale-95"
            >
              <Check size={13} />
              <span>Имя</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              {(Object.keys(COATS) as CoatId[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => act((p) => ({ ...p, coat: c }))}
                  style={{ backgroundColor: COATS[c].swatch }}
                  className={`h-6 w-6 rounded-full ${
                    pet.coat === c ? 'ring-2 ring-gold ring-offset-2 ring-offset-ink' : 'opacity-75'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowCustom(false);
                setRelease('ask');
              }}
              className="flex items-center gap-1 text-[11px] text-lilac/60 hover:text-coral"
            >
              <span>🕊️</span>
              <span>Отпустить на волю</span>
            </button>
          </div>
        </div>
      )}

      {/* ───── КОМНАТЫ ДОМА ───── */}
      <div className="grid grid-cols-4 gap-1.5">
        {ROOMS.map((r) => {
          const active = room === r.id;
          const alert = r.id === 'bath' && (pet.mess > 0 || live.hygiene < 30 || live.potty < 25 || live.teeth < 30);
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoom(r.id)}
              className={`relative flex items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] ring-1 transition active:scale-95 ${
                active ? 'bg-gold/20 font-semibold text-gold ring-gold/45' : 'bg-white/5 text-lilac/70 ring-white/10'
              }`}
            >
              <span>{r.emoji}</span>
              <span>{r.label}</span>
              {alert && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-ink" />}
            </button>
          );
        })}
      </div>

      {/* ───── КОМНАТА С ПИТОМЦЕМ (интерактивная) ───── */}
      <div
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          handlePet(((e.clientX - r.left) / r.width) * 100);
        }}
        style={{
          background: pet.sleeping
            ? 'radial-gradient(120% 105% at 50% 0%, rgba(99, 102, 241, 0.28) 0%, rgba(22, 16, 44, 0.96) 65%, rgba(14, 10, 26, 1) 100%)'
            : 'radial-gradient(120% 105% at 50% 0%, rgba(255, 196, 120, 0.26) 0%, rgba(44, 27, 68, 0.92) 64%, rgba(21, 14, 36, 0.98) 100%)',
        }}
        className="relative flex h-[18rem] cursor-pointer items-end justify-center overflow-hidden rounded-3xl pb-2 ring-1 ring-white/15 select-none"
      >
        <RoomScene
          room={room}
          level={live.level}
          night={night}
          sleeping={pet.sleeping}
          full={live.hunger > 50}
          loo={LOO[pet.species]}
          mess={pet.mess}
          puddle={live.potty <= 3}
          onClean={handleCleanMess}
          onPuddle={handlePuddle}
        />

        {/* Свечение: пара рядом / высокий уровень */}
        <div className="pointer-events-none absolute top-[46%] left-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            className="h-44 w-44 rounded-full blur-3xl"
            style={{ background: glowColor, animation: 'pet-glow 3.2s ease-in-out infinite' }}
          />
        </div>

        {/* Zzz во сне */}
        {pet.sleeping && (
          <>
            <span
              style={{ animation: 'pet-zzz 2.6s ease-out infinite' }}
              className="pointer-events-none absolute top-14 right-28 z-10 font-hand text-xl font-bold text-indigo-200/80"
            >
              z
            </span>
            <span
              style={{ animation: 'pet-zzz 2.6s ease-out 1.1s infinite' }}
              className="pointer-events-none absolute top-10 right-24 z-10 font-hand text-2xl font-bold text-indigo-200/80"
            >
              Z
            </span>
          </>
        )}

        {/* Подсказка погладить */}
        <span className="pointer-events-none absolute top-3 left-3.5 z-10 rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] text-lilac/65 ring-1 ring-white/10">
          {pet.sleeping ? 'Нажми, чтобы разбудить' : 'Погладь меня ♥'}
        </span>

        {/* Сам питомец (растёт с уровнем) */}
        <div className="relative z-[1]" style={{ transform: `scale(${petScale})`, transformOrigin: '50% 92%' }}>
          <div style={hop ? { animation: 'pet-hop 0.45s ease-out' } : potting ? { animation: 'pet-to-toilet 3.2s ease-in-out forwards' } : undefined}>
            <CutePetAvatar
              species={pet.species}
              coat={pet.coat}
              accessory={pet.accessory}
                      outfit={pet.outfit}
              mood={mood}
              squish={squish}
              stage={grow.stage.id}
              dirty={live.hygiene < 35}
            />
          </div>
        </div>

        {/* Всплывающие сердечки и вкусняшки */}
        {particles.map((pt) => (
          <span
            key={pt.id}
            style={{
              left: `${pt.x}%`,
              animation: 'pet-float-up 1.05s ease-out forwards',
            }}
            className="pointer-events-none absolute bottom-24 z-10 text-xl text-coral drop-shadow"
          >
            {pt.emoji}
          </span>
        ))}

        {/* Реплика питомца */}
        {bubble && !pet.sleeping && (
          <div className="pointer-events-none absolute top-[5.6rem] right-2 z-20 max-w-[8.5rem]">
            <div
              style={{ animation: 'pet-pop 0.3s ease-out' }}
              className="rounded-2xl rounded-bl-sm bg-white/90 px-2.5 py-1.5 text-[11px] leading-snug font-medium text-[#2A1B24] shadow-lg"
            >
              {bubble}
            </div>
          </div>
        )}

        {/* Тосты: что делает половинка, награды */}
        {toast && (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-30 flex justify-center px-3">
            <div
              key={toast.id}
              style={{ animation: 'pet-pop 0.25s ease-out' }}
              className="rounded-full bg-ink/85 px-3 py-1.5 text-xs font-medium text-lilac ring-1 ring-gold/40 backdrop-blur"
            >
              {toast.text}
            </div>
          </div>
        )}
      </div>

      {/* ───── 3 ПОКАЗАТЕЛЯ ───── */}
      <div className="grid grid-cols-3 gap-2">
        <StatPill
          icon="🍖"
          label="Сытость"
          value={live.hunger}
          barClass="bg-gradient-to-r from-amber-400 to-gold"
        />
        <StatPill
          icon="💖"
          label="Счастье"
          value={live.happiness}
          barClass="bg-gradient-to-r from-coral to-pink-400"
        />
        <StatPill
          icon="⚡"
          label="Бодрость"
          value={live.energy}
          barClass="bg-gradient-to-r from-sky-400 to-indigo-400"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <StatPill icon="🛁" label="Чистота" value={live.hygiene} barClass="bg-gradient-to-r from-cyan-300 to-sky-400" />
        <StatPill icon="🚽" label="Туалет" value={live.potty} barClass="bg-gradient-to-r from-lime-300 to-emerald-400" />
        <StatPill icon="🦷" label="Зубки" value={live.teeth} barClass="bg-gradient-to-r from-slate-100 to-teal-200" />
      </div>

      {/* ───── КУХНЯ: ВЫБОР ЕДЫ ───── */}
      {showTreats && <FoodPanel species={pet.species} level={live.level} tab={foodTab} setTab={setFoodTab} onFeed={handleFeed} />}

      {showWardrobe && (
        <WardrobePanel
          pet={pet}
          level={live.level}
          onOutfit={(id) => {
            spawnBurst('✨', 3);
            act((p) => ({ ...p, outfit: id }));
          }}
          onAccessory={(id) => {
            spawnBurst('✨', 3);
            act((p) => ({ ...p, accessory: id }));
          }}
        />
      )}

      {showWalks && <WalkPicker pet={pet} partnerLoc={invite?.kind === 'walk' ? (invite.loc ?? null) : null} onGo={startWalk} />}

      {showGames && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-ink/65 p-2.5 ring-1 ring-gold/30">
          {GAMES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => launchGame(g.id)}
              className="flex items-center gap-2 rounded-xl bg-white/5 p-2 text-left ring-1 ring-white/10 transition hover:bg-white/10 active:scale-95"
            >
              <span className="text-2xl">{g.emoji}</span>
              <span className="grid">
                <span className="text-xs font-semibold text-lilac">{g.title}</span>
                <span className="text-[10px] text-lilac/55">{g.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* ───── ПРИГЛАШЕНИЕ ОТ ПОЛОВИНКИ ───── */}
      {invite && (
        <div
          style={{ animation: 'pet-pop 0.25s ease-out' }}
          className="flex items-center justify-between gap-2 rounded-2xl bg-coral/15 px-3 py-2 text-xs text-lilac ring-1 ring-coral/40"
        >
          <span>
            💞 Половинка зовёт{' '}
            {invite.kind === 'hug'
              ? 'обниматься'
              : invite.kind === 'play'
                ? 'играть'
                : `гулять: ${invite.loc ? WALK_BY[invite.loc].emoji + ' ' + WALK_BY[invite.loc].title : ''}`}
            !
          </span>
          <button
            type="button"
            onClick={() => (invite.kind === 'hug' ? handleHug() : invite.kind === 'play' ? startPlay() : startWalk(invite.loc ?? 'park'))}
            className="shrink-0 rounded-xl bg-coral px-3 py-1 font-semibold text-ink active:scale-95"
          >
            Присоединиться
          </button>
        </div>
      )}

      {/* ───── КНОПКИ ЗАБОТЫ ───── */}
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => handlePet()}
          className="grid justify-items-center gap-1 rounded-2xl bg-coral/15 px-0.5 py-2.5 text-[11px] font-medium text-coral ring-1 ring-coral/35 transition active:scale-95"
        >
          <Heart size={16} className="fill-coral/40" />
          <span>Погладить</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const open = !showTreats;
            closePanels();
            setShowTreats(open);
            if (open) setRoom('kitchen');
          }}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            showTreats
              ? 'bg-gold/25 text-gold ring-gold/50'
              : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          <Utensils size={16} />
          <span>Покормить</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const open = !showGames;
            closePanels();
            setShowGames(open);
            if (open) setRoom('living');
          }}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            showGames ? 'bg-gold/25 text-gold ring-gold/50' : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          <Gamepad2 size={16} />
          <span>Поиграть</span>
        </button>

        <button
          type="button"
          onClick={handleHug}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            partnerHere
              ? 'bg-coral/25 text-coral ring-coral/60'
              : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          <HeartHandshake size={16} />
          <span>Обнять</span>
        </button>

        <button
          type="button"
          onClick={handleToggleSleep}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            pet.sleeping
              ? 'bg-indigo-500/25 text-indigo-200 ring-indigo-400/45'
              : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          {pet.sleeping ? <Sun size={16} /> : <Moon size={16} />}
          <span>{pet.sleeping ? 'Разбудить' : 'Спать'}</span>
        </button>
      </div>

      {/* ───── УХОД И ПРОГУЛКИ ───── */}
      <div className="grid grid-cols-5 gap-1.5">
        {(
          [
            ['🛁', 'Купать', () => startCare('bath'), false],
            ['🪥', 'Зубки', () => startCare('teeth'), false],
            ['🚽', 'Туалет', handlePotty, potting],
            [
              '🌳',
              'Гулять',
              () => {
                const open = !showWalks;
                closePanels();
                setShowWalks(open);
              },
              showWalks,
            ],
            [
              '👕',
              'Гардероб',
              () => {
                const open = !showWardrobe;
                closePanels();
                setShowWardrobe(open);
              },
              showWardrobe,
            ],
          ] as [string, string, () => void, boolean][]
        ).map(([emoji, label, fn, on]) => (
          <button
            key={label}
            type="button"
            onClick={fn}
            className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
              on ? 'bg-gold/25 text-gold ring-gold/50' : 'bg-white/5 text-lilac/85 ring-white/15'
            }`}
          >
            <span className="text-base leading-none">{emoji}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ───── ЗАДАНИЯ ДНЯ (общие на двоих) + НАГРАДЫ ───── */}
      <div className="grid gap-2 rounded-2xl bg-ink/45 p-3 ring-1 ring-white/10">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-lilac/60">🎁 Задания дня — на двоих</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-gold ring-1 ring-gold/30">
            <Flame size={11} />
            {streakNow} дн
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {QUEST_ROWS.map((q) => {
            const goal = QUEST_GOALS[q.key];
            const v = Math.min(dq[q.key], goal);
            const ok = v >= goal;
            return (
              <div
                key={q.key}
                className={`grid gap-1 rounded-xl p-2 ring-1 ${
                  ok ? 'bg-emerald-400/15 ring-emerald-400/35' : 'bg-white/5 ring-white/10'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-lilac/80">
                  <span>{ok ? '✅' : q.emoji}</span>
                  <span className="font-bold tabular-nums">
                    {v}/{goal}
                  </span>
                </div>
                <span className="text-[10px] text-lilac/60">{q.label}</span>
                <div className="h-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gold transition-all duration-500"
                    style={{ width: `${(v / goal) * 100}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[10px] text-lilac/50">
          {dq.done
            ? `🎉 Награда получена!${dq.by.length >= 2 ? ' Справились вместе 💞' : ''}`
            : 'Награда: 30 XP, а если заботятся оба — 60 💞'}
          {' · '}Ты {meDid ? '✅' : '⏳'} · Половинка {partnerDid ? '✅' : '⏳'}
        </p>

        <button
          type="button"
          onClick={() => setShowAch((v) => !v)}
          className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-lilac/60"
        >
          <span className="flex items-center gap-1.5">
            <Trophy size={12} className="text-gold" />
            Награды {pet.ach.length}/{ACHIEVEMENTS.length}
          </span>
          <span className="text-lilac/40">{showAch ? 'скрыть' : 'показать'}</span>
        </button>

        {showAch && (
          <div className="grid grid-cols-4 gap-1.5">
            {ACHIEVEMENTS.map((a) => {
              const has = pet.ach.includes(a.id);
              return (
                <div
                  key={a.id}
                  className={`grid justify-items-center gap-0.5 rounded-xl py-2 text-center ring-1 ${
                    has ? 'bg-gold/15 ring-gold/35' : 'bg-black/25 opacity-50 ring-white/10 grayscale'
                  }`}
                >
                  <span className="text-xl">{a.emoji}</span>
                  <span className="px-1 text-[9px] leading-tight text-lilac/80">{a.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ───── ДНЕВНИК ЗАБОТЫ ПАРЫ ───── */}
      {pet.logs.length > 0 && (
        <div className="grid gap-1.5 rounded-2xl bg-ink/45 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-lilac/60">
            <Crown size={12} className="text-gold" />
            <span>Дневник заботы</span>
          </div>
          <div className="grid gap-1">
            {pet.logs.slice(0, 5).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-lilac/80">
                  <span className="font-semibold text-coral">{item.by === me ? 'Ты' : 'Половинка'}</span>{' '}
                  {item.text}
                </span>
                <span className="shrink-0 text-[10px] text-lilac/40">{fmtAgo(item.at, now)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ───── МИНИ-ИГРА НА ВЕСЬ ЭКРАН ───── */}
      {(playing || result || other || care || walk || walkRes) && (
        <Portal>
          <div
            className="fixed inset-0 z-[90] grid place-items-center bg-black/75 px-4 backdrop-blur-sm"
            style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {!walk && (
            <button
              type="button"
              onClick={closeGame}
              aria-label="Выйти из игры"
              style={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
              className="absolute right-4 rounded-full bg-white/10 p-2 text-lilac/80 ring-1 ring-white/20 active:scale-90"
            >
              <X size={18} />
            </button>
            )}
            {care ? (
              <div className="w-full max-w-sm">
                {care === 'bath' && (
                  <BathGame
                    species={pet.species}
                    coat={pet.coat}
                    accessory={pet.accessory}
                    outfit={pet.outfit}
                    dirty={live.hygiene < 60}
                    onDone={finishCare}
                  />
                )}
                {care === 'teeth' && <TeethGame teeth={live.teeth} onDone={finishCare} />}
              </div>
            ) : walk ? (
              <div className="w-full max-w-sm">
                <WalkGame
                  walk={WALK_BY[walk.id]}
                  species={pet.species}
                  coat={pet.coat}
                  accessory={pet.accessory}
                  outfit={pet.outfit}
                  tod={todOf(hour)}
                  needPotty={live.potty < 70}
                  duo={walk.duo}
                  finds={findsOf(walk.id)
                    .map((f) => f.id)
                    .filter((id) => !pet.found.includes(id))}
                  onDone={finishWalk}
                  onCancel={() => setWalk(null)}
                />
              </div>
            ) : walkRes ? (
              <div
                style={{ animation: 'pet-pop 0.3s ease-out' }}
                className="w-full max-w-xs rounded-3xl bg-[#1E1430] p-5 text-center ring-1 ring-white/15"
              >
                <p className="font-hand text-4xl text-coral">Отличная прогулка!</p>
                <p className="mt-0.5 text-xs text-lilac/60">
                  {WALK_BY[walkRes.loc].emoji} {WALK_BY[walkRes.loc].title}
                </p>
                <div className="my-2 text-3xl">{walkRes.stars ? '⭐'.repeat(walkRes.stars) : '🙂'}</div>
                <p className="text-sm text-lilac">
                  Встреч и находок: <b className="text-gold">{walkRes.score}</b>
                </p>
                {walkRes.found && (
                  <p className="mt-1 rounded-xl bg-gold/15 px-2 py-1 text-xs text-gold ring-1 ring-gold/30">
                    🎁 Нашли: {itemLabel(walkRes.found)} — смотри в гардеробе!
                  </p>
                )}
                {walkRes.cozy && <p className="mt-1 text-xs text-coral">👗 {WALK_BY[walkRes.loc].cozyText} +настроение</p>}
                {walkRes.loc === 'winter' && !walkRes.cozy && (
                  <p className="mt-1 text-xs text-sky-300">🥶 Было прохладно — в следующий раз оденьте потеплее</p>
                )}
                {walkRes.loc === 'fair' && <p className="mt-1 text-[11px] text-lilac/60">🦷 Сладости с ярмарки чуть испортили зубки</p>}
                {walkRes.duo && <p className="mt-1 text-xs text-coral">Гуляли вместе — бонус за дуэт 💞</p>}
                <button
                  type="button"
                  onClick={() => setWalkRes(null)}
                  className="mt-4 w-full rounded-2xl bg-gradient-to-r from-coral to-[#FF9472] py-2.5 text-sm font-bold text-ink active:scale-[0.98]"
                >
                  Домой 🏠
                </button>
              </div>
            ) : other ? (
              <div className="w-full max-w-sm">
                {other === 'cups' && <CupsGame treat={meta.treats[0].emoji} onDone={endOther} />}
                {other === 'memory' && <MemoryGame onDone={endOther} />}
                {other === 'rain' && <RainGame good={meta.treats.map((t) => t.emoji)} onDone={endOther} />}
              </div>
            ) : playing ? (
              <div className="w-full max-w-sm">
                <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
                  <span>
                    {meta.toy} Очки: {score}
                  </span>
                  {combo >= 4 && <span className="text-coral">Комбо ×{1 + Math.min(2, Math.floor(combo / 4))}</span>}
                  <span>{Math.max(0, playLeft)}с</span>
                </div>
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-all duration-1000 ease-linear"
                    style={{ width: `${(Math.max(0, playLeft) / PLAY_SECONDS) * 100}%` }}
                  />
                </div>
                <div
                  onPointerDown={missTap}
                  style={{
                    background:
                      'radial-gradient(120% 105% at 50% 0%, rgba(255, 196, 120, 0.26) 0%, rgba(44, 27, 68, 0.95) 64%, rgba(21, 14, 36, 1) 100%)',
                  }}
                  className="relative h-[22rem] touch-manipulation overflow-hidden rounded-3xl ring-1 ring-white/20 select-none"
                >
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 origin-bottom scale-75">
                    <CutePetAvatar
                      species={pet.species}
                      coat={pet.coat}
                      accessory={pet.accessory}
                      outfit={pet.outfit}
                      mood="happy"
                      squish={false}
                    />
                  </div>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      hitToy();
                    }}
                    style={{ left: `${toyPos.x}%`, top: `${toyPos.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-3 shadow-lg ring-2 transition-all duration-200 active:scale-75 ${
                      golden
                        ? 'bg-amber-300/25 text-4xl ring-amber-300'
                        : 'bg-white/15 text-3xl ring-gold/60'
                    }`}
                  >
                    {golden ? '🌟' : meta.toy}
                  </button>
                </div>
                <p className="mt-2 text-center text-[11px] text-lilac/60">
                  {Date.now() - partnerAt.current.play < 20_000
                    ? 'Половинка тоже играет — будет бонус за игру вдвоём 💞'
                    : 'Лови игрушку! 🌟 даёт x3, комбо растёт, если не мазать'}
                </p>
              </div>
            ) : (
              result && (
                <div
                  style={{ animation: 'pet-pop 0.3s ease-out' }}
                  className="w-full max-w-xs rounded-3xl bg-[#1E1430] p-5 text-center ring-1 ring-white/15"
                >
                  <p className="font-hand text-4xl text-coral">{result.record ? 'Новый рекорд!' : 'Отлично!'}</p>
                  <div className="my-2 text-3xl">{result.stars ? '⭐'.repeat(result.stars) : '🙂'}</div>
                  <p className="text-sm text-lilac">
                    Очков: <b className="text-gold">{result.score}</b> · рекорд пары{' '}
                    <b className="text-gold">{Math.max(pet.best, result.score)}</b>
                  </p>
                  {result.duo && <p className="mt-1 text-xs text-coral">Играли вместе — бонус за дуэт 💞</p>}
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="mt-4 w-full rounded-2xl bg-gradient-to-r from-coral to-[#FF9472] py-2.5 text-sm font-bold text-ink active:scale-[0.98]"
                  >
                    Ура!
                  </button>
                </div>
              )
            )}
          </div>
        </Portal>
      )}

      {/* ───── ОТПУСТИТЬ ПИТОМЦА ───── */}
      {release && (
        <Portal>
          <div className="fixed inset-0 z-[96] grid place-items-center bg-black/75 px-6 backdrop-blur-sm">
            <div
              style={{ animation: 'pet-pop 0.3s ease-out' }}
              className="w-full max-w-xs rounded-3xl bg-[#1E1430] p-6 text-center ring-1 ring-white/15"
            >
              <div
                className="-my-3 origin-center scale-75"
                style={release === 'bye' ? { animation: 'pet-leave 2.2s ease-in forwards' } : undefined}
              >
                <CutePetAvatar
                  species={pet.species}
                  coat={pet.coat}
                  accessory={pet.accessory}
                      outfit={pet.outfit}
                  mood={release === 'bye' ? 'happy' : 'normal'}
                  squish={false}
                />
              </div>
              {release === 'ask' ? (
                <>
                  <p className="font-hand text-4xl text-coral">Отпустить {pet.name}?</p>
                  <p className="mt-2 text-xs leading-relaxed text-lilac/70">
                    Он убежит на волю у вас обоих. Уровень, комната и награды пропадут, а вы сможете выбрать нового малыша.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRelease(null)}
                      className="rounded-2xl bg-white/10 py-2.5 text-sm font-semibold text-lilac ring-1 ring-white/15 active:scale-95"
                    >
                      Оставить
                    </button>
                    <button
                      type="button"
                      onClick={doRelease}
                      className="rounded-2xl bg-coral py-2.5 text-sm font-bold text-ink active:scale-95"
                    >
                      Отпустить
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-hand text-4xl text-gold">Беги, {pet.name}…</p>
                  <p className="mt-2 text-xs text-lilac/70">Спасибо, что был с вами 🕊️</p>
                </>
              )}
            </div>
          </div>
        </Portal>
      )}

      {/* ───── ПРАЗДНИК: новый уровень ───── */}
      {celebrate && (
        <Portal>
          <div
            onClick={() => setCelebrate(null)}
            className="fixed inset-0 z-[95] grid place-items-center overflow-hidden bg-black/70 px-6 backdrop-blur-sm"
          >
            {Array.from({ length: 22 }, (_, i) => (
              <span
                key={i}
                className="pointer-events-none absolute top-0 text-2xl"
                style={{
                  left: `${(i * 37) % 100}%`,
                  animation: `pet-confetti ${2.4 + (i % 5) * 0.35}s linear ${(i % 7) * 0.15}s infinite`,
                }}
              >
                {['🎉', '✨', '💖', '⭐', '🎊'][i % 5]}
              </span>
            ))}
            <div
              style={{ animation: 'pet-pop 0.35s ease-out' }}
              className="relative w-full max-w-xs rounded-3xl bg-[#1E1430] p-6 text-center ring-1 ring-gold/40"
            >
              <div className="-my-3 origin-center scale-75">
                <CutePetAvatar
                  species={pet.species}
                  coat={pet.coat}
                  accessory={pet.accessory}
                      outfit={pet.outfit}
                  mood="love"
                  squish={false}
                />
              </div>
              <p className="font-hand text-5xl text-gold">{celebrate.title}</p>
              <p className="mt-1 text-sm text-lilac/80">{celebrate.sub}</p>
              <p className="mt-3 text-[11px] text-lilac/45">Нажми, чтобы закрыть</p>
            </div>
          </div>
        </Portal>
      )}
    </section>
  );
}