import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent, ReactElement, WheelEvent as RWheelEvent } from 'react';
import { X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useBitmaps, useStickerImgs } from './assets';
import { drawStrip, getFonts, measureCtx, stickerBox, stripHeight, type DrawData } from './draw';
import { W, clamp, type Sticker } from './types';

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
  onDelete?: (id: string) => void;
  /** Плотность пикселей canvas относительно 720×1800. */
  scale?: number;
  className?: string;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const ang = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.y - a.y, b.x - a.x);

export function StripCanvas({ sb, data, interactive, selected, onSelect, onChange, onDelete, scale = 1.5, className }: StripProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const fontsOk = useFontsReady();
  const left = useBitmaps(sb, data.left);
  const right = useBitmaps(sb, data.right);
  const imgs = useStickerImgs(data.stickers);
  const H = stripHeight(data);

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
          H={H}
          box={box}
          selected={selected === st.id}
          getRect={() => (wrap.current as HTMLDivElement).getBoundingClientRect()}
          onSelect={() => onSelect?.(st.id)}
          onChange={(p) => onChange?.(st.id, p)}
          onDelete={onDelete ? () => onDelete(st.id) : undefined}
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
  H: number;
  box: { w: number; h: number };
  selected: boolean;
  getRect: () => DOMRect;
  onSelect: () => void;
  onChange: (p: Partial<Sticker>) => void;
  onDelete?: () => void;
}

function Handle({ st, H, box, selected, getRect, onSelect, onChange, onDelete }: HandleProps) {
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; a0: number; s0: number; r0: number } | null>(null);
  const resize = useRef<{ id: number; d0: number; s0: number } | null>(null);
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
      onChange({ s: clamp((p.s0 * dist(a, b)) / p.d0, 0.03, 1.4), r: p.r0 + ((ang(a, b) - p.a0) * 180) / Math.PI });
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
      pos.current = { x: stRef.current.x, y: stRef.current.y };
    }
  };

  // Масштабирование перетаскиванием правого нижнего уголка
  const resizeDown = (e: RPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = getRect();
    const cx = rect.left + stRef.current.x * rect.width;
    const cy = rect.top + stRef.current.y * rect.height;
    const d0 = Math.hypot(e.clientX - cx, e.clientY - cy) || 1;
    resize.current = { id: e.pointerId, d0, s0: stRef.current.s };
  };

  const resizeMove = (e: RPointerEvent<HTMLButtonElement>) => {
    if (!resize.current || resize.current.id !== e.pointerId) return;
    e.stopPropagation();
    const rect = getRect();
    const cx = rect.left + stRef.current.x * rect.width;
    const cy = rect.top + stRef.current.y * rect.height;
    const d = Math.hypot(e.clientX - cx, e.clientY - cy);
    onChange({ s: clamp((resize.current.s0 * d) / resize.current.d0, 0.03, 1.4) });
  };

  const resizeUp = (e: RPointerEvent<HTMLButtonElement>) => {
    if (resize.current?.id === e.pointerId) {
      e.stopPropagation();
      resize.current = null;
    }
  };

  // Колесо мыши на десктопе для быстрого уменьшения/увеличения выбранного стикера
  const onWheel = (e: RWheelEvent<HTMLDivElement>) => {
    if (!selected) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    onChange({ s: clamp(stRef.current.s * factor, 0.03, 1.4) });
  };

  return (
    <div
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onWheel={onWheel}
      style={{
        position: 'absolute',
        left: `${st.x * 100}%`,
        top: `${st.y * 100}%`,
        width: `${(box.w / W) * 100}%`,
        height: `${(box.h / H) * 100}%`,
        minWidth: 36,
        minHeight: 36,
        transform: `translate(-50%, -50%) rotate(${st.r}deg)`,
        touchAction: 'none',
        cursor: 'grab',
        outline: selected ? '2px dashed #4DA3FF' : 'none',
        outlineOffset: 2,
        borderRadius: 8,
      }}
    >
      {selected && onDelete && (
        <button
          type="button"
          aria-label="Удалить стикер"
          onPointerDown={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="absolute -right-3 -top-3 z-20 grid h-7 w-7 place-items-center rounded-full bg-coral text-ink shadow-lg ring-2 ring-[#120c1f] active:scale-90"
        >
          <X size={14} strokeWidth={2.5} />
        </button>
      )}

      {selected && (
        <button
          type="button"
          aria-label="Изменить размер стикера"
          title="Потяни, чтобы изменить размер"
          onPointerDown={resizeDown}
          onPointerMove={resizeMove}
          onPointerUp={resizeUp}
          onPointerCancel={resizeUp}
          className="absolute -bottom-3 -right-3 z-20 grid h-7 w-7 cursor-nwse-resize place-items-center rounded-full bg-gold text-ink shadow-lg ring-2 ring-[#120c1f] active:scale-90"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 2h4v4" />
            <path d="M6 14H2v-4" />
            <path d="M14 2L9.5 6.5" />
            <path d="M2 14l4.5-4.5" />
          </svg>
        </button>
      )}
    </div>
  );
}