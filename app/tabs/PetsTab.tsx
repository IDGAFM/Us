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

interface Props {
  me: string;
  cfg: Record<string, string>;
  reload: () => Promise<unknown>;
}

type Species = 'cat' | 'dog' | 'bunny' | 'fox';
type CoatId = 'cream' | 'ginger' | 'choco' | 'gray';
type AccessoryId = 'none' | 'bell' | 'bow' | 'scarf' | 'glasses' | 'crown' | 'shades' | 'flower';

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
  xp: number;
  sleeping: boolean;
  updatedAt: number;
  createdAt: number;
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
}

interface DailyQuests {
  day: string;
  pet: number;
  feed: number;
  play: number;
  by: string[]; // кто сегодня заботился
  done: boolean;
}

type Act = (p: PetState) => PetState;
type CareKind = 'pet' | 'feed' | 'play' | 'sleep' | 'hug';
interface Treat {
  emoji: string;
  label: string;
  bonus: number;
}
interface CareOpts {
  treat?: Treat;
  score?: number;
  duo?: boolean;
  sleep?: boolean;
}

/** Живой сигнал партнёру (broadcast, в БД не пишется) */
interface Signal {
  by: string;
  kind: 'pet' | 'feed' | 'hug' | 'play';
  emoji?: string;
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

const ACCESSORIES: { id: AccessoryId; label: string; emoji: string; minLevel: number }[] = [
  { id: 'none', label: 'Без всего', emoji: '✨', minLevel: 1 },
  { id: 'bell', label: 'Бубенчик', emoji: '🔔', minLevel: 1 },
  { id: 'bow', label: 'Бантик', emoji: '🎀', minLevel: 2 },
  { id: 'scarf', label: 'Шарфик', emoji: '🧣', minLevel: 3 },
  { id: 'glasses', label: 'Очки', emoji: '👓', minLevel: 4 },
  { id: 'crown', label: 'Корона', emoji: '👑', minLevel: 5 },
  { id: 'shades', label: 'Очки-звёзды', emoji: '😎', minLevel: 6 },
  { id: 'flower', label: 'Цветочек', emoji: '🌸', minLevel: 7 },
];

const clamp = (v: number) => Math.max(0, Math.min(100, v));

/* ───────────────────── ОБЩАЯ ЛОГИКА (чистые функции) ───────────────────── */
const DAY_MS = 86_400_000;
const PLAY_SECONDS = 12;

const SOUND: Record<Species, string> = { cat: 'Мяу', dog: 'Гав', bunny: '*шмыг-шмыг*', fox: 'Тяф' };

const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const levelOf = (xp: number) => Math.max(1, Math.floor(xp / 100) + 1);

const QUEST_GOALS = { pet: 5, feed: 2, play: 1 } as const;
type QuestKey = keyof typeof QUEST_GOALS;
const QUEST_ROWS: { key: QuestKey; emoji: string; label: string }[] = [
  { key: 'pet', emoji: '🤲', label: 'Погладить' },
  { key: 'feed', emoji: '🍽️', label: 'Покормить' },
  { key: 'play', emoji: '🎾', label: 'Поиграть' },
];

const freshQuests = (day = dayKey()): DailyQuests => ({ day, pet: 0, feed: 0, play: 0, by: [], done: false });
const emptyCounts = (): PetCounts => ({ pet: 0, feed: 0, play: 0, sleep: 0, duo: 0 });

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
];

const addLog = (logs: PetLog[], by: string, text: string): PetLog[] => [
  { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, by, text, at: Date.now() },
  ...logs.slice(0, 7),
];

