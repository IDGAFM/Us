'use client';
import { Heart, PartyPopper } from 'lucide-react';
import { MONTHS, YEARS, plural } from '../shared/ui';

export type Special = {
  kind: 'anniversary' | 'monthly' | 'meet';
  title: string;
  text: string;
  /** включать ли сердечки поверх страницы */
  hearts: boolean;
};

function parts(v?: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
  return m ? { y: +m[1]!, m: +m[2]!, d: +m[3]! } : null;
}

/** Особый ли сегодня день: годовщина, «месяцеверсарий» или день встречи. */
export function specialDay(cfg: Record<string, string>, now: Date = new Date()): Special | null {
  const ny = now.getFullYear();
  const nm = now.getMonth() + 1;
  const nd = now.getDate();

  const meet = parts(cfg.meet);
  if (meet && meet.y === ny && meet.m === nm && meet.d === nd) {
    return { kind: 'meet', title: 'Сегодня встреча!', text: 'Наконец-то вместе. Обнимите друг друга покрепче.', hearts: true };
  }

  const since = parts(cfg.since);
  if (since && since.d === nd) {
    const months = (ny - since.y) * 12 + (nm - since.m);
    if (months >= 12 && since.m === nm) {
      const years = ny - since.y;
      return {
        kind: 'anniversary',
        title: 'С годовщиной!',
        text: `${years} ${plural(years, YEARS)} вместе. Спасибо, что вы есть друг у друга.`,
        hearts: true,
      };
    }
    if (months >= 1) {
      return {
        kind: 'monthly',
        title: 'Месяцеверсарий',
        text: `Сегодня ровно ${months} ${plural(months, MONTHS)} вместе.`,
        hearts: false,
      };
    }
  }
  return null;
}

export function SpecialBanner({ special }: { special: Special }) {
  const Icon = special.kind === 'meet' ? PartyPopper : Heart;
  return (
    <section
      aria-label={special.title}
      className="mb-3 flex items-center gap-3 rounded-[1.75rem] bg-gradient-to-r from-coral/25 via-plum/90 to-gold/15 p-4 ring-1 ring-coral/30"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-coral/20 text-coral">
        <Icon size={22} className={special.kind === 'meet' ? '' : 'fill-coral'} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="font-hand text-3xl leading-none text-lilac">{special.title}</p>
        <p className="mt-1 text-sm leading-snug text-lilac/80">{special.text}</p>
      </div>
    </section>
  );
}
