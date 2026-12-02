import { useEffect, useRef } from 'react';
import { Trash2, X } from 'lucide-react';
import { Media } from '../../components/Media';
import { type Photo } from '../../shared/types';
import { inp } from '../../shared/ui';

const REACTIONS = ['❤️', '🥰', '🥺'] as const;

export function Viewer({
  p,
  me,
  reactions = {},
  onReact,
  onClose,
  onDel,
  onCap,
}: {
  p: Photo;
  me: string;
  reactions?: Record<string, string>;
  onReact?: (p: Photo, emoji: string | null) => void;
  onClose: () => void;
  onDel: (p: Photo) => void;
  onCap: (p: Photo, v: string) => void;
}) {
  const capRef = useRef<HTMLInputElement>(null);

  const flushCap = () => {
    const val = capRef.current?.value ?? '';
    if (val !== (p.caption || '')) onCap(p, val);
  };

  const handleClose = () => {
    flushCap();
    onClose();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const myEmoji = reactions[me] || null;

  return (
    <div key={p.id} className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4 backdrop-blur-sm" onClick={handleClose}>
      <div className="grid max-h-full w-full max-w-3xl gap-3 overflow-auto rounded-3xl bg-plum p-4 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end">
          <button onClick={handleClose} aria-label="Закрыть" className="rounded-full p-1 text-lilac/70"><X size={20} /></button>
        </div>

        <Media p={p} cls="mx-auto max-h-[60vh] w-auto max-w-full rounded-xl object-contain" />

        {onReact && (
          <div className="flex items-center justify-center gap-2">
            {REACTIONS.map((emoji) => {
              const active = myEmoji === emoji;
              const cnt = Object.values(reactions).filter((x) => x === emoji).length;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact(p, active ? null : emoji)}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-lg transition active:scale-95 ${
                    active ? 'bg-coral/25 ring-2 ring-coral' : 'bg-ink/50 ring-1 ring-white/15 hover:bg-ink/75'
                  }`}
                >
                  <span>{emoji}</span>
                  {cnt > 0 && <span className="text-xs font-semibold tabular-nums text-lilac">{cnt}</span>}
                </button>
              );
            })}
          </div>
        )}

        <input
          ref={capRef}
          defaultValue={p.caption || ''}
          placeholder="подпись…"
          onBlur={flushCap}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              flushCap();
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
          className={inp + ' text-center font-hand text-2xl'}
        />

        <div className="flex items-center justify-between text-xs text-lilac/50">
          <span>{new Date(p.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}{p.author !== me ? ' ♥' : ''}</span>
          <button onClick={() => onDel(p)} className="flex items-center gap-1 text-coral"><Trash2 size={14} />Удалить</button>
        </div>
      </div>
    </div>
  );
}