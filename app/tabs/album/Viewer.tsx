import { useEffect, useRef, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import { Media } from '../../components/Media';
import { type Photo, type PhotoReaction, type PhotoReactions } from '../../shared/types';
import { inp } from '../../shared/ui';

const REACTIONS = ['❤️', '🥰', '🥺', '😂', '🔥', '🤍'] as const;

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
  reactions?: PhotoReactions;
  onReact?: (p: Photo, val: PhotoReaction | null) => void;
  onClose: () => void;
  onDel: (p: Photo) => void;
  onCap: (p: Photo, v: string) => void;
}) {
  const capRef = useRef<HTMLInputElement>(null);
  const myReact = reactions[me] || null;
  const partnerEntry = Object.entries(reactions).find(([uid]) => uid !== me);
  const partnerReact = partnerEntry ? partnerEntry[1] : null;

  const [noteDraft, setNoteDraft] = useState(myReact?.note || '');

  useEffect(() => {
    setNoteDraft(myReact?.note || '');
  }, [p.id, myReact?.note]);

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

  const pickEmoji = (emoji: string) => {
    if (!onReact) return;
    if (myReact?.emoji === emoji && !noteDraft.trim()) {
      onReact(p, null);
    } else {
      onReact(p, { emoji, note: noteDraft.trim() || undefined });
    }
  };

  const saveNote = () => {
    if (!onReact) return;
    const clean = noteDraft.trim();
    const emoji = myReact?.emoji || '❤️';
    if (!clean && !myReact?.emoji) {
      onReact(p, null);
    } else {
      onReact(p, { emoji, note: clean || undefined });
    }
  };

  return (
    <div key={p.id} className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4 backdrop-blur-sm" onClick={handleClose}>
      <div className="grid max-h-full w-full max-w-3xl gap-3 overflow-auto rounded-3xl bg-plum p-4 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end">
          <button onClick={handleClose} aria-label="Закрыть" className="rounded-full p-1 text-lilac/70"><X size={20} /></button>
        </div>

        <Media p={p} cls="mx-auto max-h-[54vh] w-auto max-w-full rounded-xl object-contain" />

        {/* Реакции и заметки обоих */}
        {(partnerReact || myReact) && (
          <div className="grid gap-2 sm:grid-cols-2">
            {partnerReact && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-ink/60 px-3.5 py-2.5 ring-1 ring-coral/35">
                <span className="text-2xl leading-none">{partnerReact.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-coral">Реакция партнёра ♥</p>
                  <p className="text-sm text-lilac">{partnerReact.note || 'Без комментария'}</p>
                </div>
              </div>
            )}
            {myReact && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-ink/60 px-3.5 py-2.5 ring-1 ring-gold/35">
                <span className="text-2xl leading-none">{myReact.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium text-gold">Твоя реакция</p>
                    {onReact && (
                      <button type="button" onClick={() => { setNoteDraft(''); onReact(p, null); }} className="text-[11px] text-lilac/45 hover:text-coral">
                        убрать
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-lilac">{myReact.note || 'Без комментария'}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {onReact && (
          <div className="grid gap-2 rounded-2xl bg-ink/40 p-3 ring-1 ring-white/10">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {REACTIONS.map((emoji) => {
                const active = myReact?.emoji === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => pickEmoji(emoji)}
                    className={`rounded-full px-3 py-1 text-lg transition active:scale-95 ${
                      active ? 'bg-coral/25 ring-2 ring-coral' : 'bg-ink/60 ring-1 ring-white/10 hover:bg-ink'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                value={noteDraft}
                maxLength={90}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    saveNote();
                  }
                }}
                placeholder="Твоя мини-реакция или коммент к фото…"
                className={inp + ' !py-2 text-xs'}
              />
              <button
                type="button"
                onClick={saveNote}
                className="flex shrink-0 items-center gap-1 rounded-2xl bg-coral px-3.5 py-2 text-xs font-semibold text-ink active:scale-95"
              >
                <Check size={14} />
                <span>Ок</span>
              </button>
            </div>
          </div>
        )}

        <input
          ref={capRef}
          defaultValue={p.caption || ''}
          placeholder="общая подпись на карточке…"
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