import { isOwned, OUTFITS } from './items';
import { itemLabel, WALK_BY, WALKS, WATER } from './places';
import { COATS, SPECIES_META } from './species';
import { type CareKind, type CareOpts, type DailyQuests, type PetCounts, type PetLog, type PetState, type Species, type WalkId } from './types';

export const clamp = (v: number) => Math.max(0, Math.min(100, v));

/* ───────────────────── ОБЩАЯ ЛОГИКА (чистые функции) ───────────────────── */
export const DAY_MS = 86_400_000;

/* ── Яйцо и взросление ── */
export const EGG_MS = 60 * 60_000; // яйцо созревает час
export const WARM_MS = 40_000; // каждое касание «греет» и приближает рождение на 40 с (вдвоём — вдвое)
export const STAGES: { id: 'baby' | 'kid' | 'adult'; label: string; emoji: string; from: number; scale: number }[] = [
  { id: 'baby', label: 'Малыш', emoji: '🐣', from: 0, scale: 0.74 },
  { id: 'kid', label: 'Подрастает', emoji: '🌱', from: DAY_MS, scale: 0.87 },
  { id: 'adult', label: 'Взрослый', emoji: '⭐', from: 3 * DAY_MS, scale: 1 },
];
export const isEggAt = (p: PetState, now: number) => typeof p.hatchAt === 'number' && now < p.hatchAt;
export function stageInfo(p: PetState, now: number) {
  if (typeof p.hatchAt !== 'number') return { stage: STAGES[2], nextIn: null as number | null };
  const age = Math.max(0, now - p.hatchAt);
  let i = 0;
  while (i < STAGES.length - 1 && age >= STAGES[i + 1].from) i++;
  return { stage: STAGES[i], nextIn: i < STAGES.length - 1 ? STAGES[i + 1].from - age : null };
}
export const fmtLeft = (ms: number) => {
  const m = Math.max(0, Math.ceil(ms / 60_000));
  if (m >= 60 * 24) return `${Math.floor(m / 1440)} д ${Math.floor((m % 1440) / 60)} ч`;
  if (m >= 60) return `${Math.floor(m / 60)} ч ${m % 60} мин`;
  return `${m} мин`;
};
export const PLAY_SECONDS = 12;

export const SOUND: Record<Species, string> = {
  cat: 'Мяу',
  dog: 'Гав',
  bunny: '*шмыг-шмыг*',
  fox: 'Тяф',
  penguin: 'Кви-кви',
  bear: 'Ррр~',
  panda: '*хрум-хрум*',
  hamster: 'Пи-пи',
};

export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ───── Обязательные дела: утром и перед сном — умыться и почистить зубки ───── */
export type RoutinePhase = 'm' | 'e';
/** 5–14 — утро; с 17 до 5 — вечер; днём дел нет */
export const routinePhase = (t = Date.now()): RoutinePhase | null => {
  const h = new Date(t).getHours();
  if (h >= 5 && h < 14) return 'm';
  if (h >= 17 || h < 5) return 'e';
  return null;
};
/** вечер после полуночи — всё ещё «вчерашний» вечер */
export const routineDay = (phase: RoutinePhase, t = Date.now()) => dayKey(phase === 'e' ? t - 5 * 3600_000 : t);
export const routineMissing = (p: { rt?: Record<string, string> }, phase: RoutinePhase, t = Date.now()): ('bath' | 'teeth')[] => {
  const d = routineDay(phase, t);
  const out: ('bath' | 'teeth')[] = [];
  if (p.rt?.[`${phase}b`] !== d) out.push('bath');
  if (p.rt?.[`${phase}t`] !== d) out.push('teeth');
  return out;
};
export const markRoutine = <T extends { rt?: Record<string, string> }>(p: T, kind: 'bath' | 'teeth', t = Date.now()): T => {
  const ph = routinePhase(t);
  if (!ph) return p;
  return { ...p, rt: { ...(p.rt ?? {}), [`${ph}${kind === 'bath' ? 'b' : 't'}`]: routineDay(ph, t) } };
};

export const levelOf = (xp: number) => Math.max(1, Math.floor(xp / 100) + 1);

export const QUEST_GOALS = { pet: 5, feed: 2, play: 1, care: 1, walk: 1 } as const;
export type QuestKey = keyof typeof QUEST_GOALS;
export const QUEST_ROWS: { key: QuestKey; emoji: string; label: string }[] = [
  { key: 'pet', emoji: '🤲', label: 'Погладить' },
  { key: 'feed', emoji: '🍽️', label: 'Покормить' },
  { key: 'play', emoji: '🎾', label: 'Поиграть' },
  { key: 'care', emoji: '🛁', label: 'Гигиена' },
  { key: 'walk', emoji: '🌳', label: 'Прогулка' },
];

export const freshQuests = (day = dayKey()): DailyQuests => ({ day, pet: 0, feed: 0, play: 0, care: 0, walk: 0, by: [], done: false });
export const emptyCounts = (): PetCounts => ({ pet: 0, feed: 0, play: 0, sleep: 0, duo: 0, bath: 0, teeth: 0, potty: 0, clean: 0, walk: 0 });

export function parseQuests(raw?: Partial<DailyQuests>): DailyQuests {
  const today = dayKey();
  if (!raw || raw.day !== today) return freshQuests(today);
  return { ...freshQuests(today), ...raw, by: Array.isArray(raw.by) ? raw.by : [] };
}

/** Комната растёт вместе с уровнем */
export const ROOM_ITEMS: { level: number; emoji: string; cls: string; text?: string; anim?: string }[] = [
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

export const ACHIEVEMENTS: { id: string; emoji: string; label: string; test: (p: PetState) => boolean }[] = [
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

export const addLog = (logs: PetLog[], by: string, text: string): PetLog[] => [
  { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, by, text, at: Date.now() },
  ...logs.slice(0, 7),
];

/** Применяет «прошедшее время» к показателям и сдвигает метку времени */
export function withLive(p: PetState, now: number): PetState {
  const l = computeLiveStats(p, now);
  return { ...p, hunger: l.hunger, happiness: l.happiness, energy: l.energy, hygiene: l.hygiene, potty: l.potty, teeth: l.teeth, updatedAt: now };
}

export function rollQuests(p: PetState, me: string, kind: QuestKey, n: number): PetState {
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

export function unlock(p: PetState, me: string): PetState {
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
export function applyCare(p0: PetState, me: string, kind: CareKind, o: CareOpts = {}): PetState {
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

export function parsePet(raw?: string): PetState | null {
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
      rt: o.rt && typeof o.rt === 'object' ? Object.fromEntries(Object.entries(o.rt).filter(([, v]) => typeof v === 'string')) : {},
      ach: Array.isArray(o.ach) ? o.ach.filter((x): x is string => typeof x === 'string') : [],
    };
  } catch {
    return null;
  }
}

export function computeLiveStats(pet: PetState, now: number) {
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

export function fmtAgo(ts: number, now: number) {
  const sec = Math.max(1, Math.floor((now - ts) / 1000));
  if (sec < 60) return 'только что';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} мин назад`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} ч назад`;
  return `${Math.floor(hr / 24)} дн назад`;
}
