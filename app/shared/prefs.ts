'use client';
import { useSyncExternalStore } from 'react';
import type { Tab } from './types';

/* Личные настройки оформления. Хранятся на устройстве: у каждого из вас могут быть свои. */

export type Accent = 'coral' | 'gold' | 'mint' | 'sky' | 'violet';
export type FxMode = 'auto' | 'off';
export type Prefs = { accent: Accent; fx: FxMode; tabs: Tab[] };

export const ACCENTS: { id: Accent; label: string; rgb: string }[] = [
  { id: 'coral', label: 'Коралл', rgb: '255 122 147' },
  { id: 'gold', label: 'Золото', rgb: '255 213 138' },
  { id: 'mint', label: 'Мята', rgb: '110 231 183' },
  { id: 'sky', label: 'Небо', rgb: '125 190 255' },
  { id: 'violet', label: 'Сирень', rgb: '200 150 255' },
];

export const ALL_TAB_IDS: Tab[] = ['home', 'album', 'music', 'mood', 'cycle', 'draw', 'pet', 'game'];
export const NAV_SLOTS = 4;
export const DEFAULT_PREFS: Prefs = { accent: 'coral', fx: 'auto', tabs: ['home', 'album', 'music', 'mood'] };

const KEY = 'us_prefs_v1';

function sanitize(raw: unknown): Prefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Prefs>;
  const accent = ACCENTS.some((a) => a.id === o.accent) ? (o.accent as Accent) : DEFAULT_PREFS.accent;
  const fx: FxMode = o.fx === 'off' ? 'off' : 'auto';
  let tabs = DEFAULT_PREFS.tabs;
  if (Array.isArray(o.tabs)) {
    const uniq = Array.from(new Set(o.tabs.filter((t): t is Tab => ALL_TAB_IDS.includes(t as Tab))));
    // порядок всегда канонический: так панель не «прыгает» после выбора
    if (uniq.length === NAV_SLOTS) tabs = ALL_TAB_IDS.filter((t) => uniq.includes(t));
  }
  return { accent, fx, tabs };
}

let cache: Prefs = DEFAULT_PREFS;
let loaded = false;
const listeners = new Set<() => void>();

function read() {
  try {
    const r = localStorage.getItem(KEY);
    cache = r ? sanitize(JSON.parse(r)) : DEFAULT_PREFS;
  } catch {
    cache = DEFAULT_PREFS;
  }
  loaded = true;
}

export function getPrefs(): Prefs {
  if (!loaded && typeof window !== 'undefined') read();
  return cache;
}

export function applyAccent(a: Accent) {
  if (typeof document !== 'undefined') document.documentElement.setAttribute('data-accent', a);
}

export function setPrefs(patch: Partial<Prefs>) {
  cache = sanitize({ ...getPrefs(), ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  applyAccent(cache.accent);
  listeners.forEach((f) => f());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      read();
      applyAccent(cache.accent);
      cb();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs, () => DEFAULT_PREFS);
}
