import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Nav({ label, atStart, atEnd, go }: { label: string; atStart: boolean; atEnd: boolean; go: (d: number) => void }) {
  return (
    <div className="flex items-center justify-center gap-6">
      <button className="rounded-full p-3 ring-1 ring-white/20 disabled:opacity-30" disabled={atStart} onClick={() => go(-1)} aria-label="Назад"><ChevronLeft /></button>
      <span className="min-w-28 text-center text-sm tabular-nums text-lilac/70">{label}</span>
      <button className="rounded-full p-3 ring-1 ring-white/20 disabled:opacity-30" disabled={atEnd} onClick={() => go(1)} aria-label="Вперёд"><ChevronRight /></button>
    </div>
  );
}
