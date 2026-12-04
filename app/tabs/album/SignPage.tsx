import { useRef } from 'react';
import { Heart } from 'lucide-react';
import { plural } from '../../shared/ui';

export function SignLine({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  return (
    <input key={value} defaultValue={value} maxLength={32} placeholder="подпись…" aria-label="Подпись"
      onBlur={(e) => e.target.value.trim() !== value && onSave(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className="w-full border-b border-ink/30 bg-transparent pb-0.5 text-center font-hand text-3xl leading-8 text-ink outline-none placeholder:text-ink/25 focus:border-coral sm:text-5xl sm:leading-[3.25rem]" />
  );
}

export function SignPage({ count, sign, onSign, onSecret }: {
  count: number; sign: [string, string]; onSign: (i: 0 | 1, v: string) => void; onSecret?: () => void;
}) {
  const last = useRef(0);
  const tap = () => {
    const now = Date.now();
    if (now - last.current < 350) { last.current = 0; onSecret?.(); } else last.current = now;
  };
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[3%] px-[11%] text-center text-ink">
      <Heart className="fill-coral text-coral" size={28} />
      <p onClick={tap} className="select-none touch-manipulation font-hand text-5xl leading-10 sm:text-7xl sm:leading-[4.5rem]">Мы</p>
      <p className="text-xs text-ink/50 sm:text-base">{count} {plural(count, ['воспоминание', 'воспоминания', 'воспоминаний'])}</p>
      <div className="mt-[6%] grid w-full gap-5"><SignLine value={sign[0]} onSave={(v) => onSign(0, v)} /><SignLine value={sign[1]} onSave={(v) => onSign(1, v)} /></div>
    </div>
  );
}