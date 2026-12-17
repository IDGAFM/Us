'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';

let scrollLocks = 0;
function useScrollLock(on: boolean) {
  useEffect(() => {
    if (!on) return undefined;
    scrollLocks += 1;
    if (scrollLocks === 1) document.body.style.overflow = 'hidden';
    return () => {
      scrollLocks -= 1;
      if (scrollLocks === 0) document.body.style.overflow = '';
    };
  }, [on]);
}

const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Показывать ли заголовок (по умолчанию да). Скрытый заголовок остаётся для скринридера. */
  showTitle?: boolean;
  children: ReactNode;
};

/**
 * Нижняя шторка: закрывается свайпом за «ручку», Escape и тапом по фону.
 * Фокус уходит внутрь и возвращается назад; Tab не выпадает за пределы шторки; страница под ней не скроллится.
 * Нижний отступ оставляет место под навигацию, поэтому панель остаётся доступной.
 */
export function Sheet({ open, onClose, title, showTitle = true, children }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const controls = useDragControls();
  const titleId = useId();
  useScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const cur = document.activeElement;
      if (e.shiftKey && (cur === first || cur === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && cur === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65"
        >
          <motion.div
            ref={ref}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            drag="y"
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[2rem] bg-[#1E1430] px-4 pt-2 outline-none ring-1 ring-white/15"
          >
            {/* «ручка»: только за неё шторку можно тянуть, поэтому прокрутка содержимого не мешает */}
            <div
              onPointerDown={(e) => controls.start(e)}
              style={{ touchAction: 'none' }}
              className="cursor-grab select-none pb-1 pt-1 active:cursor-grabbing"
            >
              <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
              <div className="mb-2 flex items-center justify-between px-1">
                <h2 id={titleId} className={showTitle ? 'font-hand text-3xl leading-none text-lilac' : 'sr-only'}>
                  {title}
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Закрыть"
                  className="rounded-full p-2 text-lilac/60 hover:text-lilac"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-1"
              style={{ paddingBottom: 'calc(5.75rem + env(safe-area-inset-bottom))' }}
            >
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
