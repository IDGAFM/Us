// Чистая математика цикла — без React и Supabase, легко тестировать.

export type Phase = 'menstrual' | 'follicular' | 'fertile' | 'ovulation' | 'luteal' | 'pms';

export type Period = { id: string; user_id: string; start_date: string; end_date: string | null };
export type CycleSettings = {
  user_id: string;
  cycle_len: number;
  period_len: number;
  notify_start: boolean;
};
export type CycleLog = {
  id?: string;
  user_id: string;
  day: string;
  flow: string | null;
  discharge: string | null;
  sex: string[];
  libido: string | null;
  symptoms: string[];
  mood: string | null;
  pill: boolean;
  note: string | null;
};

const DAY = 86400000;
const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
/** a − b в днях */
export const diffDays = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / DAY);
export const todayIso = () => iso(new Date());

export type Stats = {
  cycleLen: number;
  periodLen: number;
  spread: number;
  regular: boolean;
  samples: number;
  lastStart: string | null;
  curLen?: number; // длина текущего цикла, уточнённая по отметкам
};

const avg = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
};

/**
 * Уточняет текущий цикл по отметкам: последний день тягучих выделений берём за овуляцию,
 * месячные ожидаем примерно через 14 дней после неё.
 */
export function withSigns(stats: Stats, logs: Pick<CycleLog, 'day' | 'discharge'>[], today: string): Stats {
  const start = stats.lastStart;
  if (!start) return stats;
  const days = logs
    .filter((l) => l.discharge === 'stretchy' && l.day >= start && l.day <= today)
    .map((l) => diffDays(l.day, start) + 1)
    .filter((n) => n >= Math.max(8, stats.periodLen + 2) && n <= 46);
  return days.length ? { ...stats, curLen: Math.max(...days) + 14 } : stats;
}

/** Длина цикла по последним 6 валидным циклам (18–60 дней), иначе значение из настроек. */
export function computeStats(periods: Period[], s: Pick<CycleSettings, 'cycle_len' | 'period_len'>): Stats {
  const starts = periods.map((p) => p.start_date).sort();
  const gaps: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    const g = diffDays(starts[i], starts[i - 1]);
    if (g >= 18 && g <= 60) gaps.push(g);
  }
  const recent = gaps.slice(-6);
  const lens = periods
    .filter((p) => p.end_date)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map((p) => diffDays(p.end_date!, p.start_date) + 1)
    .filter((n) => n >= 1 && n <= 15)
    .slice(-6);
  const spread = recent.length >= 3 ? Math.max(...recent) - Math.min(...recent) : 0;
  return {
    cycleLen: recent.length ? median(recent) : s.cycle_len,
    periodLen: lens.length ? avg(lens) : s.period_len,
    spread,
    regular: spread <= 7,
    samples: recent.length,
    lastStart: starts.length ? starts[starts.length - 1] : null,
  };
}

export type DayInfo = {
  phase: Phase;
  day: number; // день цикла, с 1
  len: number;
  ovulationDay: number;
  predicted: boolean;
};

