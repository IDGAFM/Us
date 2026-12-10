'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Heart,
  Loader2,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { sb } from '../../lib/supabase';
import { notifyPartner } from '../../lib/notify';
import { PageGuide } from './PageGuide';
import { roomSocket, useLive } from '../shared/hooks';
import {
  PHASE_META,
  addDays,
  chanceOn,
  computeStats,
  diffDays,
  iso,
  nextInfo,
  parse,
  phaseOn,
  todayIso,
  withSigns,
  type CycleLog,
  type CycleSettings,
  type DayInfo,
  type Period,
  type Stats,
} from '../shared/cycleMath';
import { CARE_CHIPS, SOS_CHIPS, TIPS, pick } from '../shared/cycleTips';

/* ───────── справочники ───────── */
const FLOW = [
  ['none', 'Нет'],
  ['spotting', 'Мажущие'],
  ['light', 'Скудные'],
  ['medium', 'Средние'],
  ['heavy', 'Обильные'],
] as const;
const DISCHARGE = [
  ['creamy', 'Кремовые'],
  ['watery', 'Водянистые'],
  ['stretchy', 'Тягучие'],
] as const;
const SEX = [
  ['protected', '❤️', 'С защитой'],
  ['unprotected', '❤️‍🔥', 'Без защиты'],
  ['withdrawal', '🧡', 'Прерванный'],
  ['oral', '🩶', 'Оральный'],
  ['petting', '🩷', 'Ласки'],
] as const;
const LIBIDO = [
  ['low', 'Низкое'],
  ['normal', 'Обычное'],
  ['high', 'Высокое'],
] as const;
const SYMPTOMS = [
  'Тянет живот',
  'Боль в пояснице',
  'Головная боль',
  'Усталость',
  'Чувствительная грудь',
  'Тяга к сладкому',
  'Перепады настроения',
  'Вздутие',
  'Высыпания',
  'Тошнота',
  'Бессонница',
  'Много энергии',
];
const MOODS = ['😊', '😌', '😐', '😢', '😠', '😰'];
const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const sexHeart = (v: string) => SEX.find(([k]) => k === v)?.[1] ?? '❤️';
const sexLabel = (v: string) => {
  const item = SEX.find(([k]) => k === v);
  return item ? `${item[1]} ${item[2]}` : v;
};

const card = 'rounded-3xl bg-white/5 p-4 ring-1 ring-white/10 backdrop-blur-xs';
const fmt = (s: string) => parse(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-sm ring-1 outline-none transition active:scale-95 ${
        on
          ? 'bg-coral font-semibold text-ink ring-coral shadow-xs shadow-coral/25'
          : 'bg-white/5 text-lilac/80 ring-white/10 hover:text-lilac'
      }`}
    >
      {children}
    </button>
  );
}

function Toggle({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-3 py-2 text-left outline-none"
    >
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-lilac/55">{hint}</span>}
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-coral' : 'bg-white/15'}`}>
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-all ${
            on ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}

function Stepper({
  value,
  onChange,
  min,
  max,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  label: string;
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Меньше"
          onClick={() => onChange(Math.max(min, value - 1))}
          className="grid h-8 w-8 place-items-center rounded-full bg-white/10 outline-none transition active:scale-90"
        >
          −
        </button>
        <span className="w-6 text-center font-semibold tabular-nums">{value}</span>
        <button
          type="button"
          aria-label="Больше"
          onClick={() => onChange(Math.min(max, value + 1))}
          className="grid h-8 w-8 place-items-center rounded-full bg-white/10 outline-none transition active:scale-90"
        >
          +
        </button>
      </div>
    </div>
  );
}

/* ───────── кольцо фазы ───────── */
function Ring({
  info,
  stats,
  headline,
  sub,
}: {
  info: DayInfo | null;
  stats: Stats;
  headline: string;
  sub: string;
}) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const color = info ? PHASE_META[info.phase].color : '#EADCFF';
  const frac = info ? Math.min(1, info.day / Math.max(info.len, stats.cycleLen)) : 0;

  return (
    <div className="relative mx-auto h-44 w-44">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-4 rounded-full opacity-30 blur-xl transition-colors duration-500"
        style={{ background: color }}
      />
      <svg viewBox="0 0 128 128" className="relative z-10 h-full w-full -rotate-90">
        <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(255,255,255,.09)" strokeWidth="10" />
        <motion.circle
          cx="64"
          cy="64"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - frac) }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 z-10 grid place-content-center text-center">
        <div className="font-hand text-4xl leading-none text-lilac">{headline}</div>
        <div className="mt-1 px-5 text-xs text-lilac/70">{sub}</div>
      </div>
    </div>
  );
}

