import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { btn, inp, pad } from '../shared/ui';

// ---- ручной ввод даты: ДД.ММ.ГГГГ ЧЧ:ММ (время можно не писать) ----
export const toDisplay = (v?: string) => {
  const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4] ?? '00'}:${m[5] ?? '00'}` : '';
};
export const mask = (raw: string) => {
  if (/^\d{4}-\d{2}-\d{2}/.test(raw.trim())) return toDisplay(raw.trim());
  const d = raw.replace(/\D/g, '').slice(0, 12); let o = '';
  for (let i = 0; i < d.length; i++) { if (i === 2 || i === 4) o += '.'; if (i === 8) o += ' '; if (i === 10) o += ':'; o += d[i]; }
  return o;
};
export function parseDate(s: string): string | null {
  const m = s.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})(?: (\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const [d, mo, y, h, mi] = [+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0)];
  const dt = new Date(y, mo - 1, d, h, mi);
  if (y < 1900 || y > 2200 || h > 23 || mi > 59 || dt.getDate() !== d || dt.getMonth() !== mo - 1) return null;
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}`;
}

export function DateField({ label, value, onSave }: { label: string; value?: string; onSave: (v: string) => Promise<boolean> }) {
  const [txt, setTxt] = useState(toDisplay(value));
  const [st, setSt] = useState<'idle' | 'ok' | 'bad'>('idle');
  useEffect(() => { setTxt(toDisplay(value)); }, [value]);
  const commit = async (s: string) => {
    const v = parseDate(s);
    if (!v) { setSt('bad'); return; }
    const ok = await onSave(v);
    if (ok) { setTxt(toDisplay(v)); setSt('ok'); setTimeout(() => setSt('idle'), 2500); }
  };
  return (
    <div className="grid gap-1">
      <span>{label}</span>
      <div className="flex gap-2">
        <input className={inp + ' min-w-0'} inputMode="numeric" placeholder="ДД.ММ.ГГГГ ЧЧ:ММ" value={txt}
          onChange={(e) => { setTxt(mask(e.target.value)); setSt('idle'); }}
          onKeyDown={(e) => e.key === 'Enter' && commit(txt)} />
        <span className="relative grid shrink-0 place-items-center rounded-2xl bg-ink/60 px-3 ring-1 ring-white/15" title="Выбрать в календаре">
          <CalendarDays size={20} className="text-lilac/70" />
          <input type="datetime-local" aria-label="Календарь" value={parseDate(txt) ?? ''} onChange={(e) => e.target.value && commit(toDisplay(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </span>
        <button className={btn + ' shrink-0 !px-4'} onClick={() => commit(txt)}>OK</button>
      </div>
      {st === 'ok' && <p className="text-xs text-gold">Сохранено ✓</p>}
      {st === 'bad' && <p className="text-xs text-coral">Не понял дату. Пример: 25.12.2026 18:30 (время можно не писать)</p>}
    </div>
  );
}
