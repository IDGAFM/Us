'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

/**
 * Единая «обратная связь»: тосты вместо alert() и шторка подтверждения вместо confirm().
 * Работает и из обычных функций (не только из компонентов):
 *   notify('Сохранено', 'success');  notifyError('Не сохранилось');
 *   if (!(await askConfirm({ title: 'Удалить?', danger: true }))) return;
 * <FeedbackHost /> подключён один раз в layout.tsx.
 */

type Kind = 'error' | 'success' | 'info';
type ToastItem = { id: number; text: string; kind: Kind };
export type ConfirmOptions = {
  title: string;
  text?: string;
  ok?: string;
  cancel?: string;
  danger?: boolean;
};
type ConfirmReq = ConfirmOptions & { id: number; resolve: (v: boolean) => void };

const store = {
  toasts: [] as ToastItem[],
  confirm: null as ConfirmReq | null,
  listeners: new Set<() => void>(),
  seq: 0,
};
const emit = () => store.listeners.forEach((f) => f());

export function notify(text: string, kind: Kind = 'info', ms = 4200) {
  if (typeof window === 'undefined') return;
  const id = ++store.seq;
  // одинаковое сообщение подряд не плодим
  store.toasts = [...store.toasts.filter((t) => t.text !== text), { id, text, kind }].slice(-3);
  emit();
  window.setTimeout(() => dismiss(id), ms);
}
export const notifyError = (text: string) => notify(text, 'error', 6000);
export const notifySuccess = (text: string) => notify(text, 'success', 3000);

function dismiss(id: number) {
  store.toasts = store.toasts.filter((t) => t.id !== id);
  emit();
}

export function askConfirm(opts: ConfirmOptions): Promise<boolean> {
  // Если хост по какой-то причине не смонтирован — не теряем подтверждение, а падаем на системное окно.
  if (typeof window === 'undefined' || store.listeners.size === 0) {
    return Promise.resolve(typeof window !== 'undefined' ? window.confirm(opts.title) : false);
  }
  return new Promise<boolean>((resolve) => {
    store.confirm?.resolve(false);
    store.confirm = { ...opts, id: ++store.seq, resolve };
    emit();
  });
}

function closeConfirm(v: boolean) {
  const c = store.confirm;
  if (!c) return;
  store.confirm = null;
  emit();
  c.resolve(v);
}

const ICONS = { error: AlertTriangle, success: CheckCircle2, info: Info } as const;
const TONE = {
  error: 'text-coral ring-coral/40',
  success: 'text-emerald-300 ring-emerald-300/30',
  info: 'text-gold ring-gold/30',
} as const;

export function FeedbackHost() {
  const [, tick] = useState(0);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const f = () => tick((n) => n + 1);
    store.listeners.add(f);
    return () => {
      store.listeners.delete(f);
    };
  }, []);

  const c = store.confirm;

  // фокус на «Отмена» (безопасный вариант), Escape отменяет, после закрытия фокус возвращается
  useEffect(() => {
    if (!c) return undefined;
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirm(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [c?.id]);

  return (
    <>
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-[120] flex flex-col items-center gap-2 px-4"
        style={{ bottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
      >
        <AnimatePresence initial={false}>
          {store.toasts.map((t) => {
            const Icon = ICONS[t.kind];
            return (
              <motion.div
                key={t.id}
                layout
                role={t.kind === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-2xl bg-[#241838] px-3.5 py-3 text-sm text-lilac shadow-xl shadow-black/40 ring-1 ${TONE[t.kind]}`}
              >
                <Icon size={18} className="mt-0.5 shrink-0" />
                <p className="min-w-0 flex-1 break-words leading-snug">{t.text}</p>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Скрыть уведомление"
                  className="-m-1 shrink-0 rounded-full p-1.5 text-lilac/60 hover:text-lilac"
                >
                  <X size={14} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {c && (
          <motion.div
            key={c.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => closeConfirm(false)}
            className="fixed inset-0 z-[125] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center"
          >
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="fb-title"
              aria-describedby={c.text ? 'fb-text' : undefined}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[2rem] bg-[#1E1430] px-5 pt-5 ring-1 ring-white/15 sm:rounded-[2rem]"
              style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
            >
              <h2 id="fb-title" className="text-lg font-semibold text-lilac">
                {c.title}
              </h2>
              {c.text && (
                <p id="fb-text" className="mt-1.5 text-sm leading-snug text-lilac/75">
                  {c.text}
                </p>
              )}
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  ref={cancelRef}
                  type="button"
                  onClick={() => closeConfirm(false)}
                  className="rounded-2xl bg-white/10 px-4 py-3 text-sm font-semibold text-lilac ring-1 ring-white/15 transition active:scale-95"
                >
                  {c.cancel || 'Отмена'}
                </button>
                <button
                  type="button"
                  onClick={() => closeConfirm(true)}
                  className={`rounded-2xl px-4 py-3 text-sm font-semibold transition active:scale-95 ${
                    c.danger ? 'bg-coral text-ink' : 'bg-gold text-ink'
                  }`}
                >
                  {c.ok || 'Да'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
