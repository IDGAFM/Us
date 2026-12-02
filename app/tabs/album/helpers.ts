import { useEffect, useState } from 'react';
import { type Photo } from '../../shared/types';

// ================= БОЛЬШОЙ ФОТОАЛЬБОМ (4 ИЛИ 6 ФОТО НА СТРАНИЦУ + СТИЛИ КАРТОЧЕК) =================
export type PerPage = 4 | 6;
export type FrameStyle = 'polaroid' | 'film' | 'vintage' | 'dark' | 'clean';

export const FRAME_STYLES: { id: FrameStyle; label: string; badge: string }[] = [
  { id: 'polaroid', label: 'Полароид', badge: '🤍' },
  { id: 'film', label: 'Плёнка', badge: '🎞️' },
  { id: 'vintage', label: 'Винтаж', badge: '📜' },
  { id: 'dark', label: 'Тёмный', badge: '✨' },
  { id: 'clean', label: 'Без рамки', badge: '🖼️' },
];

export type Lay = { x: number; y: number; w: number; h: number; r: number; z: number; f: 0 | 1; style?: FrameStyle; ord?: number };
export type LP = Photo & { lay: Lay; idx: number; pg: number };
export type AddSlot = { kind: 'add'; pg: number; slot: { x: number; y: number; w: number; h: number } };
export type SurfaceEntry = LP | AddSlot;

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const rnd = (v: number) => Math.round(v * 10) / 10;
export const PAGE_AR = 3 / 4;

export function getPhotoStyle(l: Lay): FrameStyle {
  if (l.style) return l.style;
  return l.f === 0 ? 'clean' : 'polaroid';
}

export function defaultSlot(slotIdx: number, per: PerPage) {
  const col = slotIdx % 2;
  const row = Math.floor(slotIdx / 2);
  if (per === 4) {
    return { x: col === 0 ? 5 : 53, y: row === 0 ? 5 : 52, w: 42, h: 42 };
  }
  return { x: col === 0 ? 5 : 53, y: 4 + row * 32, w: 42, h: 28 };
}

export function parseLay(s?: string): Lay | null {
  try {
    const o = JSON.parse(s || '');
    if (o && typeof o.x === 'number' && typeof o.y === 'number') {
      const style: FrameStyle | undefined =
        o.style === 'polaroid' || o.style === 'film' || o.style === 'vintage' || o.style === 'dark' || o.style === 'clean'
          ? o.style
          : undefined;
      return {
        x: +o.x || 0,
        y: +o.y || 0,
        w: +o.w || 40,
        h: +o.h || 30,
        r: +o.r || 0,
        z: +o.z || 0,
        f: style ? (style === 'clean' ? 0 : 1) : o.f === 0 ? 0 : 1,
        style,
        ord: typeof o.ord === 'number' ? o.ord : undefined,
      };
    }
  } catch {}
  return null;
}

export function buildAlbumItems(photos: Photo[], cfg: Record<string, string>, over: Record<string, Lay>, per: PerPage): LP[] {
  const parsed = photos.map((p, i) => {
    const base = over[p.id] ?? parseLay(cfg['lay:' + p.id]);
    return { p, base, origIdx: i, ord: base?.ord ?? i };
  });
  parsed.sort((a, b) => (a.ord - b.ord) || (a.origIdx - b.origIdx));

  return parsed.map(({ p, base }, idx) => {
    const pg = Math.floor(idx / per);
    const slotIdx = idx % per;
    if (base) {
      return { ...p, lay: base, idx, pg };
    }
    const slot = defaultSlot(slotIdx, per);
    const r = (((p.id.charCodeAt(0) + p.id.charCodeAt(1)) % 5) - 2) * 1.1;
    return { ...p, lay: { ...slot, r, z: slotIdx, f: 1, style: 'polaroid', ord: idx }, idx, pg };
  });
}

export function useMobile() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 639px)');
    const f = () => setM(q.matches); f();
    q.addEventListener('change', f); return () => q.removeEventListener('change', f);
  }, []);
  return m;
}

export type Drag = { id: string; mode: 'move' | 'size' | 'rot'; sx: number; sy: number; l0: Lay; moved: boolean };