/* ───────── календарь ───────── */
function Calendar({
  periods,
  stats,
  logs,
  today,
  selectedDate,
  onPick,
}: {
  periods: Period[];
  stats: Stats;
  logs: Map<string, CycleLog>;
  today: string;
  selectedDate?: string | null;
  onPick?: (d: string) => void;
}) {
  const t = parse(today);
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const isCurrentMonth = ym.y === t.getFullYear() && ym.m === t.getMonth();

  const first = new Date(ym.y, ym.m, 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: days }, (_, i) => iso(new Date(ym.y, ym.m, i + 1, 12))),
  ];
  const go = (n: number) =>
    setYm((v) => {
      const d = new Date(v.y, v.m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div className={card}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Назад"
          onClick={() => go(-1)}
          className="rounded-full p-1.5 text-lilac/70 outline-none transition hover:bg-white/5 hover:text-lilac"
        >
          <ChevronLeft size={20} />
        </button>

        <div className="flex items-center gap-2">
          <span className="font-semibold">
            {MONTHS[ym.m]} {ym.y}
          </span>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => setYm({ y: t.getFullYear(), m: t.getMonth() })}
              className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-gold outline-none transition hover:bg-white/15"
            >
              Сегодня
            </button>
          )}
        </div>

        <button
          type="button"
          aria-label="Вперёд"
          onClick={() => go(1)}
          className="rounded-full p-1.5 text-lilac/70 outline-none transition hover:bg-white/5 hover:text-lilac"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-lilac/50">
        {WD.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />;
          const info = phaseOn(d, periods, stats, today);
          const color = info ? PHASE_META[info.phase].color : null;
          const isToday = d === today;
          const isSelected = selectedDate === d && !isToday;
          const dayLog = logs.get(d);
          const hearts = (dayLog?.sex || []).map(sexHeart);
          const hasOtherLogs = Boolean(
            dayLog &&
              (dayLog.flow ||
                dayLog.discharge ||
                dayLog.libido ||
                dayLog.symptoms?.length ||
                dayLog.mood ||
                dayLog.pill ||
                dayLog.note)
          );
          const disabled = !onPick || d > today;

          return (
            <button
              key={d}
              type="button"
              disabled={disabled}
              onClick={() => onPick?.(d)}
              className={`relative grid aspect-square place-items-center rounded-xl text-sm tabular-nums outline-none transition active:scale-90 ${
                isToday
                  ? 'font-bold ring-2 ring-coral'
                  : isSelected
                    ? 'font-semibold ring-2 ring-gold'
                    : ''
              }`}
              style={{
                background: !color
                  ? 'transparent'
                  : info?.phase === 'ovulation'
                    ? `linear-gradient(135deg, ${PHASE_META.fertile.color}${info.predicted ? '33' : '66'} 50%, ${color}${info.predicted ? '33' : '66'} 50%)`
                    : `${color}${info?.predicted ? '1F' : '40'}`,
                border: info?.predicted ? `1px dashed ${color}88` : '1px solid transparent',
                opacity: disabled && d > today && !info ? 0.5 : 1,
              }}
            >
              <span className={hearts.length > 0 ? '-translate-y-1' : ''}>{Number(d.slice(8))}</span>

              {(hearts.length > 0 || hasOtherLogs) && (
                <span className="pointer-events-none absolute bottom-0.5 flex items-center gap-0.5 leading-none">
                  {hearts.slice(0, 2).map((h, idx) => (
                    <span key={idx} className="text-[9px] leading-none">
                      {h}
                    </span>
                  ))}
                  {hasOtherLogs && <span className="h-1 w-1 rounded-full bg-white/90" />}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-lilac/65">
        {(['menstrual', 'fertile', 'ovulation', 'luteal', 'pms'] as const).map((p) => (
          <span key={p} className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: PHASE_META[p].color }} />
            {PHASE_META[p].label}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full border border-dashed border-white/60" />
          прогноз
        </span>
      </div>
    </div>
  );
}

/* ───────── шторка дня ───────── */
function DaySheet({
  date,
  info,
  existing,
  hasPeriodStart,
  canEnd,
  onClose,
  onSave,
  onStart,
  onEnd,
  onUndoStart,
}: {
  date: string;
  info: DayInfo | null;
  existing?: CycleLog;
  hasPeriodStart: boolean;
  canEnd: boolean;
  onClose: () => void;
  onSave: (l: Omit<CycleLog, 'user_id'>) => Promise<void>;
  onStart: () => Promise<void>;
  onEnd: () => Promise<void>;
  onUndoStart?: () => Promise<void>;
}) {
  const [flow, setFlow] = useState<string | null>(existing?.flow ?? null);
  const [discharge, setDischarge] = useState<string | null>(existing?.discharge ?? null);
  const [sex, setSex] = useState<string[]>(existing?.sex ?? []);
  const [libido, setLibido] = useState<string | null>(existing?.libido ?? null);
  const [symptoms, setSymptoms] = useState<string[]>(existing?.symptoms ?? []);
  const [mood, setMood] = useState<string | null>(existing?.mood ?? null);
  const [pill, setPill] = useState(existing?.pill ?? false);
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);

  const chance = chanceOn(info);
  const risky = sex.includes('unprotected') || sex.includes('withdrawal');
  const one = (cur: string | null, v: string, set: (x: string | null) => void) => set(cur === v ? null : v);
  const multi = (arr: string[], v: string, set: (x: string[]) => void) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const toggleSex = (v: string) => {
    let next = sex.includes(v) ? sex.filter((x) => x !== v) : [...sex, v];
    if (!sex.includes(v) && v === 'protected') next = next.filter((x) => x !== 'unprotected' && x !== 'withdrawal');
    if (!sex.includes(v) && (v === 'unprotected' || v === 'withdrawal')) next = next.filter((x) => x !== 'protected');
    setSex(next);
  };
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    try {
      await f();
      onClose();
    } catch {
      /* ошибка уже показана баннером */
    } finally {
      setBusy(false);
    }
  };

  const sec = (t: string) => <div className="mb-2 mt-5 text-sm font-semibold text-lilac/90">{t}</div>;

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 backdrop-blur-xs"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-[2rem] bg-[#1E1430] px-4 pt-3 ring-1 ring-white/15"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />

        <div className="flex items-center justify-between">
          <div>
            <div className="font-hand text-3xl leading-none text-gold">{fmt(date)}</div>
            <div className="mt-1 text-xs text-lilac/65">
              {info
                ? `${PHASE_META[info.phase].emoji} ${PHASE_META[info.phase].label} · ${info.day}-й день цикла`
                : 'Нет данных о цикле'}
            </div>
          </div>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={onClose}
            className="rounded-full p-2 text-lilac/60 outline-none hover:bg-white/5 hover:text-lilac"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!hasPeriodStart && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(onStart)}
              className="rounded-2xl bg-[#FF5A78]/20 px-3.5 py-2 text-sm font-medium ring-1 ring-[#FF5A78]/50 outline-none transition active:scale-95"
            >
              🩸 Месячные начались
            </button>
          )}
          {canEnd && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(onEnd)}
              className="rounded-2xl bg-white/10 px-3.5 py-2 text-sm font-medium ring-1 ring-white/20 outline-none transition active:scale-95"
            >
              ✓ Месячные закончились
            </button>
          )}
          {hasPeriodStart && onUndoStart && (
            confirmUndo ? (
              <div className="flex items-center gap-2 rounded-2xl bg-red-500/15 px-3 py-1.5 text-xs ring-1 ring-red-400/40">
                <span>Убрать отметку начала?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(onUndoStart)}
                  className="font-bold text-coral underline outline-none"
                >
                  Да
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmUndo(false)}
                  className="text-lilac/70 outline-none"
                >
                  Нет
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmUndo(true)}
                className="rounded-2xl bg-white/5 px-3 py-2 text-xs text-lilac/65 ring-1 ring-white/10 outline-none hover:text-coral"
              >
                Отменить начало месячных
              </button>
            )
          )}
        </div>

        {sec('Выделения / поток')}
        <div className="flex flex-wrap gap-2">
          {FLOW.map(([v, l]) => (
            <Chip key={v} on={flow === v} onClick={() => one(flow, v, setFlow)}>
              {l}
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {DISCHARGE.map(([v, l]) => (
            <Chip key={v} on={discharge === v} onClick={() => one(discharge, v, setDischarge)}>
              {l}
            </Chip>
          ))}
        </div>

        {sec('Близость')}
        <div className="flex flex-wrap gap-2">
          {SEX.map(([v, heart, label]) => (
            <Chip key={v} on={sex.includes(v)} onClick={() => toggleSex(v)}>
              <span className="inline-flex items-center gap-1.5">
                <span className="text-base leading-none">{heart}</span>
                <span>{label}</span>
              </span>
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {LIBIDO.map(([v, l]) => (
            <Chip key={v} on={libido === v} onClick={() => one(libido, v, setLibido)}>
              Либидо: {l.toLowerCase()}
            </Chip>
          ))}
        </div>
        <p className={`mt-2 text-xs ${risky && chance.level !== 'low' ? 'text-[#FFC857]' : 'text-lilac/55'}`}>
          Шанс зачатия в этот день при незащищённом контакте: {chance.label}.
          {!info
            ? ''
            : risky && chance.level === 'high'
              ? ' Рассмотри экстренную контрацепцию (до 72 ч) и консультацию врача.'
              : ''}
        </p>

        {sec('Самочувствие')}
        <div className="flex flex-wrap gap-2">
          {SYMPTOMS.map((s) => (
            <Chip key={s} on={symptoms.includes(s)} onClick={() => multi(symptoms, s, setSymptoms)}>
              {s}
            </Chip>
          ))}
        </div>

        {sec('Настроение')}
        <div className="flex gap-2">
          {MOODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => one(mood, m, setMood)}
              className={`grid h-11 w-11 place-items-center rounded-2xl text-2xl ring-1 outline-none transition active:scale-90 ${
                mood === m ? 'scale-105 bg-coral/30 ring-coral' : 'bg-white/5 ring-white/10'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <Toggle on={pill} onChange={setPill} label="💊 Приняла таблетку" />
        </div>

        {sec('Заметка')}
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="Что важно запомнить…"
          className="w-full resize-none rounded-2xl bg-white/5 p-3 text-sm outline-none ring-1 ring-white/10 placeholder:text-lilac/35 focus:ring-coral"
        />

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(() =>
              onSave({
                day: date,
                flow,
                discharge,
                sex,
                libido,
                symptoms,
                mood,
                pill,
                note: note.trim() || null,
              })
            )
          }
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-coral to-[#FF8EA8] py-3 font-semibold text-ink shadow-md shadow-coral/20 outline-none transition active:scale-98 disabled:opacity-60"
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Сохранить
        </button>
      </motion.div>
    </motion.div>
  );
}

/* ───────── отметки партнёра (только просмотр) ───────── */
function LogView({ date, log, today }: { date: string; log?: CycleLog; today: string }) {
  const name = (list: readonly (readonly [string, string])[], v: string) => list.find(([k]) => k === v)?.[1] ?? v;
  const rows: [string, string][] = [];
  if (log) {
    if (log.flow) rows.push(['Поток', name(FLOW, log.flow)]);
    if (log.discharge) rows.push(['Выделения', name(DISCHARGE, log.discharge)]);
    if (log.symptoms?.length) rows.push(['Самочувствие', log.symptoms.join(', ')]);
    if (log.mood) rows.push(['Настроение', log.mood]);
    if (log.sex?.length) rows.push(['Близость', log.sex.map(sexLabel).join(', ')]);
    if (log.libido) rows.push(['Либидо', name(LIBIDO, log.libido)]);
    if (log.pill) rows.push(['Таблетка', 'Принята']);
    if (log.note) rows.push(['Заметка', log.note]);
  }
  return (
    <div className={card}>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold">
        <span>Её отметки · {date === today ? 'сегодня' : fmt(date)}</span>
        {log?.mood && <span className="text-xl">{log.mood}</span>}
      </div>
      {rows.length ? (
        <div className="grid gap-1.5">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 text-sm">
              <span className="shrink-0 text-lilac/55">{k}</span>
              <span className="min-w-0 break-words text-right">{v}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-lilac/55">В этот день отметок нет.</p>
      )}
      <p className="mt-3 text-[11px] text-lilac/40">
        Нажми на день в календаре. Точка или сердечко означают, что отметка есть.
      </p>
    </div>
  );
}

/* ───────── кнопки заботы ───────── */
function Chips({
  items,
  me,
  title,
  defaultOpen = true,
  onSent,
}: {
  items: { emoji: string; text: string }[];
  me: string;
  title: string;
  defaultOpen?: boolean;
  onSent?: (text: string) => void;
}) {
  const [sent, setSent] = useState<string | null>(null);
  const [open, setOpen] = useState(defaultOpen);
  const send = (c: { emoji: string; text: string }) => {
    if (sent) return;
    try {
      navigator.vibrate?.(16);
    } catch {}
    notifyPartner(me, `${c.emoji} ${c.text}`);
    setSent(c.text);
    onSent?.(`${c.emoji} Отправлено партнёру`);
    setTimeout(() => setSent(null), 3500);
  };
  return (
    <div className={card}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-sm font-semibold outline-none"
      >
        <span className="flex items-center gap-2">
          <Heart size={14} className="text-coral" />
          <span>{title}</span>
        </span>
        <ChevronRight size={16} className={`transition ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="mt-3 flex flex-wrap gap-2">
          {items.map((c) => (
            <button
              key={c.text}
              type="button"
              onClick={() => send(c)}
              disabled={!!sent && sent !== c.text}
              className={`rounded-full px-3.5 py-2 text-sm ring-1 outline-none transition ${
                sent === c.text
                  ? 'bg-emerald-400/25 font-medium text-emerald-200 ring-emerald-300/60'
                  : 'bg-white/5 ring-white/10 hover:bg-white/10 active:scale-95 disabled:opacity-40'
              }`}
            >
              {sent === c.text ? '✓ Отправлено' : `${c.emoji} ${c.text}`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────── ввод прошлых месячных ───────── */
type PastRow = { start: string; len: number };
function BackfillSheet({
  today,
  defaultLen,
  onClose,
  onSave,
}: {
  today: string;
  defaultLen: number;
  onClose: () => void;
  onSave: (items: { start_date: string; end_date: string | null }[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<PastRow[]>(() => Array.from({ length: 4 }, () => ({ start: '', len: defaultLen })));
  const [busy, setBusy] = useState(false);
  const setRow = (i: number, patch: Partial<PastRow>) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const filled = rows.filter((r) => r.start && r.start <= today);
  const sorted = Array.from(new Set(filled.map((r) => r.start))).sort();
  const oddGaps = sorted.some((d, i) => i > 0 && (diffDays(d, sorted[i - 1]) < 18 || diffDays(d, sorted[i - 1]) > 60));

  const save = async () => {
    setBusy(true);
    try {
      const seen = new Set<string>();
      const items = filled
        .filter((r) => (seen.has(r.start) ? false : (seen.add(r.start), true)))
        .map((r) => {
          const end = addDays(r.start, r.len - 1);
          return { start_date: r.start, end_date: end <= today ? end : null };
        });
      await onSave(items);
      onClose();
    } catch {
      /* ошибка уже показана баннером */
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 backdrop-blur-xs"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-[2rem] bg-[#1E1430] px-4 pt-3 ring-1 ring-white/15"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
        <div className="flex items-center justify-between">
          <div className="font-hand text-3xl leading-none text-gold">Прошлые месячные</div>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={onClose}
            className="rounded-full p-2 text-lilac/60 outline-none hover:text-lilac"
          >
            <X size={20} />
          </button>
        </div>
        <p className="mt-2 text-xs leading-snug text-lilac/65">
          Укажи первый день каждых прошлых месячных, лучше 4–6 последних. Из них сразу посчитается средняя длина
          цикла. Даты можно вводить примерно, потом поправишь.
        </p>

        <div className="mt-4 grid gap-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="date"
                max={today}
                value={r.start}
                onChange={(e) => setRow(i, { start: e.target.value })}
                className="min-w-0 flex-1 rounded-2xl bg-white/10 px-3 py-2.5 text-sm text-lilac ring-1 ring-white/15 outline-none [color-scheme:dark]"
              />
              <select
                value={r.len}
                onChange={(e) => setRow(i, { len: Number(e.target.value) })}
                aria-label="Сколько дней шли"
                className="rounded-2xl bg-white/10 px-2.5 py-2.5 text-sm text-lilac ring-1 ring-white/15 outline-none [color-scheme:dark]"
              >
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} дн.
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        {rows.length < 8 && (
          <button
            type="button"
            onClick={() => setRows((r) => [...r, { start: '', len: defaultLen }])}
            className="mt-2 text-sm text-lilac/60 underline outline-none hover:text-lilac"
          >
            + ещё одна дата
          </button>
        )}

        {oddGaps && (
          <p className="mt-3 rounded-2xl bg-[#FFC857]/15 p-3 text-xs text-[#FFD98A]">
            Между некоторыми датами меньше 18 или больше 60 дней. Такие промежутки в расчёт не попадут. Проверь, нет
            ли опечатки в датах.
          </p>
        )}

        <button
          type="button"
          disabled={busy || !filled.length}
          onClick={() => void save()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-coral to-[#FF8EA8] py-3 font-semibold text-ink shadow-md shadow-coral/20 outline-none transition active:scale-98 disabled:opacity-40"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Сохранить
        </button>
      </motion.div>
    </motion.div>
  );
}

/* ───────── главный компонент ───────── */
export function CycleTab({ me }: { me: string }) {
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<'me' | 'partner'>('me');
  const partnerKey = `us_cycle_partner:${me}`;
  const [wantPartner, setWantPartnerState] = useState(() => {
    try {
      return localStorage.getItem(partnerKey) === '1';
    } catch {
      return false;
    }
  });
  const setWantPartner = (v: boolean) => {
    setWantPartnerState(v);
    try {
      if (v) localStorage.setItem(partnerKey, '1');
      else localStorage.removeItem(partnerKey);
    } catch {}
  };
  const [sheet, setSheet] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [backfill, setBackfill] = useState(false);
  const [peek, setPeek] = useState<string | null>(null);
  const [confirmDelPeriodId, setConfirmDelPeriodId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const [settingsAll, reloadS] = useLive<CycleSettings[]>(
    'cycle_settings',
    async () => {
      const { data } = await sb.from('cycle_settings').select('*');
      setReady(true);
      return (data || []) as CycleSettings[];
    },
    []
  );
  const [periodsAll, reloadP] = useLive<Period[]>(
    'cycle_periods',
    async () => {
      const { data } = await sb.from('cycle_periods').select('*').order('start_date', { ascending: true });
      return (data || []) as Period[];
    },
    []
  );
  const [logsAll, reloadL] = useLive<CycleLog[]>(
    'cycle_logs',
    async () => {
      const { data } = await sb.from('cycle_logs').select('*').order('day', { ascending: false }).limit(900);
      return (data || []) as CycleLog[];
    },
    []
  );

  const today = todayIso();
  const mine = settingsAll.find((s) => s.user_id === me) || null;
  const theirs = settingsAll.find((s) => s.user_id !== me) || null;
  const showing: 'me' | 'partner' | null = mine && (view === 'me' || !theirs) ? 'me' : theirs ? 'partner' : null;

  const subject = showing === 'partner' ? theirs : mine;
  const periods = useMemo(
    () => periodsAll.filter((p) => p.user_id === subject?.user_id),
    [periodsAll, subject?.user_id]
  );
  const stats = useMemo(
    () =>
      withSigns(
        computeStats(periods, subject || { cycle_len: 28, period_len: 5 }),
        logsAll.filter((l) => l.user_id === subject?.user_id),
        today
      ),
    [periods, subject, logsAll, today]
  );
  const info = useMemo(() => phaseOn(today, periods, stats, today), [periods, stats, today]);
  const next = useMemo(() => nextInfo(stats, today), [stats, today]);
  const logMap = useMemo(
    () => new Map(logsAll.filter((l) => l.user_id === subject?.user_id).map((l) => [l.day, l])),
    [logsAll, subject?.user_id]
  );

  const reloadAll = () => {
    reloadS();
    reloadP();
    reloadL();
  };
  const guard = async (
    f: () => PromiseLike<{ error: { message: string } | null }>,
    syncTable?: 'cycle_settings' | 'cycle_periods' | 'cycle_logs'
  ) => {
    const { error } = await f();
    if (error) {
      setErr(error.message);
      throw new Error(error.message);
    }
    setErr(null);
    reloadAll();
    if (syncTable) roomSocket.broadcastSync(syncTable);
  };

  /* действия владельца */
  const saveSettings = (patch: Partial<CycleSettings>) =>
    guard(
      () =>
        sb
          .from('cycle_settings')
          .upsert(
            {
              ...(mine || { cycle_len: 28, period_len: 5, notify_start: true }),
              ...patch,
              user_id: me,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          ),
      'cycle_settings'
    ).catch(() => {});

  const startPeriod = async (date: string) => {
    await guard(
      () =>
        sb
          .from('cycle_periods')
          .upsert({ user_id: me, start_date: date }, { onConflict: 'user_id,start_date', ignoreDuplicates: true }),
      'cycle_periods'
    );
    try {
      navigator.vibrate?.(18);
    } catch {}
    showToast('Начало месячных отмечено 🩸');
    if (date === today && mine?.notify_start) notifyPartner(me, '🤍 Сегодня нужна особая забота и тепло');
  };

  const endPeriod = async (date: string) => {
    const mineP = periods
      .filter((p) => p.start_date <= date)
      .sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
    if (!mineP) return;
    await guard(() => sb.from('cycle_periods').update({ end_date: date }).eq('id', mineP.id), 'cycle_periods');
    try {
      navigator.vibrate?.(14);
    } catch {}
    showToast('Окончание месячных отмечено ✓');
  };

  const deletePeriod = async (id: string) => {
    setConfirmDelPeriodId(null);
    await guard(() => sb.from('cycle_periods').delete().eq('id', id), 'cycle_periods').catch(() => {});
    showToast('Период удалён');
  };

  const saveBackfill = async (items: { start_date: string; end_date: string | null }[]) => {
    await guard(
      () =>
        sb
          .from('cycle_periods')
          .upsert(
            items.map((i) => ({ user_id: me, ...i })),
            { onConflict: 'user_id,start_date', ignoreDuplicates: true }
          ),
      'cycle_periods'
    );
    showToast(`Добавлено дат: ${items.length} ✨`);
  };

  const leaveCycle = async () => {
    setConfirmLeave(false);
    const [r1, r2] = await Promise.all([
      sb.from('cycle_logs').delete().eq('user_id', me),
      sb.from('cycle_periods').delete().eq('user_id', me),
    ]);
    const r3 = await sb.from('cycle_settings').delete().eq('user_id', me);
    const firstErr = r1.error || r2.error || r3.error;
    if (firstErr) {
      setErr(firstErr.message);
      return;
    }
    setErr(null);
    reloadAll();
    roomSocket.broadcastSync('cycle_logs');
    roomSocket.broadcastSync('cycle_periods');
    roomSocket.broadcastSync('cycle_settings');
    setView('me');
    setShowSettings(false);
    setSheet(null);
    showToast('Данные цикла очищены');
  };

  const saveLog = async (l: Omit<CycleLog, 'user_id'>) => {
    const empty =
      !l.flow &&
      !l.discharge &&
      !l.sex.length &&
      !l.libido &&
      !l.symptoms.length &&
      !l.mood &&
      !l.pill &&
      !l.note;
    if (empty) {
      await guard(() => sb.from('cycle_logs').delete().eq('user_id', me).eq('day', l.day), 'cycle_logs');
      showToast('Отметка дня очищена');
    } else {
      await guard(
        () =>
          sb
            .from('cycle_logs')
            .upsert({ ...l, user_id: me, updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' }),
        'cycle_logs'
      );
      try {
        navigator.vibrate?.(14);
      } catch {}
      showToast('Отметка сохранена ✨');
    }
  };

  /* инсайт: что чаще всего беспокоит в ПМС / месячные */
  const insight = useMemo(() => {
    if (showing !== 'me') return null;
    const cnt: Record<string, number> = {};
    let n = 0;
    logsAll.forEach((l) => {
      if (l.user_id !== me) return;
      const i = phaseOn(l.day, periods, stats, today);
      if (i && (i.phase === 'pms' || i.phase === 'menstrual')) {
        n++;
        l.symptoms.forEach((s) => (cnt[s] = (cnt[s] || 0) + 1));
      }
    });
    const top = Object.entries(cnt)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([s]) => s.toLowerCase());
    return n >= 3 && top.length ? top : null;
  }, [logsAll, periods, stats, today, me, showing]);

  const spinner = (
    <div className="grid place-items-center py-16">
      <Loader2 className="animate-spin text-coral" />
    </div>
  );
  if (!ready) return spinner;

  /* онбординг */
  if (!showing) {
    return (
      <div className="grid gap-4">
        <div className={`${card} text-center`}>
          <div className="text-5xl">🌸</div>
          <h2 className="mt-2 font-hand text-4xl text-gold">Цикл</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-lilac/70">
            Календарь, прогноз, отметки и заботливые подсказки для двоих.
          </p>
        </div>
        {wantPartner ? (
          <div className={`${card} text-center text-sm text-lilac/75`}>
            Как только она начнёт вести цикл, здесь появятся фаза цикла и подсказки, как поддержать.
            <button
              type="button"
              onClick={() => setWantPartner(false)}
              className="mt-3 block w-full text-lilac/50 underline outline-none"
            >
              Назад
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => saveSettings({})}
              className="rounded-3xl bg-gradient-to-r from-coral to-[#FF8EA8] p-4 font-semibold text-ink shadow-md shadow-coral/20 outline-none transition active:scale-98"
            >
              Я веду свой цикл
            </button>
            <button
              type="button"
              onClick={() => setWantPartner(true)}
              className="rounded-3xl p-4 text-lilac ring-1 ring-white/20 outline-none transition hover:bg-white/5"
            >
              Я партнёр, хочу быть в курсе
            </button>
          </>
        )}
      </div>
    );
  }

  const isMe = showing === 'me';
  const meta = info ? PHASE_META[info.phase] : null;
  const tips = info ? TIPS[info.phase] : null;
  const openPeriod = isMe ? periods.find((p) => !p.end_date && diffDays(today, p.start_date) <= 14) : undefined;
  const todayLog = logMap.get(today);
  const todayChance = chanceOn(info);

  let headline = 'Начни с даты';
  let sub = 'Отметь первый день месячных';
  if (info) {
    headline = `${info.day}-й день`;
    sub =
      next.lateBy > 0
        ? `Задержка ${next.lateBy} дн.`
        : next.daysTo != null && next.daysTo > 0
          ? `До начала ~${next.daysTo} дн.`
          : meta!.label;
  }

  const sheetInfo = sheet ? phaseOn(sheet, periods, stats, today) : null;
  const sheetPeriodStart = sheet ? periods.find((p) => p.start_date === sheet) : undefined;

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[80] mx-auto max-w-sm rounded-2xl bg-plum px-4 py-2.5 text-center text-xs font-medium text-gold shadow-xl ring-1 ring-gold/30"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <PageGuide page={isMe ? 'cycle' : 'cyclePartner'} />

      {mine && theirs && (
        <div className="flex gap-1 rounded-full bg-white/5 p-1 text-sm ring-1 ring-white/10">
          {(['me', 'partner'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`relative flex-1 rounded-full py-1.5 outline-none transition ${
                showing === v ? 'font-semibold text-ink' : 'text-lilac/70 hover:text-lilac'
              }`}
            >
              {showing === v && (
                <motion.span
                  layoutId="cycleViewPill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-coral shadow-xs"
                />
              )}
              <span className="relative z-10">{v === 'me' ? 'Мой цикл' : 'Партнёр'}</span>
            </button>
          ))}
        </div>
      )}

      {err && (
        <div className="rounded-2xl bg-red-500/15 p-3 text-sm text-red-200 ring-1 ring-red-400/30">
          Не удалось сохранить: {err}
        </div>
      )}

      {/* Главная карточка с кольцом фазы */}
      <div
        className="relative overflow-hidden rounded-[2rem] p-4 shadow-xl shadow-black/35 ring-1 ring-white/12 sm:p-5"
        style={{
          background:
            'radial-gradient(125% 110% at 15% 0%, rgba(124, 48, 114, 0.38) 0%, rgba(28, 17, 42, 0.96) 58%, #130B1E 100%)',
        }}
      >
        <Ring info={info} stats={stats} headline={headline} sub={sub} />

        {meta && (
          <div className="mt-3 text-center">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-medium"
              style={{ background: `${meta.color}2B`, color: meta.color }}
            >
              <span>{meta.emoji}</span>
              <span>{meta.label}</span>
            </span>
            {tips && <p className="mx-auto mt-2 max-w-xs text-xs text-lilac/65">{tips.feel}</p>}
          </div>
        )}

        {/* Компактные информационные чипсы: шанс зачатия и длина цикла */}
        {info && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
            <span className="rounded-full bg-black/35 px-2.5 py-1 text-lilac/75 ring-1 ring-white/10">
              Шанс зачатия: <strong className="text-lilac">{todayChance.label}</strong>
            </span>
            <span className="rounded-full bg-black/35 px-2.5 py-1 text-lilac/75 ring-1 ring-white/10">
              Цикл ~<strong className="text-gold">{stats.cycleLen}</strong> дн.
            </span>
          </div>
        )}

        {stats.curLen && (
          <p className="mt-2.5 text-center text-xs text-lilac/55">
            Прогноз уточнён по отметке «Тягучие» выделения.
          </p>
        )}

        {next.lateBy > 2 && isMe && (
          <p className="mt-3 rounded-2xl bg-[#FFC857]/15 p-3 text-xs text-[#FFD98A]">
            Задержка уже {next.lateBy} дн. Если была близость без защиты — можно сделать тест, а при регулярных
            сбоях обратиться к врачу.
          </p>
        )}

        {next.fertileFrom && next.fertileTo && next.daysTo != null && next.daysTo > 0 && (
          <p className="mt-2.5 text-center text-xs text-lilac/55">
            Фертильное окно: {fmt(next.fertileFrom)} – {fmt(next.fertileTo)} · овуляция ~{fmt(next.ovulationDate!)}
          </p>
        )}

        {/* Сводка сегодняшних отметок владельца */}
        {isMe && todayLog && (
          <button
            type="button"
            onClick={() => setSheet(today)}
            className="mt-3 flex w-full items-center justify-between gap-2 rounded-2xl bg-black/35 px-3.5 py-2 text-left text-xs ring-1 ring-white/10 outline-none transition hover:bg-black/50"
          >
            <div className="flex min-w-0 items-center gap-2">
              {todayLog.mood && <span className="text-base">{todayLog.mood}</span>}
              <span className="truncate text-lilac/80">
                {[
                  todayLog.sex?.length ? todayLog.sex.map(sexHeart).join('') : null,
                  todayLog.pill ? '💊 Таблетка' : null,
                  ...(todayLog.symptoms || []).slice(0, 2),
                  todayLog.note ? `«${todayLog.note}»` : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Отметка за сегодня заполнена'}
              </span>
            </div>
            <span className="shrink-0 font-semibold text-gold">Изменить</span>
          </button>
        )}

        {isMe && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {openPeriod ? (
              <button
                type="button"
                onClick={() => endPeriod(today).catch(() => {})}
                className="col-span-1 rounded-2xl bg-white/10 py-3 text-sm font-semibold ring-1 ring-white/20 outline-none transition active:scale-95"
              >
                ✓ Месячные закончились
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startPeriod(today).catch(() => {})}
                className="col-span-1 flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-coral to-[#FF8EA8] py-3 text-sm font-semibold text-ink shadow-md shadow-coral/20 outline-none transition active:scale-95"
              >
                <Droplet size={16} /> Месячные начались
              </button>
            )}
            <button
              type="button"
              onClick={() => setSheet(today)}
              className="rounded-2xl bg-white/10 py-3 text-sm font-semibold ring-1 ring-white/15 outline-none transition hover:bg-white/15 active:scale-95"
            >
              Отметить сегодня
            </button>
          </div>
        )}

        {isMe && periods.length < 4 && (
          <button
            type="button"
            onClick={() => setBackfill(true)}
            className="mt-3 w-full rounded-2xl bg-white/5 py-2.5 text-sm text-lilac ring-1 ring-white/15 outline-none transition hover:bg-white/10"
          >
            📅 Добавить прошлые месячные — прогноз станет точнее сразу
          </button>
        )}
      </div>

      {tips && info && (
        <div
          className="rounded-3xl border p-4"
          style={{ background: `${meta!.color}14`, borderColor: `${meta!.color}66` }}
        >
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold" style={{ color: meta!.color }}>
            <Sparkles size={14} />
            <span>{isMe ? 'Совет на сегодня' : 'Как поддержать сегодня'}</span>
          </div>
          <p className="text-sm leading-relaxed">{pick(isMe ? tips.her : tips.him, parse(today).getDate() + info.day)}</p>
          {!isMe && info.phase !== 'menstrual' && info.phase !== 'pms' && (
            <p className="mt-2 text-xs text-lilac/55">{tips.feel}</p>
          )}
        </div>
      )}

      {isMe ? (
        <Chips items={SOS_CHIPS} me={me} title="Попросить заботу — партнёр получит пуш" onSent={showToast} />
      ) : (
        <Chips items={CARE_CHIPS} me={me} title="Отправить заботу" onSent={showToast} />
      )}

      <Calendar
        periods={periods}
        stats={stats}
        logs={logMap}
        today={today}
        selectedDate={isMe ? sheet : peek}
        onPick={isMe ? setSheet : setPeek}
      />

      {!isMe && <LogView date={peek ?? today} log={logMap.get(peek ?? today)} today={today} />}

      {isMe && (
        <>
          <div className={card}>
            <div className="mb-2 text-sm font-semibold">Статистика</div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white/5 p-2.5">
                <div className="text-2xl font-bold tabular-nums text-gold">{stats.cycleLen}</div>
                <div className="text-[11px] text-lilac/55">дн. цикл</div>
              </div>
              <div className="rounded-2xl bg-white/5 p-2.5">
                <div className="text-2xl font-bold tabular-nums text-coral">{stats.periodLen}</div>
                <div className="text-[11px] text-lilac/55">дн. месячные</div>
              </div>
              <div className="rounded-2xl bg-white/5 p-2.5">
                <div className="text-2xl font-bold">{stats.samples < 3 ? '—' : stats.regular ? 'Да' : 'Нет'}</div>
                <div className="text-[11px] text-lilac/55">регулярный</div>
              </div>
            </div>
            {stats.samples < 3 && (
              <p className="mt-2 text-xs text-lilac/55">
                Прогноз станет точнее после 3 циклов. Пока используются значения из настроек. Чтобы не ждать,
                добавьте даты прошлых месячных.
              </p>
            )}
            {!stats.regular && (
              <p className="mt-2 text-xs text-[#FFD98A]">
                Разброс длины цикла {stats.spread} дн. — прогноз фертильных дней приблизительный.
              </p>
            )}
            <button
              type="button"
              onClick={() => setBackfill(true)}
              className="mt-3 w-full rounded-2xl bg-white/5 py-2 text-sm text-lilac/80 ring-1 ring-white/10 outline-none transition hover:bg-white/10"
            >
              + Добавить прошлые месячные
            </button>
            {insight && (
              <p className="mt-2.5 rounded-2xl bg-white/5 px-3 py-2 text-xs text-lilac/75">
                Чаще всего перед и во время месячных ты отмечаешь: <strong>{insight.join(', ')}</strong>.
              </p>
            )}

            {periods.length > 0 && (
              <div className="mt-3 divide-y divide-white/5">
                {[...periods]
                  .reverse()
                  .slice(0, 6)
                  .map((p, i) => {
                    const later = [...periods].find((x) => x.start_date > p.start_date);
                    const len = later ? diffDays(later.start_date, p.start_date) : null;
                    return (
                      <div key={p.id} className="flex items-center justify-between py-2 text-sm">
                        <span>
                          {fmt(p.start_date)}
                          {p.end_date ? ` – ${fmt(p.end_date)}` : ' – …'}
                        </span>
                        <span className="flex items-center gap-3 text-lilac/60">
                          {len ? `цикл ${len} дн.` : i === 0 ? 'текущий' : ''}
                          {confirmDelPeriodId === p.id ? (
                            <span className="flex items-center gap-1.5 rounded-full bg-red-500/15 px-2 py-0.5 text-xs ring-1 ring-red-400/40">
                              <button
                                type="button"
                                onClick={() => void deletePeriod(p.id)}
                                className="font-bold text-coral outline-none"
                              >
                                Удалить
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelPeriodId(null)}
                                className="text-lilac/70 outline-none"
                              >
                                Отмена
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-label="Удалить"
                              onClick={() => setConfirmDelPeriodId(p.id)}
                              className="p-1 text-lilac/40 outline-none hover:text-coral"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          <div className={card}>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="flex w-full items-center justify-between text-sm font-semibold outline-none"
            >
              <span className="flex items-center gap-2">
                <Settings2 size={16} /> Настройки
              </span>
              <ChevronRight size={16} className={`transition ${showSettings ? 'rotate-90' : ''}`} />
            </button>
            {showSettings && mine && (
              <div className="mt-2 divide-y divide-white/5">
                <Toggle
                  on={mine.notify_start}
                  onChange={(v) => saveSettings({ notify_start: v })}
                  label="Сообщать о начале месячных"
                  hint="Мягкий пуш без подробностей"
                />
                <Stepper
                  label="Длина цикла по умолчанию"
                  value={mine.cycle_len}
                  min={20}
                  max={45}
                  onChange={(n) => saveSettings({ cycle_len: n })}
                />
                <Stepper
                  label="Длина месячных по умолчанию"
                  value={mine.period_len}
                  min={2}
                  max={10}
                  onChange={(n) => saveSettings({ period_len: n })}
                />
                <div className="pt-3">
                  {confirmLeave ? (
                    <div className="grid gap-2 rounded-2xl bg-red-500/15 p-3 text-center text-xs ring-1 ring-red-400/40">
                      <p className="text-lilac">Удалить все мои даты и отметки и вернуться на стартовый экран?</p>
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmLeave(false)}
                          className="rounded-xl bg-white/10 px-3.5 py-1.5 font-medium text-lilac outline-none"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          onClick={() => void leaveCycle()}
                          className="rounded-xl bg-coral px-3.5 py-1.5 font-semibold text-ink outline-none"
                        >
                          Да, удалить
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmLeave(true)}
                      className="w-full rounded-2xl py-2.5 text-sm text-lilac/70 ring-1 ring-white/20 outline-none transition hover:text-coral"
                    >
                      Я не веду цикл
                    </button>
                  )}
                </div>
              </div>
            )}
            <p className="mt-3 text-[11px] leading-snug text-lilac/40">
              Прогнозы приблизительны и не заменяют контрацепцию и консультацию врача.
            </p>
          </div>
        </>
      )}

      <AnimatePresence>
        {backfill && isMe && (
          <BackfillSheet
            key="backfill"
            today={today}
            defaultLen={Math.min(10, Math.max(2, stats.periodLen))}
            onClose={() => setBackfill(false)}
            onSave={saveBackfill}
          />
        )}
        {sheet && isMe && (
          <DaySheet
            key={sheet}
            date={sheet}
            info={sheetInfo}
            existing={logMap.get(sheet)}
            hasPeriodStart={Boolean(sheetPeriodStart)}
            canEnd={periods.some(
              (p) =>
                p.start_date <= sheet &&
                diffDays(sheet, p.start_date) <= 14 &&
                (!p.end_date || p.end_date !== sheet)
            )}
            onClose={() => setSheet(null)}
            onSave={saveLog}
            onStart={() => startPeriod(sheet)}
            onEnd={() => endPeriod(sheet)}
            onUndoStart={sheetPeriodStart ? () => deletePeriod(sheetPeriodStart.id) : undefined}
          />
        )}
      </AnimatePresence>
    </div>
  );
}