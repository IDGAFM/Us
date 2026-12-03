import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, MessageCircle, Mic, Square, Trash2, X } from 'lucide-react';
import { sb } from '../../../lib/supabase';
import { Media } from '../../components/Media';
import { VoicePill } from '../../components/VoicePill';
import { formatSec, startVoiceRecorder, type RecordedMedia } from '../../shared/recorder';
import { type Photo, type PhotoReaction, type PhotoReactions } from '../../shared/types';
import { inp } from '../../shared/ui';
import { urlCache } from '../../shared/utils';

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
  const [, bumpUrls] = useState(0);

  const myReact = reactions[me] || null;
  const partnerEntry = Object.entries(reactions).find(([uid]) => uid !== me);
  const partnerReact = partnerEntry ? partnerEntry[1] : null;

  const [noteDraft, setNoteDraft] = useState(myReact?.note || '');
  const [savedFlag, setSavedFlag] = useState(false);
  const [voiceRec, setVoiceRec] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const recCtrlRef = useRef<Awaited<ReturnType<typeof startVoiceRecorder>> | null>(null);

  useEffect(() => {
    if (!focusedNoteRef.current) {
      setNoteDraft(myReact?.note || '');
    }
  }, [p.id, myReact?.note]);

  useEffect(() => {
    const paths = [myReact?.voicePath, partnerReact?.voicePath].filter(
      (x): x is string => Boolean(x) && !urlCache.has(x)
    );
    if (!paths.length) return;
    let alive = true;
    sb.storage
      .from('album')
      .createSignedUrls(paths, 86400)
      .then(({ data }) => {
        if (!alive) return;
        (data || []).forEach((x) => {
          if (x.path && x.signedUrl) urlCache.set(x.path, x.signedUrl);
        });
        bumpUrls((n) => n + 1);
      });
    return () => {
      alive = false;
    };
  }, [myReact?.voicePath, partnerReact?.voicePath]);

  useEffect(() => {
    return () => {
      recCtrlRef.current?.cancel();
    };
  }, [p.id]);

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

    if (!clean && !myReact?.emoji && !myReact?.voicePath) {
      onReact(p, null);
    } else {
      onReact(p, {
        emoji: myReact?.emoji || '❤️',
        note: clean || undefined,
        voicePath: myReact?.voicePath,
        voiceDur: myReact?.voiceDur,
      });
    }
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const saveVoiceMemo = async (rec: RecordedMedia) => {
    if (!onReact) return;
    setVoiceBusy(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `${safeUid}/voice_${p.id}_${Date.now()}.${rec.ext}`;
      const up = await sb.storage.from('album').upload(path, rec.blob, {
        contentType: rec.mimeType,
      });
      if (up.error) throw up.error;
      if (myReact?.voicePath) {
        await sb.storage.from('album').remove([myReact.voicePath]).catch(() => {});
        urlCache.delete(myReact.voicePath);
      }
      const clean = (noteInputRef.current?.value ?? noteDraft).trim();
      onReact(p, {
        emoji: myReact?.emoji || '🎙️',
        note: clean || undefined,
        voicePath: path,
        voiceDur: rec.duration,
      });
    } catch (err: any) {
      alert('Не удалось сохранить голосовое: ' + (err?.message || 'ошибка'));
    }
    setVoiceBusy(false);
  };

  const toggleVoiceRecord = async () => {
    if (voiceBusy || !onReact) return;
    if (voiceRec) {
      const ctrl = recCtrlRef.current;
      recCtrlRef.current = null;
      setVoiceRec(false);
      setVoiceSec(0);
      const res = await ctrl?.stop();
      if (res) await saveVoiceMemo(res);
      return;
    }

    try {
      setVoiceSec(0);
      const ctrl = await startVoiceRecorder(
        15,
        (sec) => setVoiceSec(sec),
        (autoRes) => {
          recCtrlRef.current = null;
          setVoiceRec(false);
          setVoiceSec(0);
          if (autoRes) void saveVoiceMemo(autoRes);
        }
      );
      recCtrlRef.current = ctrl;
      setVoiceRec(true);
    } catch (err: any) {
      alert(err?.message || 'Не удалось получить доступ к микрофону');
    }
  };

  const removeMyVoice = async () => {
    if (!onReact || !myReact?.voicePath || voiceBusy) return;
    setVoiceBusy(true);
    await sb.storage.from('album').remove([myReact.voicePath]).catch(() => {});
    urlCache.delete(myReact.voicePath);
    const clean = (noteInputRef.current?.value ?? noteDraft).trim();
    if (!clean && (!myReact.emoji || myReact.emoji === '🎙️')) {
      onReact(p, null);
    } else {
      onReact(p, {
        emoji: myReact.emoji,
        note: clean || undefined,
      });
    }
    setVoiceBusy(false);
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
    if (myReact?.emoji === emoji && !clean && !myReact?.voicePath) {
      onReact(p, null);
    } else {
      onReact(p, {
        emoji,
        note: clean || undefined,
        voicePath: myReact?.voicePath,
        voiceDur: myReact?.voiceDur,
      });
    }
  };

  const liveMyNote = noteDraft.trim();
  const partnerVoiceUrl = partnerReact?.voicePath ? urlCache.get(partnerReact.voicePath) : undefined;
  const myVoiceUrl = myReact?.voicePath ? urlCache.get(myReact.voicePath) : undefined;

  return (
    <div
      key={p.id}
      className="fixed inset-0 z-[70] grid place-items-center bg-black/80 backdrop-blur-sm"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
      onClick={handleClose}
    >
      <div
        className="grid w-full max-w-3xl gap-3 overflow-y-auto overscroll-contain rounded-3xl bg-plum p-3.5 ring-1 ring-white/10 sm:p-4"
        style={{
          maxHeight: 'calc(100dvh - 1.5rem - env(safe-area-inset-top) - env(safe-area-inset-bottom))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-20 -mx-3.5 -mt-3.5 flex items-center justify-between bg-plum/95 px-3.5 py-2.5 backdrop-blur-md sm:-mx-4 sm:-mt-4 sm:px-4">
          <div className="flex items-center gap-1.5">
            {onPrev && (
              <button
                type="button"
                onClick={goPrev}
                aria-label="Предыдущее фото"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-lilac ring-1 ring-white/15 active:scale-95"
              >
                <ChevronLeft size={18} />
              </button>
            )}
            {onNext && (
              <button
                type="button"
                onClick={goNext}
                aria-label="Следующее фото"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-lilac ring-1 ring-white/15 active:scale-95"
              >
                <ChevronRight size={18} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Закрыть"
            className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-lilac ring-1 ring-white/15 transition hover:bg-coral hover:text-ink active:scale-95"
          >
            <X size={18} />
          </button>
        </div>

        {/* Фото с живым предпросмотром личных подписей */}
        <div className="relative mx-auto flex w-full justify-center">
          <Media p={p} cls="mx-auto max-h-[36vh] w-auto max-w-full rounded-xl object-contain sm:max-h-[48vh]" />
          {(liveMyNote || partnerReact?.note) && (
            <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-center gap-1">
              {partnerReact?.note && (
                <span className="inline-flex max-w-[92%] items-center gap-1.5 rounded-full bg-[#1A1128]/90 px-3 py-1 text-xs text-white shadow-lg ring-1 ring-coral/50 backdrop-blur-sm">
                  <span>{partnerReact.emoji}</span>
                  <span className="truncate">{partnerReact.note}</span>
                </span>
              )}
              {liveMyNote && (
                <span className="inline-flex max-w-[92%] items-center gap-1.5 rounded-full bg-[#1A1128]/90 px-3 py-1 text-xs text-white shadow-lg ring-1 ring-gold/55 backdrop-blur-sm">
                  <span>{myReact?.emoji || '❤️'}</span>
                  <span className="truncate">{liveMyNote}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Общий блок комментариев, голосовых и реакций обоих */}
        <div className="grid gap-2 rounded-2xl bg-ink/45 p-2.5 ring-1 ring-white/10 sm:p-3">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-lilac/70">
            <span className="flex items-center gap-1.5">
              <MessageCircle size={13} className="shrink-0 text-coral" />
              <span>Личные надписи, голосовые и реакции</span>
            </span>
            {savedFlag && <span className="shrink-0 text-[11px] font-semibold text-emerald-400">Сохранено ✓</span>}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="grid gap-2 rounded-2xl bg-ink/65 px-3 py-2 ring-1 ring-coral/30">
              <div className="flex items-start gap-2">
                <span className="text-xl leading-none">{partnerReact?.emoji || '💭'}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-coral">Партнёр ♥</p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-lilac sm:text-sm">
                    {partnerReact?.note || (partnerReact ? 'Поставил(а) реакцию' : 'Пока без надписи')}
                  </p>
                </div>
              </div>
              {partnerReact?.voicePath && (
                <VoicePill url={partnerVoiceUrl} duration={partnerReact.voiceDur} accent="coral" />
              )}
            </div>

            <div className="grid gap-2 rounded-2xl bg-ink/65 px-3 py-2 ring-1 ring-gold/30">
              <div className="flex items-start gap-2">
                <span className="text-xl leading-none">{myReact?.emoji || '❤️'}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-gold">Твоя подпись на фото</p>
                    {onReact && myReact && (
                      <button
                        type="button"
                        onClick={() => {
                          if (myReact.voicePath) {
                            void sb.storage.from('album').remove([myReact.voicePath]).catch(() => {});
                            urlCache.delete(myReact.voicePath);
                          }
                          setNoteDraft('');
                          onReact(p, null);
                        }}
                        className="shrink-0 text-[11px] text-lilac/45 hover:text-coral"
                      >
                        убрать всё
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-lilac sm:text-sm">
                    {liveMyNote || (myReact ? 'Поставил(а) реакцию' : 'Напиши ниже или запиши ГС')}
                  </p>
                </div>
              </div>

              {myReact?.voicePath && (
                <div className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    <VoicePill url={myVoiceUrl} duration={myReact.voiceDur} accent="gold" />
                  </div>
                  <button
                    type="button"
                    onClick={removeMyVoice}
                    title="Удалить голосовое"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/5 text-lilac/55 hover:text-coral"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {onReact && (
            <div className="mt-0.5 grid gap-2">
              <div className="flex flex-wrap items-center justify-center gap-1">
                {REACTIONS.map((emoji) => {
                  const active = myReact?.emoji === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => pickEmoji(emoji)}
                      className={`rounded-full px-2.5 py-1 text-base transition active:scale-95 sm:px-3 sm:text-lg ${
                        active ? 'bg-coral/25 ring-2 ring-coral' : 'bg-ink/60 ring-1 ring-white/10 hover:bg-ink'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-1.5 sm:flex-nowrap sm:gap-2">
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
                  placeholder="Твоя личная надпись на фото…"
                  className={inp + ' min-w-0 flex-1 !py-2 text-xs'}
                />
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    disabled={voiceBusy}
                    onClick={toggleVoiceRecord}
                    title="Записать голосовую подпись до 15 сек"
                    className={`flex shrink-0 items-center gap-1 rounded-2xl px-3 py-2 text-xs font-semibold transition active:scale-95 disabled:opacity-45 ${
                      voiceRec
                        ? 'animate-pulse bg-red-500 text-white'
                        : 'bg-gold/20 text-gold ring-1 ring-gold/45 hover:bg-gold/30'
                    }`}
                  >
                    {voiceRec ? <Square size={13} className="fill-white" /> : <Mic size={14} />}
                    <span>{voiceRec ? formatSec(voiceSec) : 'ГС'}</span>
                  </button>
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
          className={inp + ' !py-2 text-center font-hand text-xl sm:text-2xl'}
        />

        <div className="flex items-center justify-between gap-2 text-xs text-lilac/50">
          <span className="truncate">
            {new Date(p.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}
            {p.author !== me ? ' ♥' : ''}
          </span>
          <button type="button" onClick={() => onDel(p)} className="flex shrink-0 items-center gap-1 text-coral">
            <Trash2 size={14} />
            <span>Удалить</span>
          </button>
        </div>
      </div>
    </div>
  );
}