'use client';
import type { ButtonHTMLAttributes } from 'react';
import { Check } from 'lucide-react';

/** Переключаемая «таблетка»: выбранное состояние видно не только цветом (галочка), а ещё и читается скринридером. */
export function Chip({
  selected,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm transition active:scale-95 disabled:opacity-40 ${
        selected ? 'bg-coral/15 text-coral ring-1 ring-coral' : 'bg-white/5 text-lilac/80 ring-1 ring-white/10 hover:bg-white/10'
      } ${className}`}
      {...rest}
    >
      {selected && <Check size={14} aria-hidden />}
      {children}
    </button>
  );
}
