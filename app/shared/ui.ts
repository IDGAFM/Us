

export const card = 'rounded-[1.75rem] bg-plum/70 p-5 ring-1 ring-white/10 backdrop-blur';
export const inp = 'w-full rounded-2xl bg-ink/60 px-4 py-3 ring-1 ring-white/15 outline-none placeholder:text-lilac/40 focus:ring-2 focus:ring-coral';
export const btn = 'rounded-2xl bg-coral px-5 py-3 font-semibold text-ink transition active:scale-95 disabled:opacity-50';
export const pad = (n: number) => String(n).padStart(2, '0');
export const plural = (n: number, f: [string, string, string]) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? f[2] : b > 1 && b < 5 ? f[1] : b === 1 ? f[0] : f[2]; };
export const DAYS: [string, string, string] = ['день', 'дня', 'дней'];
export const MONTHS: [string, string, string] = ['месяц', 'месяца', 'месяцев'];
export const YEARS: [string, string, string] = ['год', 'года', 'лет'];
