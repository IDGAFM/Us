import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, MessageCircle, Trash2, X } from 'lucide-react';
import { Media } from '../../components/Media';
import { type Photo, type PhotoReaction, type PhotoReactions } from '../../shared/types';
import { inp } from '../../shared/ui';

const REACTIONS = ['❤️', '🥰', '🥺', '😂', '🔥', '🤍'] as const;

export function Viewer({
  p,
  me,
  reactions = {},
  onReact,
  onPrev,
  onNext,
  onClose,
  onDel,
  onCap,
}: {
  p: Photo;
  me: string;
  reactions?: PhotoReactions;
  onReact?: (p: Photo, val: PhotoReaction | null) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
  onDel: (p: Photo) => void;
  onCap: (p: Photo, v: string) => void;
}) {
  const capRef = useRef<HTMLInputElement>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);
  const focusedNoteRef = useRef(false);

  const myReact = reactions[me] || null;
  const partnerEntry = Object.entries(reactions).find(([uid]) => uid !== me);
  const partnerReact = partnerEntry ? partnerEntry[1] : null;

  const [noteDraft, setNoteDraft] = useState(myReact?.note || '');
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    if (!focusedNoteRef.current) {
      setNoteDraft(myReact?.note || '');
    }
  }, [p.id, myReact?.note]);

  const flushCap = () => {
    const val = capRef.current?.value ?? '';
    if (val !== (p.caption || '')) onCap(p, val);
  };

  const flushNote = () => {
    if (!onReact) return;
    const raw = noteInputRef.current?.value ?? noteDraft;
    const clean = raw.trim();
    const prevNote = myReact?.note || '';
    if (clean === prevNote) return;

    if (!clean && !myReact?.emoji) {
      onReact(p, null);
    } else {
      onReact(p, {
        emoji: myReact?.emoji || '❤️',
        note: clean || undefined,
      });
    }
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const goPrev = () => {
    if (!onPrev) return;
    flushCap();
    flushNote();
    onPrev();
  };

  const goNext = () => {
    if (!onNext) return;
    flushCap();
    flushNote();
    onNext();
  };

  const handleClose = () => {
    flushCap();
    flushNote();
    onClose();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' && onPrev) goPrev();
      if (e.key === 'ArrowRight' && onNext) goNext();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const pickEmoji = (emoji: string) => {
    if (!onReact) return;
    const clean = (noteInputRef.current?.value ?? noteDraft).trim();
    if (myReact?.emoji === emoji && !clean) {
      onReact(p, null);
    } else {
      onReact(p, { emoji, note: clean || undefined });
    }
  };

  const liveMyNote = noteDraft.trim();

  return (
    <div key={p.id} className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4 backdrop-blur-sm" onClick={handleClose}>
      <div className="grid max-h-full w-full max-w-3xl gap-3 overflow-auto rounded-3xl bg-plum p-4 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {onPrev && (
              <button onClick={goPrev} aria-label="Предыдущее фото" className="rounded-full bg-white/5 p-1.5 text-lilac/80 ring-1 ring-white/10 hover:text-lilac">
                <ChevronLeft size={18} />
              </button>
            )}
            {onNext && (
              <button onClick={goNext} aria-label="Следующее фото" className="rounded-full bg-white/5 p-1.5 text-lilac/80 ring-1 ring-white/10 hover:text-lilac">
                <ChevronRight size={18} />
              </button>
            )}
          </div>
          <button onClick={handleClose} aria-label="Закрыть" className="rounded-full p-1 text-lilac/70 hover:text-lilac">
            <X size={20} />
          </button>
        </div>

        {/* Фото с живым предпросмотром личных подписей с сердечком */}
        <div className="relative mx-auto flex max-w-full justify-center">
          <Media p={p} cls="mx-auto max-h-[52vh] w-auto max-w-full rounded-xl object-contain" />
          {(liveMyNote || partnerReact?.note) && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-1">
              {partnerReact?.note && (
                <span className="inline-flex max-w-[90%] items-center gap-1.5 rounded-full bg-[#1A1128]/90 px-3 py-1 text-xs text-white shadow-lg ring-1 ring-coral/50 backdrop-blur-sm">
                  <span>{partnerReact.emoji}</span>
                  <span className="truncate">{partnerReact.note}</span>
                </span>
              )}
              {liveMyNote && (
                <span className="inline-flex max-w-[90%] items-center gap-1.5 rounded-full bg-[#1A1128]/90 px-3 py-1 text-xs text-white shadow-lg ring-1 ring-gold/55 backdrop-blur-sm">
                  <span>{myReact?.emoji || '❤️'}</span>
                  <span className="truncate">{liveMyNote}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Общий блок комментариев и реакций обоих */}
        <div className="grid gap-2 rounded-2xl bg-ink/45 p-3 ring-1 ring-white/10">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-lilac/70">
            <span className="flex items-center gap-1.5">
              <MessageCircle size={13} className="text-coral" />
              <span>Личные надписи на фото и реакции</span>
            </span>
            {savedFlag && <span className="text-[11px] font-semibold text-emerald-400">Сохранено ✓</span>}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-2xl bg-ink/65 px-3.5 py-2.5 ring-1 ring-coral/30">
              <span className="text-2xl leading-none">{partnerReact?.emoji || '💭'}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-coral">Партнёр ♥</p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-lilac">
                  {partnerReact?.note || (partnerReact ? 'Поставил(а) реакцию' : 'Пока без надписи')}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl bg-ink/65 px-3.5 py-2.5 ring-1 ring-gold/30">
              <span className="text-2xl leading-none">{myReact?.emoji || '❤️'}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-gold">Твоя надпись на фото</p>
                  {onReact && myReact && (
                    <button
                      type="button"
                      onClick={() => {
                        setNoteDraft('');
                        onReact(p, null);
                      }}
                      className="text-[11px] text-lilac/45 hover:text-coral"
                    >
                      убрать
                    </button>
                  )}
                </div>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-lilac">
                  {liveMyNote || (myReact ? 'Поставил(а) реакцию' : 'Напиши ниже — появится прямо на фото')}
                </p>
              </div>
            </div>
          </div>

          {onReact && (
            <div className="mt-1 grid gap-2">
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
                  ref={noteInputRef}
                  value={noteDraft}
                  maxLength={140}
                  onFocus={() => {
                    focusedNoteRef.current = true;
                  }}
                  onBlur={() => {
                    focusedNoteRef.current = false;
                    flushNote();
                  }}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      flushNote();
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  placeholder="Твоя личная надпись на фото (сохранится с сердечком)…"
                  className={inp + ' !py-2 text-xs'}
                />
                <button
                  type="button"
                  onClick={flushNote}
                  className="flex shrink-0 items-center gap-1 rounded-2xl bg-coral px-3.5 py-2 text-xs font-semibold text-ink active:scale-95"
                >
                  <Check size={14} />
                  <span>Ок</span>
                </button>
              </div>
            </div>
          )}
        </div>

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
          <span>
            {new Date(p.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}
            {p.author !== me ? ' ♥' : ''}
          </span>
          <button onClick={() => onDel(p)} className="flex items-center gap-1 text-coral">
            <Trash2 size={14} />Удалить
          </button>
        </div>
      </div>
    </div>
  );
}