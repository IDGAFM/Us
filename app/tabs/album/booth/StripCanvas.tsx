import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent, ReactElement } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useBitmaps, useStickerImgs } from './assets';
import { drawStrip, getFonts, measureCtx, stickerBox, type DrawData } from './draw';
import { H, W, clamp, type Sticker } from './types';

export function useFontsReady(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let dead = false;
    const f = getFonts();
    const done = () => {
      if (!dead) setOk(true);
    };
    Promise.all([document.fonts.load(`700 40px ${f.hand}`, 'Мы'), document.fonts.load(`800 40px ${f.ui}`, 'Мы')]).then(done, done);
    return () => {
      dead = true;
    };
  }, []);
  return ok;
}

export interface StripProps {
  sb: SupabaseClient;
  data: DrawData & { left: string[]; right: string[] };
  interactive?: boolean;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (id: string, patch: Partial<Sticker>) => void;
  /** Плотность пикселей canvas относительно 720×1800. */
  scale?: number;
  className?: string;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const ang = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.y - a.y, b.x - a.x);

export function StripCanvas({ sb, data, interactive, selected, onSelect, onChange, scale = 1.5, className }: StripProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const fontsOk = useFontsReady();
  const left = useBitmaps(sb, data.left);
  const right = useBitmaps(sb, data.right);
  const imgs = useStickerImgs(data.stickers);

  // Рисуем на каждый рендер (кадр-в-кадр через rAF): данных мало, зато всегда актуально.
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const raf = requestAnimationFrame(() => {
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawStrip(ctx, data, { left, right, imgs });
    });
    return () => cancelAnimationFrame(raf);
  });

  // Прозрачные «ручки» поверх canvas: ловят касания только на самих стикерах,
  // поэтому страница спокойно скроллится, если палец лёг на пустое место ленты.
  const handles: ReactElement[] = [];
  if (interactive && fontsOk) {
    const f = getFonts();
    const mc = measureCtx();
    for (const st of data.stickers) {
      const box = stickerBox(mc, st, imgs, f);
      if (!box) continue;
      handles.push(
        <Handle
          key={st.id}
          st={st}
          box={box}
          selected={selected === st.id}
          getRect={() => (wrap.current as HTMLDivElement).getBoundingClientRect()}
          onSelect={() => onSelect?.(st.id)}
          onChange={(p) => onChange?.(st.id, p)}
        />,
      );
    }
  }

  return (
    <div ref={wrap} className={`relative select-none ${className || ''}`} onPointerDown={() => interactive && onSelect?.(null)}>
      <canvas ref={ref} width={W * scale} height={H * scale} className="block h-auto w-full rounded-2xl" style={{ aspectRatio: `${W} / ${H}` }} />
      {handles}
    </div>
  );
}

interface HandleProps {
  st: Sticker;
  box: { w: number; h: number };
  selected: boolean;
  getRect: () => DOMRect;
  onSelect: () => void;
  onChange: (p: Partial<Sticker>) => void;
}

function Handle({ st, box, selected, getRect, onSelect, onChange }: HandleProps) {
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; a0: number; s0: number; r0: number } | null>(null);
  const pos = useRef({ x: st.x, y: st.y });
  const stRef = useRef(st);
  stRef.current = st;

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    onSelect();
    pos.current = { x: stRef.current.x, y: stRef.current.y };
    if (pts.current.size === 2) {
      const [a, b] = Array.from(pts.current.values());
      pinch.current = { d0: dist(a, b) || 1, a0: ang(a, b), s0: stRef.current.s, r0: stRef.current.r };
    }
  };

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pts.current.set(e.pointerId, cur);
    if (pts.current.size >= 2 && pinch.current) {
      const [a, b] = Array.from(pts.current.values());
      const p = pinch.current;
      onChange({ s: clamp((p.s0 * dist(a, b)) / p.d0, 0.04, 1.4), r: p.r0 + ((ang(a, b) - p.a0) * 180) / Math.PI });
    } else if (pts.current.size === 1) {
      const rect = getRect();
      pos.current = {
        x: clamp(pos.current.x + (cur.x - prev.x) / rect.width, 0, 1),
        y: clamp(pos.current.y + (cur.y - prev.y) / rect.height, 0, 1),
      };
      onChange({ x: pos.current.x, y: pos.current.y });
    }
  };

  const up = (e: RPointerEvent<HTMLDivElement>) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) pinch.current = null;
    if (pts.current.size === 1) {
      // остался один палец — продолжаем перетаскивание с текущей точки
      pos.current = { x: stRef.current.x, y: stRef.current.y };
    }
  };

  return (
    <div
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      style={{
        position: 'absolute',
        left: `${st.x * 100}%`,
        top: `${st.y * 100}%`,
        width: `${(box.w / W) * 100}%`,
        height: `${(box.h / H) * 100}%`,
        minWidth: 44,
        minHeight: 44,
        transform: `translate(-50%, -50%) rotate(${st.r}deg)`,
        touchAction: 'none',
        cursor: 'grab',
        outline: selected ? '2px dashed #4DA3FF' : 'none',
        outlineOffset: 2,
        borderRadius: 8,
      }}
    />
  );
}