/** Применяет «прошедшее время» к показателям и сдвигает метку времени */
function withLive(p: PetState, now: number): PetState {
  const l = computeLiveStats(p, now);
  return { ...p, hunger: l.hunger, happiness: l.happiness, energy: l.energy, updatedAt: now };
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
        happiness: clamp(p.happiness + 6),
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
      xp: typeof o.xp === 'number' ? o.xp : 0,
      sleeping: Boolean(o.sleeping),
      updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : Date.now(),
      createdAt: typeof o.createdAt === 'number' ? o.createdAt : Date.now(),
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
  const hours = Math.max(0, (now - pet.updatedAt) / (1000 * 60 * 60));
  const hunger = clamp(pet.hunger - hours * 4.2);
  const happiness = clamp(pet.happiness - hours * (pet.sleeping ? 1.4 : 3.4));
  const energy = pet.sleeping
    ? clamp(pet.energy + hours * 38)
    : clamp(pet.energy - hours * 3.2);
  const level = Math.max(1, Math.floor(pet.xp / 100) + 1);
  const levelPct = pet.xp % 100;
  return { hunger, happiness, energy, level, levelPct };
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

const EYE_STYLE: Record<Species, { iris: [string, string] }> = {
  cat: { iris: ['#D8F59A', '#4E9A55'] }, // зелёные
  dog: { iris: ['#B07A4F', '#4A2C1C'] }, // карие
  bunny: { iris: ['#6B4A5E', '#1F141B'] }, // тёмные бусинки
  fox: { iris: ['#FFE08A', '#D98A1C'] }, // янтарные
};

function CutePetAvatar({
  species,
  coat,
  accessory,
  mood,
  squish,
}: {
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  mood: 'happy' | 'love' | 'sleep' | 'hungry' | 'normal';
  squish: boolean;
}) {
  // Уникальные id градиентов: иначе несколько аватаров на странице берут цвета у первого SVG
  const uid = useRef(`pet${Math.random().toString(36).slice(2, 9)}`).current;
  const g = (n: string) => `${uid}-${n}`;
  const url = (n: string) => `url(#${g(n)})`;

  const p = COATS[coat];
  const isFox = species === 'fox';
  const isDog = species === 'dog';
  const isBunny = species === 'bunny';
  const isCat = species === 'cat';
  const joyful = mood === 'happy' || mood === 'love';

  const bodyTop = isFox && coat === 'ginger' ? '#FF8C42' : p.mainTop;
  const bodyBottom = isFox && coat === 'ginger' ? '#C94E18' : p.mainBottom;
  const white = '#FFFDF9';
  const bellyFill = isFox || isDog ? white : p.belly;
  const dark = '#2A1B24';
  const foxDark = '#3B2820';

  // Позиции глаз и румянца по видам
  const eyeY = isFox ? 84 : isBunny ? 86 : 83;
  const eyeX = isFox ? 88 : isBunny ? 89 : 87;
  const blush = isFox
    ? { x: 80, y: 97 }
    : isBunny
      ? { x: 78, y: 99 }
      : isDog
        ? { x: 74, y: 95 }
        : { x: 73, y: 94 };

  /* ── ХВОСТ ── */
  const tailOrigin = isCat ? '146px 166px' : isFox ? '142px 160px' : isDog ? '150px 154px' : '152px 152px';
  const tail = (
    <>
      {isCat && (
        <g>
          <path
            d="M 146 166 C 184 166, 192 136, 180 114 C 172 100, 180 86, 192 92"
            fill="none"
            stroke={url('body')}
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 146 166 C 184 166, 192 136, 180 114 C 172 100, 180 86, 192 92"
            fill="none"
            stroke={p.accent}
            strokeWidth="14"
            strokeDasharray="4 10"
            opacity="0.4"
          />
        </g>
      )}
      {isFox && (
        <g>
          <path d="M 138 162 C 190 170, 214 128, 198 92 C 186 68, 154 80, 148 122 Z" fill={url('body')} />
          <path d="M 198 92 C 192 74, 172 74, 164 88 C 174 98, 188 102, 202 104 C 202 99, 200 95, 198 92 Z" fill={white} />
        </g>
      )}
      {isDog && (
        <g>
          <ellipse cx="156" cy="146" rx="15" ry="11" transform="rotate(-28 156 146)" fill={url('body')} />
          <ellipse cx="163" cy="141" rx="7" ry="5.5" transform="rotate(-28 163 141)" fill={white} />
        </g>
      )}
      {isBunny && (
        <g>
          <circle cx="154" cy="152" r="15" fill={white} />
          <circle cx="160" cy="146" r="8" fill="#FFFFFF" />
        </g>
      )}
    </>
  );

  /* ── ТЕЛО ── */
  const bodyPath = isDog
    ? 'M 56 158 C 54 128, 78 112, 110 112 C 142 112, 166 128, 164 158 C 162 176, 140 183, 110 183 C 80 183, 58 176, 56 158 Z'
    : isBunny
      ? 'M 66 150 C 66 122, 86 110, 110 110 C 134 110, 154 122, 154 150 C 154 172, 136 183, 110 183 C 84 183, 66 172, 66 150 Z'
      : isFox
        ? 'M 74 154 C 72 126, 88 110, 110 110 C 132 110, 148 126, 146 154 C 144 174, 130 182, 110 182 C 90 182, 76 174, 74 154 Z'
        : 'M 66 152 C 64 124, 82 108, 110 108 C 138 108, 156 124, 154 152 C 152 174, 134 182, 110 182 C 86 182, 68 174, 66 152 Z';

  const hindFeet = isBunny ? (
    <g>
      <ellipse cx="76" cy="178" rx="24" ry="8.5" fill={bodyBottom} />
      <ellipse cx="144" cy="178" rx="24" ry="8.5" fill={bodyBottom} />
      <ellipse cx="68" cy="179" rx="12" ry="5" fill={white} />
      <ellipse cx="152" cy="179" rx="12" ry="5" fill={white} />
      {[62, 68, 74].map((x) => (
        <circle key={x} cx={x} cy="178.5" r="1.6" fill={p.earInner} />
      ))}
      {[146, 152, 158].map((x) => (
        <circle key={x} cx={x} cy="178.5" r="1.6" fill={p.earInner} />
      ))}
    </g>
  ) : isDog ? (
    <g>
      <ellipse cx="70" cy="178" rx="17" ry="8" fill={bodyBottom} />
      <ellipse cx="150" cy="178" rx="17" ry="8" fill={bodyBottom} />
      <ellipse cx="68" cy="179" rx="10" ry="5" fill={white} />
      <ellipse cx="152" cy="179" rx="10" ry="5" fill={white} />
    </g>
  ) : (
    <g>
      <ellipse cx="78" cy="176" rx="15" ry="9.5" fill={isFox ? foxDark : bodyBottom} />
      <ellipse cx="142" cy="176" rx="15" ry="9.5" fill={isFox ? foxDark : bodyBottom} />
      {isCat && (
        <>
          <ellipse cx="76" cy="177" rx="9" ry="5.5" fill={bellyFill} opacity="0.75" />
          <ellipse cx="144" cy="177" rx="9" ry="5.5" fill={bellyFill} opacity="0.75" />
        </>
      )}
    </g>
  );

  const belly = isDog ? (
    // Пушистая белая «манишка» корги
    <path
      d="M 84 116 L 136 116 C 142 132, 140 160, 132 172 C 124 180, 96 180, 88 172 C 80 160, 78 132, 84 116 Z"
      fill={url('belly')}
    />
  ) : isFox ? (
    <path
      d="M 92 118 C 100 126, 120 126, 128 118 C 136 134, 134 164, 124 174 C 116 180, 104 180, 96 174 C 86 164, 84 134, 92 118 Z"
      fill={url('belly')}
    />
  ) : (
    <path
      d="M 83 153 C 83 132, 95 121, 110 121 C 125 121, 137 132, 137 153 C 137 169, 125 177, 110 177 C 95 177, 83 169, 83 153 Z"
      fill={url('belly')}
    />
  );

  const frontPaws = isBunny ? (
    <g>
      <ellipse cx="97" cy="168" rx="9" ry="10" fill={url('body')} />
      <ellipse cx="123" cy="168" rx="9" ry="10" fill={url('body')} />
      <ellipse cx="97" cy="174" rx="6" ry="3.5" fill={white} />
      <ellipse cx="123" cy="174" rx="6" ry="3.5" fill={white} />
    </g>
  ) : isDog ? (
    // Короткие лапки корги
    <g>
      <rect x="84" y="160" width="19" height="22" rx="9" fill={url('body')} />
      <rect x="117" y="160" width="19" height="22" rx="9" fill={url('body')} />
      <ellipse cx="93.5" cy="178" rx="8" ry="4.5" fill={white} />
      <ellipse cx="126.5" cy="178" rx="8" ry="4.5" fill={white} />
    </g>
  ) : isFox ? (
    // Тонкие лапки в чёрных «носочках»
    <g>
      <rect x="90" y="142" width="14" height="38" rx="7" fill={url('body')} />
      <rect x="116" y="142" width="14" height="38" rx="7" fill={url('body')} />
      <rect x="90" y="162" width="14" height="18" rx="7" fill={foxDark} />
      <rect x="116" y="162" width="14" height="18" rx="7" fill={foxDark} />
    </g>
  ) : (
    <g>
      <rect x="86" y="146" width="17" height="33" rx="8.5" fill={url('body')} />
      <rect x="117" y="146" width="17" height="33" rx="8.5" fill={url('body')} />
      <ellipse cx="94.5" cy="175" rx="7" ry="4.5" fill={bellyFill} />
      <ellipse cx="125.5" cy="175" rx="7" ry="4.5" fill={bellyFill} />
      <g stroke={p.accent} strokeWidth="1.4" strokeLinecap="round" opacity="0.6">
        <line x1="92" y1="174" x2="92" y2="178" />
        <line x1="97" y1="174" x2="97" y2="178" />
        <line x1="123" y1="174" x2="123" y2="178" />
        <line x1="128" y1="174" x2="128" y2="178" />
      </g>
    </g>
  );

  /* ── УШИ ── */
  const ears = (
    <>
      {isCat && (
        <g>
          <g style={{ transformOrigin: '76px 64px', animation: 'pet-ear-l 4.5s ease-in-out infinite' }}>
            <path d="M 64 72 L 58 32 L 94 52 Z" fill={p.earOuter} stroke={p.earOuter} strokeWidth="6" strokeLinejoin="round" />
            <path d="M 67 66 L 63 39 L 87 53 Z" fill={url('ear')} />
            <path d="M 66 56 L 72 52 M 67 61 L 74 56" stroke={white} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
          </g>
          <g style={{ transformOrigin: '144px 64px', animation: 'pet-ear-r 5.2s ease-in-out infinite' }}>
            <path d="M 156 72 L 162 32 L 126 52 Z" fill={p.earOuter} stroke={p.earOuter} strokeWidth="6" strokeLinejoin="round" />
            <path d="M 153 66 L 157 39 L 133 53 Z" fill={url('ear')} />
            <path d="M 154 56 L 148 52 M 153 61 L 146 56" stroke={white} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
          </g>
        </g>
      )}

      {isFox && (
        <g>
          {[
            { o: '75px 64px', a: 'pet-ear-l 4.2s', m: (x: number) => x },
            { o: '145px 64px', a: 'pet-ear-r 4.8s', m: mirrorX },
          ].map(({ o, a, m }) => (
            <g key={o} style={{ transformOrigin: o, animation: `${a} ease-in-out infinite` }}>
              <path
                d={`M ${m(64)} 72 L ${m(54)} 16 L ${m(98)} 50 Z`}
                fill={bodyBottom}
                stroke={bodyBottom}
                strokeWidth="6"
                strokeLinejoin="round"
              />
              <path
                d={`M ${m(54)} 16 L ${m(57)} 34 L ${m(68)} 27 Z`}
                fill={foxDark}
                stroke={foxDark}
                strokeWidth="6"
                strokeLinejoin="round"
              />
              <path d={`M ${m(68)} 66 L ${m(62)} 34 L ${m(90)} 52 Z`} fill="#FFF3E6" />
            </g>
          ))}
        </g>
      )}

      {isDog && (
        <g>
          {[
            { o: '74px 66px', a: 'pet-ear-l 3.9s', m: (x: number) => x },
            { o: '146px 66px', a: 'pet-ear-r 4.4s', m: mirrorX },
          ].map(({ o, a, m }) => (
            <g key={o} style={{ transformOrigin: o, animation: `${a} ease-in-out infinite` }}>
              <path
                d={`M ${m(60)} 80 C ${m(42)} 54, ${m(44)} 14, ${m(62)} 12 C ${m(80)} 12, ${m(96)} 40, ${m(98)} 58 Z`}
                fill={p.earOuter}
              />
              <path
                d={`M ${m(65)} 72 C ${m(52)} 52, ${m(54)} 24, ${m(64)} 23 C ${m(76)} 23, ${m(86)} 42, ${m(89)} 57 Z`}
                fill={url('ear')}
              />
            </g>
          ))}
        </g>
      )}

      {isBunny && (
        <g>
          {/* Левое ушко стоит */}
          <g style={{ transformOrigin: '88px 60px', animation: 'pet-ear-l 3.6s ease-in-out infinite' }}>
            <path
              d="M 80 64 C 70 40, 70 4, 86 2 C 102 2, 102 40, 98 64 Z"
              fill={url('head')}
            />
            <path d="M 84 58 C 78 40, 78 12, 87 11 C 96 11, 95 40, 93 58 Z" fill={url('ear')} />
          </g>
          {/* Правое ушко повисло */}
          <g style={{ transformOrigin: '132px 60px', animation: 'pet-ear-r 4.1s ease-in-out infinite' }}>
            <path
              d="M 122 62 C 120 34, 132 14, 148 18 C 164 22, 170 44, 162 60 C 158 52, 150 40, 140 42 C 136 48, 138 56, 140 62 Z"
              fill={url('head')}
            />
            <path
              d="M 128 56 C 128 36, 136 25, 147 27 C 157 30, 161 42, 158 50 C 152 42, 144 34, 134 38 C 131 44, 132 50, 133 56 Z"
              fill={url('ear')}
            />
          </g>
        </g>
      )}
    </>
  );

  /* ── ГОЛОВА ── */
  const headPath = isFox
    ? // Широкие пушистые скулы и острая мордочка
      'M 54 80 C 58 54, 82 44, 110 44 C 138 44, 162 54, 166 80 L 172 92 L 158 96 C 146 106, 126 114, 110 124 C 94 114, 74 106, 62 96 L 48 92 Z'
    : isDog
      ? 'M 56 86 C 56 58, 80 46, 110 46 C 140 46, 164 58, 164 86 C 166 106, 146 116, 110 116 C 74 116, 54 106, 56 86 Z'
      : isBunny
        ? 'M 64 92 C 62 66, 84 54, 110 54 C 136 54, 158 66, 156 92 C 158 110, 140 120, 110 120 C 80 120, 62 110, 64 92 Z'
        : 'M 60 88 C 60 60, 82 48, 110 48 C 138 48, 160 60, 160 88 C 164 106, 146 118, 110 118 C 74 118, 56 106, 60 88 Z';

  const faceMarks = (
    <>
      {isFox && (
        // Белая «маска» лисёнка
        <path
          d="M 50 90 C 66 88, 90 94, 110 104 C 130 94, 154 88, 170 90 L 158 96 C 146 106, 126 114, 110 124 C 94 114, 74 106, 62 96 Z"
          fill={white}
        />
      )}
      {isDog && (
        <>
          {/* Белая проточина и щёки */}
          <path d="M 103 58 Q 110 52 117 58 L 116 88 L 104 88 Z" fill={white} />
          <path
            d="M 58 92 C 66 86, 80 88, 90 94 C 98 90, 104 88, 110 88 C 116 88, 122 90, 130 94 C 140 88, 154 86, 162 92 C 162 108, 144 116, 110 116 C 76 116, 58 108, 58 92 Z"
            fill={white}
          />
          {/* Выступающая мордочка */}
          <ellipse cx="110" cy="101" rx="24" ry="15" fill={white} />
          <circle cx="100" cy="104" r="1.1" fill={p.accent} opacity="0.5" />
          <circle cx="97" cy="100" r="1.1" fill={p.accent} opacity="0.5" />
          <circle cx="120" cy="104" r="1.1" fill={p.accent} opacity="0.5" />
          <circle cx="123" cy="100" r="1.1" fill={p.accent} opacity="0.5" />
        </>
      )}
      {isCat && (
        <>
          {/* Буква «М» на лбу и полоски на щеках */}
          <g stroke={p.accent} strokeWidth="3" strokeLinecap="round" opacity="0.55" fill="none">
            <path d="M 98 64 L 102 54 L 110 62 L 118 54 L 122 64" strokeLinejoin="round" />
            <path d="M 60 84 L 70 86 M 61 92 L 70 92" />
            <path d="M 160 84 L 150 86 M 159 92 L 150 92" />
          </g>
          <ellipse cx="110" cy="99" rx="20" ry="12" fill={url('belly')} opacity="0.92" />
        </>
      )}
      {isBunny && (
        <>
          {/* Пухлые щёчки-подушечки */}
          <circle cx="102" cy="102" r="9.5" fill={url('belly')} />
          <circle cx="118" cy="102" r="9.5" fill={url('belly')} />
        </>
      )}
    </>
  );

  /* ── ГЛАЗА ── */
  const [irisLight, irisDark] = EYE_STYLE[species].iris;
  const eyePositions = [eyeX, mirrorX(eyeX)];
  let eyes: ReactNode;
  if (mood === 'sleep') {
    eyes = (
      <g stroke="#3A2631" strokeWidth="3" strokeLinecap="round" fill="none">
        {eyePositions.map((x) => (
          <path key={x} d={`M ${x - 8} ${eyeY + 1} Q ${x} ${eyeY + 8} ${x + 8} ${eyeY + 1}`} />
        ))}
      </g>
    );
  } else if (joyful) {
    eyes = (
      <g stroke="#3A2631" strokeWidth="3.2" strokeLinecap="round" fill="none">
        {eyePositions.map((x) => (
          <path key={x} d={`M ${x - 8} ${eyeY + 3} Q ${x} ${eyeY - 6} ${x + 8} ${eyeY + 3}`} />
        ))}
      </g>
    );
  } else {
    eyes = (
      <g style={{ transformOrigin: `110px ${eyeY}px`, animation: 'pet-blink 4.8s infinite' }}>
        {eyePositions.map((x, i) => {
          const side = i === 0 ? -1 : 1;
          if (isCat) {
            // Большие зелёные глаза с вертикальным зрачком
            return (
              <g key={x}>
                <ellipse cx={x} cy={eyeY} rx="9" ry="10" fill={url('iris')} stroke={dark} strokeWidth="1.6" />
                <ellipse cx={x} cy={eyeY + 0.5} rx="2.6" ry="7.5" fill={dark} />
                <circle cx={x - 3} cy={eyeY - 4} r="2.6" fill="#FFFFFF" />
              </g>
            );
          }
          if (isFox) {
            // Хитрые миндалевидные янтарные глаза, внешние уголки приподняты
            return (
              <g key={x} transform={`rotate(${side * 14} ${x} ${eyeY})`}>
                <ellipse cx={x} cy={eyeY} rx="9.5" ry="6.5" fill={url('iris')} stroke={dark} strokeWidth="1.8" />
                <circle cx={x} cy={eyeY} r="3.4" fill={dark} />
                <circle cx={x - 2.5} cy={eyeY - 2.2} r="1.8" fill="#FFFFFF" />
              </g>
            );
          }
          if (isBunny) {
            // Огромные блестящие бусинки
            return (
              <g key={x}>
                <circle cx={x} cy={eyeY} r="10" fill={url('iris')} />
                <circle cx={x - 3.5} cy={eyeY - 3.5} r="3.6" fill="#FFFFFF" />
                <circle cx={x + 3.5} cy={eyeY + 3.5} r="1.8" fill="#FFFFFF" opacity="0.85" />
              </g>
            );
          }
          // Корги: добрые круглые карие глаза
          return (
            <g key={x}>
              <circle cx={x} cy={eyeY} r="8.5" fill={dark} />
              <circle cx={x} cy={eyeY + 1} r="6" fill={url('iris')} />
              <circle cx={x} cy={eyeY + 1} r="3.2" fill={dark} />
              <circle cx={x - 2.8} cy={eyeY - 3} r="2.8" fill="#FFFFFF" />
              <circle cx={x + 2.6} cy={eyeY + 3} r="1.3" fill="#FFFFFF" opacity="0.85" />
            </g>
          );
        })}
      </g>
    );
  }

  /* ── НОС И РОТ ── */
  let snout: ReactNode;
  if (isDog) {
    snout = (
      <g>
        <ellipse cx="110" cy="93" rx="9" ry="6.5" fill={url('nose')} />
        <ellipse cx="107" cy="91" rx="2.6" ry="1.5" fill="#FFFFFF" opacity="0.6" />
        <line x1="110" y1="99" x2="110" y2="103" stroke="#3A2631" strokeWidth="2.2" strokeLinecap="round" />
        {joyful ? (
          <g>
            <path d="M 97 103 Q 110 120 123 103 Z" fill="#6E2D3B" />
            <path d="M 104 108 C 104 120, 116 120, 116 108 Z" fill="#FF7A93" />
            <line x1="110" y1="109" x2="110" y2="115" stroke="#E2577A" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        ) : mood === 'hungry' ? (
          <ellipse cx="110" cy="107" rx="4.5" ry="3.5" fill="#6E3B49" />
        ) : (
          <path d="M 100 102 Q 105 107 110 103 Q 115 107 120 102" fill="none" stroke="#3A2631" strokeWidth="2.2" strokeLinecap="round" />
        )}
      </g>
    );
  } else if (isBunny) {
    snout = (
      <g>
        <path d="M 106 96 L 114 96 L 110 100.5 Z" fill="#F48FB1" stroke="#F48FB1" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M 110 100.5 L 110 103" stroke="#3A2631" strokeWidth="1.8" strokeLinecap="round" />
        {mood === 'hungry' ? (
          <ellipse cx="110" cy="106" rx="3.5" ry="2.8" fill="#6E3B49" />
        ) : (
          <>
            <path d="M 104 103 Q 107 106 110 103 Q 113 106 116 103" fill="none" stroke="#3A2631" strokeWidth="1.8" strokeLinecap="round" />
            {/* Зубки */}
            <rect x="106.5" y="104" width="7" height="6.5" rx="1.6" fill="#FFFFFF" stroke="#E7D9DE" strokeWidth="0.8" />
            <line x1="110" y1="104.5" x2="110" y2="110" stroke="#E7D9DE" strokeWidth="0.8" />
          </>
        )}
      </g>
    );
  } else if (isFox) {
    snout = (
      <g>
        <ellipse cx="110" cy="107" rx="6" ry="4.5" fill={url('nose')} />
        <ellipse cx="108" cy="105.5" rx="1.8" ry="1.1" fill="#FFFFFF" opacity="0.6" />
        {joyful ? (
          <g>
            <path d="M 103 112 Q 110 121 117 112 Z" fill="#6E2D3B" />
            <path d="M 106.5 114.5 Q 110 120 113.5 114.5 Z" fill="#FF7A93" />
          </g>
        ) : mood === 'hungry' ? (
          <ellipse cx="110" cy="115" rx="3" ry="2.5" fill="#6E3B49" />
        ) : (
          <path d="M 104 112 Q 107 115 110 112 Q 113 115 116 112" fill="none" stroke="#3A2631" strokeWidth="1.8" strokeLinecap="round" />
        )}
      </g>
    );
  } else {
    snout = (
      <g>
        <path d="M 105.5 93 L 114.5 93 L 110 98 Z" fill="#F48FB1" stroke="#F48FB1" strokeWidth="2.6" strokeLinejoin="round" />
        {joyful ? (
          <g>
            <path d="M 101 101 Q 105.5 106 110 101 Q 114.5 106 119 101" fill="none" stroke="#3A2631" strokeWidth="2.3" strokeLinecap="round" />
            <path d="M 106 103.5 Q 110 112 114 103.5 Z" fill="#FF7A93" />
          </g>
        ) : mood === 'hungry' ? (
          <ellipse cx="110" cy="104" rx="4" ry="3" fill="#6E3B49" />
        ) : (
          <path d="M 102 101 Q 106 105.5 110 101 Q 114 105.5 118 101" fill="none" stroke="#3A2631" strokeWidth="2.2" strokeLinecap="round" />
        )}
      </g>
    );
  }

  /* ── УСЫ ── */
  const whiskers = isCat ? (
    <g stroke="#5A424E" strokeWidth="1.6" strokeLinecap="round" opacity="0.5">
      <line x1="46" y1="88" x2="72" y2="94" />
      <line x1="44" y1="98" x2="71" y2="98" />
      <line x1="47" y1="107" x2="72" y2="102" />
      <line x1="174" y1="88" x2="148" y2="94" />
      <line x1="176" y1="98" x2="149" y2="98" />
      <line x1="173" y1="107" x2="148" y2="102" />
    </g>
  ) : isBunny ? (
    <g stroke="#5A424E" strokeWidth="1.3" strokeLinecap="round" opacity="0.4">
      <line x1="80" y1="100" x2="94" y2="101" />
      <line x1="81" y1="106" x2="94" y2="104" />
      <line x1="140" y1="100" x2="126" y2="101" />
      <line x1="139" y1="106" x2="126" y2="104" />
    </g>
  ) : null;

  return (
    <svg
      viewBox="0 0 220 205"
      className={`mx-auto h-52 w-56 select-none overflow-visible transition-transform duration-200 ${
        squish ? 'scale-x-[1.08] scale-y-[0.91]' : 'scale-100'
      }`}
    >
      <defs>
        <radialGradient id={g('body')} cx="42%" cy="28%" r="72%">
          <stop offset="0%" stopColor={bodyTop} />
          <stop offset="72%" stopColor={bodyBottom} />
          <stop offset="100%" stopColor={p.earOuter} />
        </radialGradient>
        <radialGradient id={g('head')} cx="44%" cy="30%" r="70%">
          <stop offset="0%" stopColor={bodyTop} />
          <stop offset="78%" stopColor={bodyBottom} />
          <stop offset="100%" stopColor={p.earOuter} />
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
          <stop offset="0%" stopColor={irisLight} />
          <stop offset="100%" stopColor={irisDark} />
        </radialGradient>
        <radialGradient id={g('shadow')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(10, 6, 20, 0.58)" />
          <stop offset="70%" stopColor="rgba(10, 6, 20, 0.22)" />
          <stop offset="100%" stopColor="rgba(10, 6, 20, 0)" />
        </radialGradient>
      </defs>

      {/* Мягкая тень на полу */}
      <ellipse cx="110" cy="186" rx={isDog ? 72 : 64} ry="12" fill={url('shadow')} />

      {/* Хвост (позади тела) */}
      <g
        style={{
          transformOrigin: tailOrigin,
          animation:
            mood === 'sleep'
              ? 'none'
              : joyful
                ? `pet-tail-fast ${isDog ? '0.45s' : '0.85s'} ease-in-out infinite`
                : 'pet-tail 2.4s ease-in-out infinite',
        }}
      >
        {tail}
      </g>

      {/* Дышащее тело и голова */}
      <g
        style={{
          transformOrigin: '110px 182px',
          animation:
            mood === 'sleep' ? 'pet-breathe-slow 3.8s ease-in-out infinite' : 'pet-breathe 2.6s ease-in-out infinite',
        }}
      >
        {hindFeet}
        <path d={bodyPath} fill={url('body')} />
        {belly}

        {/* Полоски на боках котёнка */}
        {isCat && (
          <g stroke={p.accent} strokeWidth="3" strokeLinecap="round" opacity="0.4" fill="none">
            <path d="M 70 136 Q 76 138 80 144" />
            <path d="M 68 148 Q 74 150 79 156" />
            <path d="M 150 136 Q 144 138 140 144" />
            <path d="M 152 148 Q 146 150 141 156" />
          </g>
        )}

        {accessory === 'scarf' && (
          <g>
            <path d="M 74 114 Q 110 128 146 114 L 143 126 Q 110 139 77 126 Z" fill="#FF6B8B" />
            <path d="M 124 124 L 132 150 L 118 152 L 114 126 Z" fill="#E85374" />
            <line x1="120" y1="150" x2="120" y2="155" stroke="#FFD58A" strokeWidth="2" strokeLinecap="round" />
            <line x1="125" y1="149" x2="126" y2="154" stroke="#FFD58A" strokeWidth="2" strokeLinecap="round" />
            <line x1="130" y1="148" x2="131" y2="153" stroke="#FFD58A" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {accessory === 'bell' && (
          <g>
            <path d="M 79 114 Q 110 126 141 114" fill="none" stroke="#FF6B8B" strokeWidth="5" strokeLinecap="round" />
            <circle cx="110" cy={isFox ? 128 : 124} r="7" fill="#FFD58A" stroke="#D99B26" strokeWidth="1.5" />
            <circle cx="108" cy={isFox ? 126 : 122} r="2" fill="#FFFDF5" />
            <circle cx="110" cy={isFox ? 130 : 126} r="1.5" fill="#8C5811" />
          </g>
        )}

        {frontPaws}
        {ears}
        <path d={headPath} fill={url('head')} />
        {faceMarks}
        {eyes}

        {/* Бровки корги */}
        {isDog && mood !== 'sleep' && (
          <g>
            <ellipse cx="87" cy="70" rx="5" ry="2.6" fill={white} />
            <ellipse cx="133" cy="70" rx="5" ry="2.6" fill={white} />
          </g>
        )}

        {accessory === 'glasses' && (
          <g stroke="#3B2B35" strokeWidth="2.4" fill="rgba(255,255,255,0.14)">
            <circle cx={eyeX} cy={eyeY} r="13" />
            <circle cx={mirrorX(eyeX)} cy={eyeY} r="13" />
            <line x1={eyeX + 13} y1={eyeY} x2={mirrorX(eyeX) - 13} y2={eyeY} />
          </g>
        )}

        {/* Румянец */}
        {[blush.x, mirrorX(blush.x)].map((x) => (
          <ellipse key={x} cx={x} cy={blush.y} rx="8" ry="4.5" fill="#FF7A93" opacity={joyful ? 0.65 : 0.36} />
        ))}

        {accessory === 'shades' && (
          <g>
            <rect x={eyeX - 15} y={eyeY - 10} width="30" height="20" rx="8" fill="#1F1830" />
            <rect x={mirrorX(eyeX) - 15} y={eyeY - 10} width="30" height="20" rx="8" fill="#1F1830" />
            <line x1={eyeX + 15} y1={eyeY - 2} x2={mirrorX(eyeX) - 15} y2={eyeY - 2} stroke="#1F1830" strokeWidth="3" />
            <path d={`M ${eyeX - 9} ${eyeY - 4} L ${eyeX + 3} ${eyeY - 4}`} stroke="rgba(255,255,255,0.4)" strokeWidth="2.2" strokeLinecap="round" />
            <path
              d={`M ${mirrorX(eyeX) - 9} ${eyeY - 4} L ${mirrorX(eyeX) + 3} ${eyeY - 4}`}
              stroke="rgba(255,255,255,0.4)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        )}

        {accessory === 'flower' && (
          <g transform={`translate(78, ${isBunny ? 62 : 58})`}>
            {[0, 72, 144, 216, 288].map((a) => (
              <circle
                key={a}
                cx={Math.cos((a * Math.PI) / 180) * 6}
                cy={Math.sin((a * Math.PI) / 180) * 6}
                r="4.5"
                fill="#FF9EC0"
              />
            ))}
            <circle r="3.6" fill="#FFD58A" />
          </g>
        )}

        {whiskers}
        {snout}

        {accessory === 'bow' && (
          <g transform={`translate(142, ${isBunny ? 60 : 54}) rotate(18)`}>
            <path d="M 0 0 L -11 -7 C -14 -2, -14 4, -11 7 Z" fill="#FF6B8B" />
            <path d="M 0 0 L 11 -7 C 14 -2, 14 4, 11 7 Z" fill="#FF6B8B" />
            <circle cx="0" cy="0" r="3.5" fill="#FFD58A" />
          </g>
        )}

        {accessory === 'crown' && (
          <g transform={`translate(110, ${isBunny ? 50 : 44})`}>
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

/* ───────────────────── КОМНАТА (растёт с уровнем) ───────────────────── */
function RoomScene({ level, night }: { level: number; night: boolean }) {
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/40 to-transparent" />
      <div className="pointer-events-none absolute bottom-2 left-1/2 h-9 w-56 -translate-x-1/2 rounded-[50%] bg-coral/15 ring-1 ring-coral/25" />

      {/* Окно: день / ночь */}
      <div
        className={`pointer-events-none absolute top-3 right-3 grid h-[4.25rem] w-14 place-items-center overflow-hidden rounded-t-2xl rounded-b-md ring-2 ring-white/25 ${
          night
            ? 'bg-gradient-to-b from-indigo-950 to-indigo-700'
            : 'bg-gradient-to-b from-sky-400 to-sky-200'
        }`}
      >
        <span className="text-xl">{night ? '🌙' : '☀️'}</span>
        {night && <span className="absolute top-2 left-2 text-[8px] text-yellow-100/80">✦</span>}
        {night && <span className="absolute right-2 bottom-3 text-[7px] text-yellow-100/70">✦</span>}
        <span className="absolute inset-x-0 top-1/2 h-px bg-white/30" />
        <span className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
      </div>

      {ROOM_ITEMS.filter((it) => level >= it.level).map((it) => (
        <span
          key={it.level}
          style={it.anim ? { animation: it.anim } : undefined}
          className={`pointer-events-none absolute opacity-90 drop-shadow ${it.cls}`}
        >
          {it.text ?? it.emoji}
        </span>
      ))}
    </>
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
      xp: 20,
      sleeping: false,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      logs: addLog([], me, `приютил(а) малыша по имени ${cleanName}`),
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
  const [invite, setInvite] = useState<{ kind: 'hug' | 'play'; at: number } | null>(null);
  const [celebrate, setCelebrate] = useState<{ title: string; sub: string } | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [partnerHere, setPartnerHere] = useState(false);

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
  const partnerAt = useRef({ play: 0, hug: 0 });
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

  const openInvite = (kind: 'hug' | 'play') => {
    const at = Date.now();
    setInvite({ kind, at });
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

  const handleFeed = (treat: Treat) => {
    if (!pet) return;
    triggerReaction('eat');
    spawnBurst(treat.emoji, 4);
    setShowTreats(false);
    buzz(18);
    signal({ kind: 'feed', emoji: treat.emoji });
    tell('feed', `Меня покормили: ${treat.emoji} ${treat.label}. Ням-ням!`);
    act((p) => applyCare(p, me, 'feed', { treat }));
  };

  const handleToggleSleep = () => {
    if (!pet) return;
    const want = !pet.sleeping;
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

  useScrollLock(playing || Boolean(result) || Boolean(celebrate) || Boolean(other) || Boolean(release));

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
      if (!p || p.sleeping) return;
      const l = computeLiveStats(p, Date.now());
      const snd = SOUND[p.species];
      const pool: string[] = [];
      if (l.hunger < 35) pool.push(`${snd}… пузико урчит 🥺`, 'Кто-нибудь, угостите меня?');
      if (l.energy < 30) pool.push('Глазки слипаются… уложите спать?');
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

        <div className="text-center">
          <p className="font-hand text-3xl text-coral">🐾 Наш питомец</p>
          <p className="mt-0.5 text-xs text-lilac/65">
            Выберите малыша вдвоём — он будет жить у вас обоих и ждать заботы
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
          <span>{creating ? 'Заселяем...' : `Приютить ${newName.trim() || SPECIES_META[newSpecies].defaultName}`}</span>
        </button>
      </section>
    );
  }

  /* ───────────────────── ЖИВОЙ ЭКРАН ПИТОМЦА ───────────────────── */
  const live = computeLiveStats(pet, now);
  const meta = SPECIES_META[pet.species];

  const hour = new Date(now).getHours();
  const night = pet.sleeping || hour >= 21 || hour < 7;
  const dq = pet.dq.day === dayKey(now) ? pet.dq : freshQuests(dayKey(now));
  const streakNow =
    pet.lastFullDay === dayKey(now) || pet.lastFullDay === dayKey(now - DAY_MS) ? pet.streak : 0;
  const meDid = dq.by.includes(me);
  const partnerDid = dq.by.some((b) => b !== me);
  const petScale = 0.9 + Math.min(live.level, 5) * 0.02;
  const glowColor =
    partnerHere && !pet.sleeping
      ? 'rgba(255, 107, 139, 0.4)'
      : live.level >= 5
        ? 'rgba(255, 213, 138, 0.22)'
        : 'transparent';
  const nextUnlock = (() => {
    const cand = [
      ...ACCESSORIES.filter((a) => a.minLevel > live.level).map((a) => ({ level: a.minLevel, emoji: a.emoji })),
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
      `}</style>

      {/* Шапка: имя + уровень дружбы + настройки */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate font-hand text-3xl text-coral">{pet.name}</p>
            <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-[11px] font-bold text-gold ring-1 ring-gold/35">
              <Sparkles size={11} />
              <span>Ур. {live.level}</span>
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
            setShowCustom((v) => !v);
            setShowTreats(false);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-lilac/75 ring-1 ring-white/15 transition hover:bg-white/10 active:scale-95"
          title="Внешность и аксессуары"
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

          <div className="grid gap-1.5">
            <span className="text-[11px] text-lilac/60">Аксессуары (открываются с уровнем):</span>
            <div className="grid grid-cols-3 gap-1.5">
              {ACCESSORIES.map((acc) => {
                const locked = live.level < acc.minLevel;
                const active = pet.accessory === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={locked}
                    onClick={() => act((p) => ({ ...p, accessory: acc.id }))}
                    className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs ring-1 transition ${
                      active
                        ? 'bg-coral/20 font-semibold text-lilac ring-coral/50'
                        : locked
                          ? 'bg-black/20 text-lilac/30 ring-white/5'
                          : 'bg-white/5 text-lilac/75 ring-white/10 active:scale-95'
                    }`}
                  >
                    <span>{locked ? '🔒' : acc.emoji}</span>
                    <span>{locked ? `Ур.${acc.minLevel}` : acc.label}</span>
                  </button>
                );
              })}
            </div>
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
        className="relative min-h-[15.5rem] cursor-pointer overflow-hidden rounded-3xl pt-5 pb-3 ring-1 ring-white/15 select-none"
      >
        <RoomScene level={live.level} night={night} />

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
          <div style={hop ? { animation: 'pet-hop 0.45s ease-out' } : undefined}>
            <CutePetAvatar
              species={pet.species}
              coat={pet.coat}
              accessory={pet.accessory}
              mood={mood}
              squish={squish}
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

      {/* ───── ВЫБОР ВКУСНЯШКИ ───── */}
      {showTreats && (
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-ink/65 p-2.5 ring-1 ring-gold/30">
          {meta.treats.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => handleFeed(t)}
              className="grid justify-items-center gap-0.5 rounded-xl bg-white/5 py-2 text-xs ring-1 ring-white/10 transition hover:bg-white/10 active:scale-95"
            >
              <span className="text-2xl">{t.emoji}</span>
              <span className="font-medium text-lilac">{t.label}</span>
              <span className="text-[10px] text-gold">+{t.bonus}%</span>
            </button>
          ))}
        </div>
      )}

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
          <span>💞 Половинка зовёт {invite.kind === 'hug' ? 'обниматься' : 'играть'}!</span>
          <button
            type="button"
            onClick={() => (invite.kind === 'hug' ? handleHug() : startPlay())}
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
            setShowTreats((v) => !v);
            setShowCustom(false);
            setShowGames(false);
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
            setShowGames((v) => !v);
            setShowTreats(false);
            setShowCustom(false);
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
      {(playing || result || other) && (
        <Portal>
          <div
            className="fixed inset-0 z-[90] grid place-items-center bg-black/75 px-4 backdrop-blur-sm"
            style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <button
              type="button"
              onClick={closeGame}
              aria-label="Выйти из игры"
              style={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
              className="absolute right-4 rounded-full bg-white/10 p-2 text-lilac/80 ring-1 ring-white/20 active:scale-90"
            >
              <X size={18} />
            </button>
            {other ? (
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