/** Фаза для любой даты. null — если данных нет (до первых месячных). */
export function phaseOn(date: string, periods: Period[], stats: Stats, today: string): DayInfo | null {
  const sorted = [...periods].sort((a, b) => a.start_date.localeCompare(b.start_date));
  if (!sorted.length || date < sorted[0].start_date) return null;
  let idx = 0;
  sorted.forEach((p, i) => {
    if (p.start_date <= date) idx = i;
  });
  const cur = sorted[idx];
  const next = sorted[idx + 1];
  let cs = cur.start_date;
  let len: number;
  let predicted = false;

  if (next) {
    len = diffDays(next.start_date, cs);
  } else {
    len = stats.curLen ?? stats.cycleLen;
    if (date > today) {
      // при задержке считаем, что месячные могут начаться уже завтра, и строим прогноз от этой даты
      const expected = addDays(cs, len);
      const base = expected <= today ? addDays(today, 1) : expected;
      if (expected <= today || date >= base) {
        // следующие циклы считаем уже по обычной длине
        len = stats.cycleLen;
        cs = addDays(base, Math.floor(diffDays(date, base) / len) * len);
      }
      predicted = true;
    }
  }
  const day = diffDays(date, cs) + 1;
  const P = stats.periodLen;
  const ovulationDay = Math.max(P + 2, len - 14);

  // не нажала «закончились»: считаем месячными дни до сегодня, но не дольше P+2 дней
  const openEnd = (p: Period) => {
    if (p.end_date) return p.end_date;
    const d = diffDays(today, p.start_date);
    return addDays(p.start_date, Math.max(P - 1, d <= P + 2 ? d : 0));
  };
  const inActual = sorted.some((p) => p.start_date <= date && date <= openEnd(p));

  let phase: Phase;
  if (inActual || day <= P) phase = 'menstrual';
  else if (day === ovulationDay) phase = 'ovulation';
  else if (day >= ovulationDay - 5 && day <= ovulationDay + 1) phase = 'fertile';
  else if (day > len - 5) phase = 'pms';
  else if (day > ovulationDay + 1) phase = 'luteal';
  else phase = 'follicular';
  return { phase, day, len, ovulationDay, predicted };
}

export type Next = {
  lastStart: string | null;
  nextStart: string | null;
  daysTo: number | null; // до начала; <=0 → задержка
  lateBy: number;
  ovulationDate: string | null;
  fertileFrom: string | null;
  fertileTo: string | null;
};

export function nextInfo(stats: Stats, today: string): Next {
  if (!stats.lastStart)
    return { lastStart: null, nextStart: null, daysTo: null, lateBy: 0, ovulationDate: null, fertileFrom: null, fertileTo: null };
  const curLen = stats.curLen ?? stats.cycleLen;
  const nextStart = addDays(stats.lastStart, curLen);
  // если уже прошли ожидаемую дату — показываем задержку, а не «следующий» цикл
  const daysTo = diffDays(nextStart, today);
  const ovul = Math.max(stats.periodLen + 2, stats.cycleLen - 14);
  let ovulationDate = addDays(stats.lastStart, Math.max(stats.periodLen + 2, curLen - 14) - 1);
  // окно уже прошло — показываем окно следующего цикла
  if (daysTo > 0 && addDays(ovulationDate, 1) < today) ovulationDate = addDays(nextStart, ovul - 1);
  return {
    lastStart: stats.lastStart,
    nextStart,
    daysTo,
    lateBy: daysTo < 0 ? -daysTo : 0,
    ovulationDate,
    fertileFrom: addDays(ovulationDate, -5),
    fertileTo: addDays(ovulationDate, 1),
  };
}

export type Chance = { level: 'low' | 'mid' | 'high'; label: string };

/** Грубая оценка шанса зачатия при незащищённом акте в этот день (по данным Wilcox et al., 1995). */
export function chanceOn(info: DayInfo | null): Chance {
  if (!info) return { level: 'low', label: 'нет данных' };
  const off = info.day - info.ovulationDay;
  if (off >= -2 && off <= 0) return { level: 'high', label: 'высокий' };
  if (off >= -5 && off < -2) return { level: 'mid', label: 'средний' };
  if (off === 1) return { level: 'mid', label: 'средний' };
  return { level: 'low', label: 'низкий' };
}

export const PHASE_META: Record<Phase, { label: string; color: string; emoji: string }> = {
  menstrual: { label: 'Месячные', color: '#FF5A78', emoji: '🩸' },
  follicular: { label: 'Фолликулярная фаза', color: '#6FB7FF', emoji: '🌱' },
  fertile: { label: 'Фертильное окно', color: '#4ADE9A', emoji: '🌿' },
  ovulation: { label: 'Овуляция', color: '#FFC857', emoji: '✨' },
  luteal: { label: 'Лютеиновая фаза', color: '#A78BFA', emoji: '🌙' },
  pms: { label: 'ПМС', color: '#E879F9', emoji: '🫧' },
};