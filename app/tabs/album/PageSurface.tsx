import { useRef } from 'react';
import { Loader2, Play, Plus } from 'lucide-react';
import { Media } from '../../components/Media';
import { type Photo, type PhotoReactions } from '../../shared/types';
import { PhotoCardFrame } from './PhotoCardFrame';
import { FRAME_STYLES, clamp, getPhotoStyle, rnd, type Drag, type FrameStyle, type LP, type Lay, type SurfaceEntry } from './helpers';

export function PageSurface({ entries, editing, sel, busy, defaultStyle, reactionsMap = {}, me, onSel, onOpen, onLay, onCommit, onUpload }: {
  entries: SurfaceEntry[]; editing: boolean; sel: string | null; busy: string; defaultStyle: FrameStyle;
  reactionsMap?: Record<string, PhotoReactions>;
  me?: string;
  onSel: (id: string | null) => void; onOpen: (p: Photo) => void;
  onLay: (id: string, l: Lay) => void; onCommit: (id: string) => void;
  onUpload: (f: FileList | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const activeStyleMeta = FRAME_STYLES.find((s) => s.id === defaultStyle) || FRAME_STYLES[0];

  const start = (e: React.PointerEvent, p: LP, mode: Drag['mode']) => {
    if (!editing) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: p.id, mode, sx: e.clientX, sy: e.clientY, l0: p.lay, moved: false };
    onSel(p.id);
  };
  const move = (e: React.PointerEvent, p: LP) => {
    const d = drag.current; if (!d || d.id !== p.id || !ref.current) return;
    const r = ref.current.getBoundingClientRect(), l = d.l0;
    const dxp = e.clientX - d.sx, dyp = e.clientY - d.sy;
    if (Math.abs(dxp) + Math.abs(dyp) > 3) d.moved = true;
    if (!d.moved) return;
    let n: Lay = l;
    if (d.mode === 'move') {
      n = { ...l, x: rnd(clamp(l.x + (dxp / r.width) * 100, -5, 105 - l.w)), y: rnd(clamp(l.y + (dyp / r.height) * 100, -5, 105 - l.h)) };
    } else if (d.mode === 'size') {
      const a = (l.r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      const lx = dxp * c + dyp * s, ly = -dxp * s + dyp * c;
      n = { ...l, w: rnd(clamp(l.w + (lx / r.width) * 100, 12, 100)), h: rnd(clamp(l.h + (ly / r.height) * 100, 10, 100)) };
    } else {
      const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
      let a = (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI + 90;
      if (a > 180) a -= 360;
      n = { ...l, r: Math.abs(a) < 4 ? 0 : Math.round(a) };
    }
    onLay(p.id, n);
  };
  const end = (p: LP) => { const d = drag.current; drag.current = null; if (d && d.id === p.id && d.moved) onCommit(p.id); };

  return (
    <div ref={ref} className="relative h-full w-full" onPointerDown={() => editing && onSel(null)}>
      {entries.map((item) => {
        if ('slot' in item) {
          const s = item.slot;
          return (
            <label key="add-slot" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}
              style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, zIndex: 1 }}
              className="absolute grid cursor-pointer place-items-center rounded-xl border-2 border-dashed border-ink/25 bg-ink/[0.02] text-ink/60 transition hover:border-coral hover:bg-coral/5 hover:text-coral">
              <span className="grid justify-items-center gap-1 px-2 text-center">
                {busy ? <Loader2 className="animate-spin" size={26} /> : <Plus size={30} />}
                <span className="font-hand text-base leading-5 sm:text-2xl sm:leading-6">{busy || 'Добавить'}</span>
                {!busy && (
                  <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-medium text-ink/70 sm:text-xs">
                    {activeStyleMeta.badge} {activeStyleMeta.label}
                  </span>
                )}
              </span>
              <input type="file" multiple accept="image/*,video/*,.heic,.heif" hidden disabled={!!busy} onChange={(e) => { onUpload(e.target.files); e.target.value = ''; }} />
            </label>
          );
        }
        const p = item as LP;
        const l = p.lay, on = editing && sel === p.id;
        const frameStyle = getPhotoStyle(l);
        const rEntries = Object.entries(reactionsMap[p.id] || {});
        const notedList = rEntries.filter(([, r]) => !!r.note);
        const emojiOnlyList = rEntries.filter(([, r]) => !r.note).map(([, r]) => r);
        const isPolaroid = frameStyle === 'polaroid';

        return (
          <div
            key={p.id}
            role={!editing ? 'button' : undefined}
            tabIndex={!editing ? 0 : undefined}
            onPointerDown={(e) => start(e, p, 'move')}
            onPointerMove={(e) => move(e, p)}
            onPointerUp={() => end(p)}
            onPointerCancel={() => end(p)}
            onClick={(e) => {
              if (editing) return;
              e.stopPropagation();
              onOpen(p);
            }}
            onKeyDown={(e) => {
              if (!editing && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onOpen(p);
              }
            }}
            className={`absolute select-none ${editing ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer transition-transform hover:scale-[1.02]'}`}
            style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, height: `${l.h}%`, transform: `rotate(${l.r}deg)`, zIndex: l.z + 2 + (on ? 1000 : 0), touchAction: editing ? 'none' : 'auto' }}
          >
            <PhotoCardFrame p={p} style={frameStyle} on={on}>
              <Media p={p} cls="pointer-events-none absolute inset-0 h-full w-full object-cover" preview />
              {p.kind === 'video' && (
                <span className="pointer-events-none absolute inset-0 grid place-items-center">
                  <span className="rounded-full bg-black/45 p-1.5 text-white"><Play size={14} className="fill-white" /></span>
                </span>
              )}
            </PhotoCardFrame>

            {/* Личные подписи поверх нижней части фото (не перекрывают общую подпись снизу рамки) */}
            {!editing && notedList.length > 0 && (
              <div
                className={`pointer-events-none absolute left-2 right-2 z-20 flex flex-col items-start gap-1 ${
                  isPolaroid ? 'bottom-8 sm:bottom-10' : 'bottom-2'
                }`}
              >
                {notedList.map(([uid, r]) => {
                  const isMine = me ? uid === me : false;
                  return (
                    <span
                      key={uid}
                      className={`inline-flex max-w-full items-start gap-1 rounded-xl bg-[#1A1128]/90 px-2 py-0.5 text-[10px] leading-tight text-white shadow-md ring-1 backdrop-blur-sm sm:text-[11px] ${
                        isMine ? 'ring-gold/55' : 'ring-coral/55'
                      }`}
                    >
                      <span className="shrink-0">{r.emoji}</span>
                      <span className="line-clamp-2 break-words">{r.note}</span>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Реакции без текста */}
            {!editing && emojiOnlyList.length > 0 && (
              <span className="pointer-events-none absolute -top-1.5 -right-1 z-20 flex items-center gap-0.5 rounded-full bg-[#1A1128]/90 px-1.5 py-0.5 text-xs shadow-md ring-1 ring-white/20">
                {emojiOnlyList.map((r, i) => (
                  <span key={i}>{r.emoji}</span>
                ))}
              </span>
            )}

            {on && <>
              <span onPointerDown={(e) => start(e, p, 'rot')} style={{ touchAction: 'none' }} className="absolute left-1/2 top-1 grid h-8 w-8 -translate-x-1/2 cursor-grab place-items-center rounded-full bg-gold text-base text-ink shadow ring-2 ring-white">↻</span>
              <span onPointerDown={(e) => start(e, p, 'size')} style={{ touchAction: 'none' }} className="absolute bottom-1 right-1 grid h-8 w-8 cursor-nwse-resize place-items-center rounded-full bg-coral text-base text-ink shadow ring-2 ring-white">⤡</span>
            </>}
          </div>
        );
      })}
    </div>
  );
}