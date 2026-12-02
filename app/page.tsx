'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Heart, Home, Image as Img, LayoutGrid, Loader2, LogOut, Move, Music, Play, Plus, RotateCcw, Smile, Trash2, X } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { sb } from '../lib/supabase';
import { asset, HeartsRain, MiniPlayer, PlayerCard, Surprise, usePlayer } from './extras';

type Photo = { id: string; path: string; kind: string; caption: string | null; author: string; created_at: string; url?: string };
type Mood = { id: string; emoji: string | null; body: string; author: string; created_at: string };
type Song = { id: string; url: string; title: string | null; note: string | null; author: string };
type Tab = 'home' | 'album' | 'mood' | 'music';

const card = 'rounded-[1.75rem] bg-plum/70 p-5 ring-1 ring-white/10 backdrop-blur';
const inp = 'w-full rounded-2xl bg-ink/60 px-4 py-3 ring-1 ring-white/15 outline-none placeholder:text-lilac/40 focus:ring-2 focus:ring-coral';
const btn = 'rounded-2xl bg-coral px-5 py-3 font-semibold text-ink transition active:scale-95 disabled:opacity-50';
const pad = (n: number) => String(n).padStart(2, '0');
const plural = (n: number, f: [string, string, string]) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? f[2] : b > 1 && b < 5 ? f[1] : b === 1 ? f[0] : f[2]; };
const DAYS: [string, string, string] = ['день', 'дня', 'дней'];
const MONTHS: [string, string, string] = ['месяц', 'месяца', 'месяцев'];
const YEARS: [string, string, string] = ['год', 'года', 'лет'];

function ymd(a: Date, b: Date) {
  let y = b.getFullYear() - a.getFullYear(), m = b.getMonth() - a.getMonth(), d = b.getDate() - a.getDate();
  if (d < 0) { m--; d += new Date(b.getFullYear(), b.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y: Math.max(0, y), m, d };
}

function useNow() {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(t); }, []);
  return n;
}

function useLive<T>(table: string, fetcher: () => Promise<T>, init: T) {
  const [v, setV] = useState<T>(init);
  const reload = useCallback(() => fetcher().then(setV), []); // eslint-disable-line
  useEffect(() => {
    reload();
    const ch = sb.channel('rt-' + table).on('postgres_changes', { event: '*', schema: 'public', table }, reload).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [table, reload]);
  return [v, reload] as const;
}

// HEIC → JPEG, потом ужимаем до 1600px
async function prepare(f: File): Promise<Blob> {
  if (!f.size) throw new Error('empty');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    const { heicTo } = await import('heic-to');
    const jpg = await heicTo({ blob: f, type: 'image/jpeg', quality: 0.9 });
    bmp = await createImageBitmap(jpg);
  }
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.84));
  if (!out) throw new Error('canvas');
  return out;
}

const urlCache = new Map<string, string>();

function Media({ p, cls, preview }: { p: Photo; cls: string; preview?: boolean }) {
  const [bad, setBad] = useState(false);
  if (!p.url || bad) return <div className={cls + ' grid place-items-center bg-ink/10 p-2 text-center text-xs text-ink/50'}>файл не отображается</div>;
  return p.kind === 'video'
    ? <video src={preview ? p.url + '#t=0.1' : p.url} controls={!preview} muted={preview} preload={preview ? 'metadata' : undefined} playsInline className={cls} onError={() => setBad(true)} />
    : <img src={p.url} alt="" className={cls} draggable={false} loading={preview ? 'lazy' : undefined} onError={() => setBad(true)} />;
}

function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    const { error } = await sb.auth.signInWithPassword({ email, password: pw });
    if (error) setErr('Неверная почта или пароль');
    setBusy(false);
  };
  return (
    <main className="mx-auto grid min-h-screen max-w-sm content-center gap-3 px-6">
      <Heart className="mx-auto fill-coral text-coral" size={40} />
      <h1 className="mb-4 text-center font-hand text-7xl text-lilac">Мы</h1>
      <input className={inp} type="email" placeholder="Почта" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={inp} type="password" placeholder="Пароль" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
      {err && <p className="text-sm text-coral">{err}</p>}
      <button className={btn} onClick={go} disabled={busy}>Войти</button>
    </main>
  );
}

function Tile({ v, label, wide }: { v: number; label: string; wide?: boolean }) {
  const s = wide ? String(v) : pad(v);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`relative h-20 overflow-hidden rounded-2xl bg-gradient-to-b from-[#432B63] to-[#26183B] shadow-lg ring-1 ring-white/10 sm:h-24 ${wide ? 'min-w-[5rem] px-3' : 'w-16 sm:w-20'}`}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={s} initial={{ y: '-100%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '100%', opacity: 0 }} transition={{ duration: 0.35 }}
            className="absolute inset-0 grid place-items-center text-4xl font-extrabold tabular-nums text-gold sm:text-5xl">{s}</motion.span>
        </AnimatePresence>
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/50" />
      </div>
      <span className="text-xs text-lilac/60">{label}</span>
    </div>
  );
}

// ---- ручной ввод даты: ДД.ММ.ГГГГ ЧЧ:ММ (время можно не писать) ----
const toDisplay = (v?: string) => {
  const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4] ?? '00'}:${m[5] ?? '00'}` : '';
};
const mask = (raw: string) => {
  if (/^\d{4}-\d{2}-\d{2}/.test(raw.trim())) return toDisplay(raw.trim());
  const d = raw.replace(/\D/g, '').slice(0, 12); let o = '';
  for (let i = 0; i < d.length; i++) { if (i === 2 || i === 4) o += '.'; if (i === 8) o += ' '; if (i === 10) o += ':'; o += d[i]; }
  return o;
};
function parseDate(s: string): string | null {
  const m = s.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})(?: (\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const [d, mo, y, h, mi] = [+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0)];
  const dt = new Date(y, mo - 1, d, h, mi);
  if (y < 1900 || y > 2200 || h > 23 || mi > 59 || dt.getDate() !== d || dt.getMonth() !== mo - 1) return null;
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}`;
}

function DateField({ label, value, onSave }: { label: string; value?: string; onSave: (v: string) => Promise<boolean> }) {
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

function HomeTab({ onSurprise }: { onSurprise: () => void }) {
  const now = useNow();
  const [rain, setRain] = useState(false);
  const rm = useReducedMotion();
  const [cfg, reload] = useLive('settings', async () => {
    const { data } = await sb.from('settings').select('*');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);
  const save = async (key: string, value: string) => {
    if (!value) return false;
    const { error } = await sb.from('settings').upsert({ key, value });
    if (error) { alert('Не сохранилось: ' + error.message); return false; }
    reload(); return true;
  };
  const since = cfg.since ? new Date(cfg.since) : null;
  const sec = since ? Math.max(0, Math.floor((now - since.getTime()) / 1000)) : 0;
  const t = since ? ymd(since, new Date(now)) : null;
  const left = cfg.meet ? Math.floor((new Date(cfg.meet).getTime() - now) / 1000) : null;
  const parts = (s: number) => ({ d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 });
  const c = left !== null && left > 0 ? parts(left) : null;
  const total = Math.floor(sec / 86400), hh = Math.floor((sec % 86400) / 3600), mm = Math.floor((sec % 3600) / 60);

  return (
    <div className="grid gap-5">
      <section className="relative isolate overflow-hidden rounded-[2rem] p-7 text-center ring-1 ring-white/10" style={{ background: 'radial-gradient(120% 100% at 50% 0%, #5E2B62 0%, #2B1E40 62%)' }}>
        <video src={asset('vid.mp4')} autoPlay loop muted playsInline onError={(e) => (e.currentTarget.style.display = 'none')} className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30" />
        <motion.div className="mx-auto w-fit" animate={rm ? undefined : { scale: [1, 1.18, 1] }} transition={{ repeat: Infinity, duration: 1.6 }}>
          <Heart className="fill-coral text-coral" size={34} />
        </motion.div>
        <p className="mt-2 font-hand text-4xl text-lilac/80">мы вместе</p>
        {t ? <>
          <p className="mt-1 text-7xl font-extrabold leading-none text-gold sm:text-8xl">{total}</p>
          <p className="mt-2 text-lilac/70">{plural(total, DAYS)}</p>
          <p className="mt-3 text-lg text-lilac">
            {[t.y && `${t.y} ${plural(t.y, YEARS)}`, t.m && `${t.m} ${plural(t.m, MONTHS)}`, `${t.d} ${plural(t.d, DAYS)}`].filter(Boolean).join(' ')}
          </p>
          <div className="mt-6 flex justify-center gap-3"><Tile v={hh} label="часов" /><Tile v={mm} label="минут" /><Tile v={sec % 60} label="секунд" /></div>
        </> : <p className="py-8 text-lilac/60">Задай дату начала ниже</p>}
      </section>

      <div className="flex gap-3">
        <button className={btn + ' flex-1'} onClick={() => setRain(true)}>💗 Сердечки</button>
        <button className={btn + ' flex-1'} onClick={onSurprise}>💌 Сюрприз</button>
      </div>
      {rain && <HeartsRain onDone={() => setRain(false)} />}

      <section className={card + ' text-center'}>
        <p className="font-hand text-4xl text-coral">до встречи</p>
        {left === null ? <p className="py-6 text-lilac/60">Задай дату встречи ниже</p>
          : c ? <div className="mt-4 flex justify-center gap-3"><Tile v={c.d} label="дней" wide /><Tile v={c.h} label="часов" /><Tile v={c.m} label="минут" /><Tile v={c.s} label="секунд" /></div>
          : <p className="py-6 font-hand text-5xl text-gold">Мы вместе! 🤍</p>}
      </section>

      <details className={card + ' text-sm'}>
        <summary className="cursor-pointer text-lilac/70">Изменить даты</summary>
        <div className="mt-4 grid gap-3">
          <DateField label="Мы вместе с" value={cfg.since} onSave={(v) => save('since', v)} />
          <DateField label="Встреча" value={cfg.meet} onSave={(v) => save('meet', v)} />
        </div>
      </details>
    </div>
  );
}

// ================= БОЛЬШОЙ ФОТОАЛЬБОМ (4 ИЛИ 6 ФОТО НА СТРАНИЦУ + СВОБОДНАЯ РАСКЛАДКА) =================
type PerPage = 4 | 6;
type Lay = { x: number; y: number; w: number; h: number; r: number; z: number; f: 0 | 1; ord?: number };
type LP = Photo & { lay: Lay; idx: number; pg: number };
type AddSlot = { kind: 'add'; pg: number; slot: { x: number; y: number; w: number; h: number } };
type SurfaceEntry = LP | AddSlot;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rnd = (v: number) => Math.round(v * 10) / 10;
const PAGE_AR = 3 / 4; // единая пропорция страницы 3:4 на телефоне и компьютере

function defaultSlot(slotIdx: number, per: PerPage) {
  const col = slotIdx % 2;
  const row = Math.floor(slotIdx / 2);
  if (per === 4) {
    return { x: col === 0 ? 5 : 53, y: row === 0 ? 5 : 52, w: 42, h: 42 };
  }
  return { x: col === 0 ? 5 : 53, y: 4 + row * 32, w: 42, h: 28 };
}

function parseLay(s?: string): Lay | null {
  try {
    const o = JSON.parse(s || '');
    if (o && typeof o.x === 'number' && typeof o.y === 'number') {
      return {
        x: +o.x || 0,
        y: +o.y || 0,
        w: +o.w || 40,
        h: +o.h || 30,
        r: +o.r || 0,
        z: +o.z || 0,
        f: o.f === 0 ? 0 : 1,
        ord: typeof o.ord === 'number' ? o.ord : undefined,
      };
    }
  } catch {}
  return null;
}

function buildAlbumItems(photos: Photo[], cfg: Record<string, string>, over: Record<string, Lay>, per: PerPage): LP[] {
  const parsed = photos.map((p, i) => {
    const base = over[p.id] ?? parseLay(cfg['lay:' + p.id]);
    return { p, base, origIdx: i, ord: base?.ord ?? i };
  });
  parsed.sort((a, b) => (a.ord - b.ord) || (a.origIdx - b.origIdx));

  return parsed.map(({ p, base }, idx) => {
    const pg = Math.floor(idx / per);
    const slotIdx = idx % per;
    if (base) {
      return { ...p, lay: base, idx, pg };
    }
    const slot = defaultSlot(slotIdx, per);
    const r = (((p.id.charCodeAt(0) + p.id.charCodeAt(1)) % 5) - 2) * 1.1;
    return { ...p, lay: { ...slot, r, z: slotIdx, f: 1, ord: idx }, idx, pg };
  });
}

function useMobile() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 639px)');
    const f = () => setM(q.matches); f();
    q.addEventListener('change', f); return () => q.removeEventListener('change', f);
  }, []);
  return m;
}

type Drag = { id: string; mode: 'move' | 'size' | 'rot'; sx: number; sy: number; l0: Lay; moved: boolean };

function PageSurface({ entries, editing, sel, busy, onSel, onOpen, onLay, onCommit, onUpload }: {
  entries: SurfaceEntry[]; editing: boolean; sel: string | null; busy: string;
  onSel: (id: string | null) => void; onOpen: (p: Photo) => void;
  onLay: (id: string, l: Lay) => void; onCommit: (id: string) => void;
  onUpload: (f: FileList | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const start = (e: React.PointerEvent, p: LP, mode: Drag['mode']) => {
    if (!editing) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: p.id, mode, sx: e.clientX, sy: e.clientY, l0: p.lay, moved: false };
    onSel(p.id);
  };
  const move = (e: React.PointerEvent, p: LP) => {
    const d = drag.current; if (!d || d.id !== p.id || !ref.current) return;
    const r = ref.current.getBoundingClientRect(), l = d.l0;
    const dxp = e.clientX - d.sx, dyp = e.clientY - d.sy;
    if (Math.abs(dxp) + Math.abs(dyp) > 3) d.moved = true;
    if (!d.moved) return;
    let n: Lay = l;
    if (d.mode === 'move') {
      n = { ...l, x: rnd(clamp(l.x + (dxp / r.width) * 100, -5, 105 - l.w)), y: rnd(clamp(l.y + (dyp / r.height) * 100, -5, 105 - l.h)) };
    } else if (d.mode === 'size') {
      const a = (l.r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      const lx = dxp * c + dyp * s, ly = -dxp * s + dyp * c;
      n = { ...l, w: rnd(clamp(l.w + (lx / r.width) * 100, 12, 100)), h: rnd(clamp(l.h + (ly / r.height) * 100, 10, 100)) };
    } else {
      const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
      let a = (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI + 90;
      if (a > 180) a -= 360;
      n = { ...l, r: Math.abs(a) < 4 ? 0 : Math.round(a) };
    }
    onLay(p.id, n);
  };
  const end = (p: LP) => { const d = drag.current; drag.current = null; if (d && d.id === p.id && d.moved) onCommit(p.id); };

  return (
    <div ref={ref} className="relative h-full w-full" onPointerDown={() => editing && onSel(null)}>
      {entries.map((item) => {
        if ('kind' in item && item.kind === 'add') {
          const s = item.slot;
          return (
            <label key="add-slot" style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, zIndex: 1 }}
              className="absolute grid cursor-pointer place-items-center rounded-xl border-2 border-dashed border-ink/25 bg-ink/[0.02] text-ink/60 transition hover:border-coral hover:bg-coral/5 hover:text-coral">
              <span className="grid justify-items-center gap-1 px-2 text-center">
                {busy ? <Loader2 className="animate-spin" size={26} /> : <Plus size={30} />}
                <span className="font-hand text-base leading-5 sm:text-2xl sm:leading-6">{busy || 'Добавить'}</span>
              </span>
              <input type="file" multiple accept="image/*,video/*,.heic,.heif" hidden disabled={!!busy} onChange={(e) => { onUpload(e.target.files); e.target.value = ''; }} />
            </label>
          );
        }
        const p = item as LP;
        const l = p.lay, on = editing && sel === p.id;
        return (
          <div key={p.id} onPointerDown={(e) => start(e, p, 'move')} onPointerMove={(e) => move(e, p)} onPointerUp={() => end(p)} onPointerCancel={() => end(p)}
            onClick={() => !editing && onOpen(p)}
            className={`absolute select-none ${editing ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer transition-transform hover:scale-[1.02]'}`}
            style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, height: `${l.h}%`, transform: `rotate(${l.r}deg)`, zIndex: l.z + 2 + (on ? 1000 : 0), touchAction: editing ? 'none' : 'auto' }}>
            <div className={`flex h-full w-full flex-col shadow-lg ${l.f ? 'bg-white p-[3.5%] pb-[2%]' : 'overflow-hidden rounded-md'} ${on ? 'ring-2 ring-coral' : ''}`}>
              <span className="relative min-h-0 flex-1 overflow-hidden">
                <Media p={p} cls="absolute inset-0 h-full w-full object-cover" preview />
                {p.kind === 'video' && <span className="absolute inset-0 grid place-items-center"><span className="rounded-full bg-black/45 p-1.5 text-white"><Play size={14} className="fill-white" /></span></span>}
              </span>
              {l.f ? <span className="block h-4 truncate text-center font-hand text-xs leading-4 text-ink sm:h-6 sm:text-lg sm:leading-6">{p.caption || ''}</span> : null}
            </div>
            {l.f ? <span className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-3 bg-coral/45" /> : null}
            {on && <>
              <span onPointerDown={(e) => start(e, p, 'rot')} style={{ touchAction: 'none' }} className="absolute left-1/2 top-1 grid h-8 w-8 -translate-x-1/2 cursor-grab place-items-center rounded-full bg-gold text-base text-ink shadow ring-2 ring-white">↻</span>
              <span onPointerDown={(e) => start(e, p, 'size')} style={{ touchAction: 'none' }} className="absolute bottom-1 right-1 grid h-8 w-8 cursor-nwse-resize place-items-center rounded-full bg-coral text-base text-ink shadow ring-2 ring-white">⤡</span>
            </>}
          </div>
        );
      })}
    </div>
  );
}

function SignLine({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  return (
    <input key={value} defaultValue={value} maxLength={32} placeholder="подпись…" aria-label="Подпись"
      onBlur={(e) => e.target.value.trim() !== value && onSave(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className="w-full border-b border-ink/30 bg-transparent pb-0.5 text-center font-hand text-3xl leading-8 text-ink outline-none placeholder:text-ink/25 focus:border-coral sm:text-5xl sm:leading-[3.25rem]" />
  );
}

function SignPage({ count, sign, onSign }: { count: number; sign: [string, string]; onSign: (i: 0 | 1, v: string) => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[3%] px-[11%] text-center text-ink">
      <Heart className="fill-coral text-coral" size={28} />
      <p className="font-hand text-5xl leading-10 sm:text-7xl sm:leading-[4.5rem]">Мы</p>
      <p className="text-xs text-ink/50 sm:text-base">{count} {plural(count, ['воспоминание', 'воспоминания', 'воспоминаний'])}</p>
      <div className="mt-[6%] grid w-full gap-5"><SignLine value={sign[0]} onSave={(v) => onSign(0, v)} /><SignLine value={sign[1]} onSave={(v) => onSign(1, v)} /></div>
    </div>
  );
}

function CoverFront({ onOpen }: { onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="grid h-full w-full place-items-center text-center" aria-label="Открыть книгу">
      <span className="m-[6%] grid h-[88%] w-[88%] place-items-center rounded-md border border-gold/60 p-4">
        <span className="grid justify-items-center gap-3">
          <Heart className="fill-gold text-gold" size={34} />
          <span className="font-hand text-5xl leading-10 text-gold sm:text-7xl sm:leading-[4.5rem]">Наша книга</span>
          <span className="text-xs text-gold/70 sm:text-sm">нажми, чтобы открыть</span>
        </span>
      </span>
    </button>
  );
}

const paper = (side: 'l' | 'r') => `linear-gradient(${side === 'r' ? 90 : 270}deg, #D8CAB4 0, #F6EEE2 7%, #F6EEE2 96%, #EADFCF 100%)`;
const coverBg = 'linear-gradient(135deg, #7A2748, #4A1530)';

type BookProps = {
  count: number; N: number; g: number; setG: (n: number) => void; mobile: boolean; editing: boolean;
  surface: (pg: number) => ReactNode; sign: [string, string]; onSign: (i: 0 | 1, v: string) => void;
};

function Book({ count, N, g, setG, mobile, editing, surface, sign, onSign }: BookProps) {
  const L = N / 2 + 2;
  const last = N + 2;
  const cur = Math.min(Math.ceil(g / 2), L - 1);
  const go = useCallback((d: number) => {
    if (mobile) setG(clamp(g + d, 0, last));
    else { const c = clamp(cur + d, 0, L - 1); setG(c === 0 ? 0 : 2 * c); }
  }, [mobile, g, cur, L, last, setG]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [go]);

  const label = mobile
    ? (g === 0 ? 'Обложка' : g === last ? 'Конец' : g === 1 ? 'Мы' : `Страница ${g - 1} из ${N}`)
    : (cur === 0 ? 'Обложка' : cur === L - 1 ? 'Конец' : `Разворот ${cur} из ${L - 2}`);
  const atStart = mobile ? g === 0 : cur === 0, atEnd = mobile ? g === last : cur === L - 1;

  const face = (side: 'l' | 'r', child: ReactNode, back: boolean, dark?: boolean) => (
    <div className="absolute inset-0 overflow-hidden" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: back ? 'rotateY(180deg)' : undefined, background: dark ? coverBg : paper(side), borderRadius: side === 'r' ? '2px 14px 14px 2px' : '14px 2px 2px 14px' }}>{child}</div>
  );

  // ---------- телефон: одна большая страница фотоальбома ----------
  const touch = useRef<{ x: number; y: number } | null>(null);
  if (mobile) {
    const dark = g === 0 || g === last;
    return (
      <div className="grid gap-4">
        <div className="relative mx-auto aspect-[3/4] w-full max-w-[540px] overflow-hidden rounded-2xl shadow-[0_25px_40px_rgba(0,0,0,.55)] ring-1 ring-white/10" style={{ background: dark ? coverBg : paper('r') }}
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const s = touch.current; touch.current = null;
            if (!s || editing) return;
            const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
            if (Math.abs(dx) > 60 && Math.abs(dy) < 50) go(dx < 0 ? 1 : -1);
          }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={g} className="absolute inset-0" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={{ duration: 0.22 }}>
              {g === 0 ? <CoverFront onOpen={() => go(1)} /> : g === last ? null : g === 1 ? <SignPage count={count} sign={sign} onSign={onSign} /> : surface(g - 2)}
            </motion.div>
          </AnimatePresence>
        </div>
        <Nav label={label} atStart={atStart} atEnd={atEnd} go={go} />
      </div>
    );
  }

  // ---------- десктоп/планшет: большой разворот фотоальбома ----------
  return (
    <div className="grid gap-4">
      <div className="mx-auto aspect-[3/2] w-full max-w-[1360px] drop-shadow-[0_32px_45px_rgba(0,0,0,.6)]" style={{ perspective: 2800 }}>
        <div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d', transition: 'transform .9s cubic-bezier(.45,.05,.25,1)', transform: `translateX(${cur === 0 ? '-25%' : '0'})` }}>
          {cur > 0 && cur < L - 1 && (
            <div className="pointer-events-none absolute inset-y-0 left-1/2 z-[1500] w-8 -translate-x-1/2 bg-gradient-to-r from-black/0 via-black/20 to-black/0" />
          )}
          {Array.from({ length: L }, (_, i) => {
            const turned = i < cur, k = i - 1;
            const front = i === 0 ? <CoverFront onOpen={() => go(1)} /> : i === L - 1 ? <div className="h-full w-full" /> : surface(2 * k);
            const back = i === 0 ? <SignPage count={count} sign={sign} onSign={onSign} /> : i === L - 1 ? null : surface(2 * k + 1);
            return (
              <div key={i} className="absolute right-0 top-0 h-full w-1/2" style={{ transformOrigin: 'left center', transformStyle: 'preserve-3d', transform: `rotateY(${turned ? -180 : 0}deg)`, zIndex: turned ? i : L - i, transition: 'transform .9s cubic-bezier(.45,.05,.25,1), z-index 0s .45s' }}>
                {face('r', front, false, i === 0 || i === L - 1)}
                {face('l', back, true, false)}
              </div>
            );
          })}
        </div>
      </div>
      <Nav label={label} atStart={atStart} atEnd={atEnd} go={go} />
    </div>
  );
}

function Nav({ label, atStart, atEnd, go }: { label: string; atStart: boolean; atEnd: boolean; go: (d: number) => void }) {
  return (
    <div className="flex items-center justify-center gap-6">
      <button className="rounded-full p-3 ring-1 ring-white/20 disabled:opacity-30" disabled={atStart} onClick={() => go(-1)} aria-label="Назад"><ChevronLeft /></button>
      <span className="min-w-28 text-center text-sm tabular-nums text-lilac/70">{label}</span>
      <button className="rounded-full p-3 ring-1 ring-white/20 disabled:opacity-30" disabled={atEnd} onClick={() => go(1)} aria-label="Вперёд"><ChevronRight /></button>
    </div>
  );
}

function Viewer({ p, me, onClose, onDel, onCap }: { p: Photo; me: string; onClose: () => void; onDel: (p: Photo) => void; onCap: (p: Photo, v: string) => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div key={p.id} className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="grid max-h-full w-full max-w-3xl gap-3 overflow-auto rounded-3xl bg-plum p-4 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end"><button onClick={onClose} aria-label="Закрыть" className="rounded-full p-1 text-lilac/70"><X size={20} /></button></div>
        <Media p={p} cls="mx-auto max-h-[62vh] w-auto max-w-full rounded-xl object-contain" />
        <input defaultValue={p.caption || ''} placeholder="подпись…" onBlur={(e) => e.target.value !== (p.caption || '') && onCap(p, e.target.value)} className={inp + ' text-center font-hand text-2xl'} />
        <div className="flex items-center justify-between text-xs text-lilac/50">
          <span>{new Date(p.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}{p.author !== me ? ' ♥' : ''}</span>
          <button onClick={() => onDel(p)} className="flex items-center gap-1 text-coral"><Trash2 size={14} />Удалить</button>
        </div>
      </div>
    </div>
  );
}

const chip = 'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm ring-1 ring-white/15 active:scale-95 disabled:opacity-35';

function AlbumTab({ me }: { me: string }) {
  const [photos, reload] = useLive<Photo[]>('photos', async () => {
    const { data } = await sb.from('photos').select('*').order('created_at', { ascending: true });
    const rows = (data || []) as Photo[];
    const need = rows.filter((r) => !urlCache.has(r.path)).map((r) => r.path);
    if (need.length) {
      const { data: s } = await sb.storage.from('album').createSignedUrls(need, 86400);
      (s || []).forEach((x) => { if (x.path && x.signedUrl) urlCache.set(x.path, x.signedUrl); });
    }
    rows.forEach((r) => { r.url = urlCache.get(r.path); });
    return rows;
  }, []);
  const [cfg, reloadCfg] = useLive('settings', async () => {
    const { data } = await sb.from('settings').select('*');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);
  const mobile = useMobile();
  const [book, setBook] = useState(true);
  const [g, setG] = useState(0);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [perLocal, setPerLocal] = useState<PerPage>(4);
  const [over, setOver] = useState<Record<string, Lay>>({});
  const overRef = useRef<Record<string, Lay>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const per: PerPage = cfg.album_per === '6' ? 6 : cfg.album_per === '4' ? 4 : perLocal;
  const choosePer = async (n: PerPage) => {
    setPerLocal(n);
    const { error } = await sb.from('settings').upsert({ key: 'album_per', value: String(n) });
    if (!error) reloadCfg();
  };

  const laid = buildAlbumItems(photos, cfg, over, per);
  const totalSlots = laid.length + 1; // все фото + рамка «Добавить»
  const rawPages = Math.max(1, Math.ceil(totalSlots / per));
  const N = Math.max(2, Math.ceil(rawPages / 2) * 2); // чётное число страниц для разворотов
  const selP = laid.find((p) => p.id === sel);

  const addEntry: AddSlot = {
    kind: 'add',
    pg: Math.floor(laid.length / per),
    slot: defaultSlot(laid.length % per, per),
  };

  const setLay = (id: string, l: Lay, soft?: boolean) => {
    overRef.current = { ...overRef.current, [id]: l }; setOver(overRef.current);
    if (soft) { clearTimeout(timer.current); timer.current = setTimeout(() => commit(id), 400); }
  };
  const commit = async (id: string) => {
    const l = overRef.current[id]; if (!l) return;
    const { error } = await sb.from('settings').upsert({ key: 'lay:' + id, value: JSON.stringify(l) });
    if (error) { alert('Не сохранилось: ' + error.message); return; }
    await reloadCfg();
    if (JSON.stringify(overRef.current[id]) === JSON.stringify(l)) { const { [id]: _x, ...rest } = overRef.current; overRef.current = rest; setOver(rest); }
  };
  const patch = (p: LP, d: Partial<Lay>, soft = true) => setLay(p.id, { ...p.lay, ...d }, soft);
  const toFront = (p: LP) => { const z = Math.max(0, ...laid.filter((x) => x.pg === p.pg).map((x) => x.lay.z)) + 1; patch(p, { z }); };

  // Перенос фото на соседнюю страницу с сохранением фиксированного лимита 4 или 6 на странице
  const moveToPage = async (p: LP, dir: -1 | 1) => {
    const targetPg = clamp(p.pg + dir, 0, N - 1);
    if (targetPg === p.pg) return;
    const targetIdx = dir < 0 ? targetPg * per + (per - 1) : Math.min(laid.length - 1, targetPg * per);
    const reordered = [...laid];
    const [moved] = reordered.splice(p.idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const nextOver = { ...overRef.current };
    const rows = reordered.map((item, idx) => {
      const nl: Lay = { ...item.lay, ord: idx };
      nextOver[item.id] = nl;
      return { key: 'lay:' + item.id, value: JSON.stringify(nl) };
    });
    overRef.current = nextOver;
    setOver(nextOver);
    setG(targetPg + 2);
    await sb.from('settings').upsert(rows);
    await reloadCfg();
    overRef.current = {};
    setOver({});
  };

  // Аккуратно выровнять текущую страницу сеткой 4 или 6 перед ручной доводкой
  const resetPageGrid = async (pg: number) => {
    const pageItems = laid.filter((x) => x.pg === pg);
    if (!pageItems.length) return;
    const nextOver = { ...overRef.current };
    const rows = pageItems.map((item, slotIdx) => {
      const slot = defaultSlot(slotIdx, per);
      const nl: Lay = { ...item.lay, ...slot, r: 0, z: slotIdx, ord: item.idx };
      nextOver[item.id] = nl;
      return { key: 'lay:' + item.id, value: JSON.stringify(nl) };
    });
    overRef.current = nextOver;
    setOver(nextOver);
    await sb.from('settings').upsert(rows);
    await reloadCfg();
    overRef.current = {};
    setOver({});
  };

  const startEdit = async () => {
    setEditing(true); setBook(true);
    const rows = laid.filter((p) => !cfg['lay:' + p.id]).map((p) => ({ key: 'lay:' + p.id, value: JSON.stringify(p.lay) }));
    if (rows.length) { await sb.from('settings').upsert(rows); reloadCfg(); }
  };
  const stopEdit = () => { setEditing(false); setSel(null); };

  const saveSign = async (i: 0 | 1, v: string) => {
    const { error } = await sb.from('settings').upsert({ key: `sign${i + 1}`, value: v.trim() });
    if (error) alert('Не сохранилось: ' + error.message);
    reloadCfg();
  };

  const upload = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    let nextIdx = laid.length;
    for (let n = 0; n < list.length; n++) {
      const f = list[n];
      const vid = f.type.startsWith('video/');
      if (vid && f.size > 50 * 1024 * 1024) { alert(`«${f.name}» больше 50 МБ. Сожми видео и загрузи снова`); continue; }
      setBusy(`Загружаю ${n + 1} из ${list.length}…`);
      let blob: Blob = f;
      if (!vid) { try { blob = await prepare(f); } catch { alert(`Не удалось обработать «${f.name}»`); continue; } }
      let ar = 4 / 3;
      if (!vid) { try { const b = await createImageBitmap(blob); ar = b.width / b.height; b.close(); } catch {} }

      // Вписываем фото в свой слот 4/6 с сохранением его реальных пропорций (ширины и высоты)
      const slot = defaultSlot(nextIdx % per, per);
      const slotAR = (slot.w / slot.h) * PAGE_AR;
      let w = slot.w, h = slot.h;
      if (ar > slotAR) {
        h = clamp((w * PAGE_AR) / ar, 12, slot.h);
      } else {
        w = clamp((h * ar) / PAGE_AR, 14, slot.w);
      }
      const x = rnd(slot.x + (slot.w - w) / 2);
      const y = rnd(slot.y + (slot.h - h) / 2);

      const ext = vid ? (f.name.split('.').pop() || 'mp4').toLowerCase() : 'jpg';
      const path = `${me}/${crypto.randomUUID()}.${ext}`;
      const up = await sb.storage.from('album').upload(path, blob, { contentType: vid ? f.type || 'video/mp4' : 'image/jpeg' });
      if (up.error) { alert('Не загрузилось: ' + up.error.message); continue; }
      const id = crypto.randomUUID();
      const lay: Lay = { x, y, w: rnd(w), h: rnd(h), r: [-2.5, 2, -1.5, 2.5, -2, 1.5][nextIdx % 6], z: nextIdx % per, f: 1, ord: nextIdx };
      nextIdx++;
      await sb.from('settings').upsert({ key: 'lay:' + id, value: JSON.stringify(lay) });
      await sb.from('photos').insert({ id, path, kind: vid ? 'video' : 'image' });
    }
    setBusy(''); reload(); reloadCfg();
    if (g < 2 || g > N + 1) setG(Math.floor(Math.max(0, nextIdx - 1) / per) + 2);
  };

  const remove = async (p: Photo) => {
    if (!confirm('Удалить из альбома?')) return;
    await sb.storage.from('album').remove([p.path]);
    await sb.from('photos').delete().eq('id', p.id);
    await sb.from('settings').delete().eq('key', 'lay:' + p.id);
    setOpen(null); setSel(null); reload(); reloadCfg();
  };
  const caption = async (p: Photo, v: string) => { await sb.from('photos').update({ caption: v.trim() || null }).eq('id', p.id); reload(); };
  const jump = (n: number) => { setG(laid[n].pg + 2); setBook(true); };

  const surface = (pg: number) => {
    const entries: SurfaceEntry[] = laid.filter((p) => p.pg === pg);
    if (addEntry.pg === pg) entries.push(addEntry);
    return (
      <PageSurface entries={entries} editing={editing} sel={sel} busy={busy} onSel={setSel} onOpen={(p) => setOpen(p.id)}
        onLay={(id, l) => setLay(id, l)} onCommit={commit} onUpload={upload} />
    );
  };
  const opened = open ? photos.find((x) => x.id === open) : undefined;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {([[true, BookOpen, 'Книга'], [false, LayoutGrid, 'Стол']] as const).map(([v, Ic, name]) => (
          <button key={name} onClick={() => { setBook(v); if (!v) stopEdit(); }} className={`flex items-center gap-2 rounded-full px-4 py-2 ring-1 ring-white/15 ${book === v ? 'bg-lilac text-ink' : ''}`}><Ic size={16} />{name}</button>
        ))}
        {book && (
          <div className="flex items-center gap-1 rounded-full bg-plum/80 p-1 ring-1 ring-white/15" title="Количество фото на странице">
            <span className="px-2 text-xs text-lilac/70">На стр:</span>
            {([4, 6] as const).map((n) => (
              <button key={n} onClick={() => choosePer(n)} className={`h-7 w-7 rounded-full text-xs font-semibold transition ${per === n ? 'bg-lilac text-ink' : 'text-lilac/70 hover:text-lilac'}`}>{n}</button>
            ))}
          </div>
        )}
        {book && (editing
          ? <button onClick={stopEdit} className="flex items-center gap-1 rounded-full bg-gold px-4 py-2 font-semibold text-ink"><Check size={16} />Готово</button>
          : <button onClick={startEdit} className="flex items-center gap-1 rounded-full px-4 py-2 ring-1 ring-gold/60 text-gold"><Move size={16} />Расставить</button>)}
        <label className="ml-auto flex cursor-pointer items-center gap-1 rounded-full bg-coral px-4 py-2 font-semibold text-ink">
          {busy ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />}Фото
          <input type="file" multiple accept="image/*,video/*,.heic,.heif" hidden disabled={!!busy} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </label>
      </div>
      {busy && <p className="-mt-3 text-center text-xs text-lilac/60">{busy}</p>}

      {book
        ? <Book count={photos.length} N={N} g={g} setG={setG} mobile={mobile} editing={editing} surface={surface} sign={[cfg.sign1 || '', cfg.sign2 || '']} onSign={saveSign} />
        : photos.length === 0
          ? <p className="py-10 text-center font-hand text-3xl text-lilac/60">Здесь пока пусто. Добавьте первое фото ✨</p>
          : <div className="columns-2 gap-4 sm:columns-3">
              {[...laid].reverse().map((p) => (
                <button key={p.id} onClick={() => jump(p.idx)} className="mb-4 block w-full break-inside-avoid bg-[#FFF8F0] p-2 pb-3 text-left text-ink shadow-xl transition hover:rotate-0" style={{ transform: `rotate(${((p.idx * 7) % 5) - 2}deg)` }}>
                  <Media key={p.id} p={p} cls="w-full" />
                  <p className="mt-2 min-h-[1.5rem] px-1 font-hand text-xl leading-6">{p.caption}</p>
                </button>
              ))}
            </div>}

      {book && editing && (
        <div className={card + ' mx-auto w-full max-w-2xl grid gap-3 text-sm'}>
          {!selP ? <p className="text-center text-lilac/70">Нажми на фото на странице, чтобы двигать его, менять ширину и высоту (<span className="text-coral">⤡</span>) или поворачивать (<span className="text-gold">↻</span>).</p> : <>
            <label className="grid gap-1">Ширина<input type="range" min={12} max={100} step={0.5} value={selP.lay.w} onChange={(e) => patch(selP, { w: +e.target.value })} className="w-full accent-[#FF7A93]" /></label>
            <label className="grid gap-1">Высота<input type="range" min={10} max={100} step={0.5} value={selP.lay.h} onChange={(e) => patch(selP, { h: +e.target.value })} className="w-full accent-[#FF7A93]" /></label>
            <label className="grid gap-1">Поворот<input type="range" min={-180} max={180} step={1} value={selP.lay.r} onChange={(e) => patch(selP, { r: +e.target.value })} className="w-full accent-[#FFD58A]" /></label>
            <input key={selP.id} defaultValue={selP.caption || ''} placeholder="подпись…" onBlur={(e) => e.target.value !== (selP.caption || '') && caption(selP, e.target.value)} className={inp + ' text-center font-hand text-xl'} />
            <div className="flex flex-wrap gap-2">
              <button className={chip} onClick={() => toFront(selP)}>⬆ Наверх</button>
              <button className={chip} onClick={() => patch(selP, { f: selP.lay.f ? 0 : 1 })}>{selP.lay.f ? '▢ Без рамки' : '🖼 С рамкой'}</button>
              <button className={chip} disabled={selP.pg === 0} onClick={() => moveToPage(selP, -1)}>← Страница</button>
              <button className={chip} disabled={selP.pg >= N - 1 || selP.idx === laid.length - 1} onClick={() => moveToPage(selP, 1)}>Страница →</button>
              <button className={chip} onClick={() => resetPageGrid(selP.pg)}><RotateCcw size={14} />Сетка</button>
              <button className={chip + ' ml-auto text-coral'} onClick={() => remove(selP)}>🗑 Удалить</button>
            </div>
          </>}
        </div>
      )}
      {opened && !editing && <Viewer p={opened} me={me} onClose={() => setOpen(null)} onDel={remove} onCap={caption} />}
    </div>
  );
}

const EMOJI = ['🥰', '😘', '🥺', '🤗', '😴', '😢', '🔥', '💭'];

function MoodTab({ me }: { me: string }) {
  const [moods, reload] = useLive<Mood[]>('moods', async () => {
    const { data } = await sb.from('moods').select('*').order('created_at', { ascending: false }).limit(100);
    return (data || []) as Mood[];
  }, []);
  const [emoji, setEmoji] = useState('🥰'); const [body, setBody] = useState('');
  const send = async () => { if (!body.trim()) return; await sb.from('moods').insert({ emoji, body: body.trim() }); setBody(''); reload(); };
  return (
    <div className="grid gap-4">
      <div className={card + ' grid gap-3'}>
        <div className="flex flex-wrap gap-2">{EMOJI.map((e) => (
          <button key={e} onClick={() => setEmoji(e)} className={`rounded-full px-3 py-1 text-3xl transition ${emoji === e ? 'scale-110 bg-lilac/20 ring-2 ring-coral' : 'opacity-70'}`}>{e}</button>
        ))}</div>
        <textarea className={inp} rows={3} placeholder="Что ты сейчас чувствуешь?" value={body} onChange={(e) => setBody(e.target.value)} />
        <button className={btn} onClick={send}>Отправить</button>
      </div>
      {moods.map((m) => {
        const mine = m.author === me;
        return (
          <div key={m.id} className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
            <span className="text-4xl">{m.emoji}</span>
            <div className={`max-w-[80%] rounded-3xl px-4 py-3 ${mine ? 'rounded-br-md bg-coral/90 text-ink' : 'rounded-bl-md bg-plum ring-1 ring-white/10'}`}>
              <p className="whitespace-pre-wrap">{m.body}</p>
              <p className={`mt-1 text-[11px] ${mine ? 'text-ink/60' : 'text-lilac/50'}`}>{new Date(m.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MusicTab({ pl }: { pl: ReturnType<typeof usePlayer> }) {
  const [songs, reload] = useLive<Song[]>('songs', async () => {
    const { data } = await sb.from('songs').select('*').order('created_at', { ascending: false });
    return (data || []) as Song[];
  }, []);
  const [url, setUrl] = useState(''); const [title, setTitle] = useState(''); const [note, setNote] = useState('');
  const add = async () => { if (!url.trim()) return; await sb.from('songs').insert({ url: url.trim(), title: title || null, note: note || null }); setUrl(''); setTitle(''); setNote(''); reload(); };
  const yt = (u: string) => u.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1];
  return (
    <div className="grid gap-4">
      <PlayerCard pl={pl} />
      <p className="mt-2 font-hand text-3xl text-lilac/80">Ещё песни по ссылкам</p>
      <div className={card + ' grid gap-3'}>
        <input className={inp} placeholder="Ссылка (YouTube, Spotify, Яндекс Музыка)" value={url} onChange={(e) => setUrl(e.target.value)} />
        <input className={inp} placeholder="Название" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className={inp} placeholder="Чем напоминает о ней / о нём" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className={btn} onClick={add}>Добавить песню</button>
      </div>
      {songs.map((s) => (
        <div key={s.id} className={card + ' grid gap-3'}>
          {yt(s.url) && <iframe className="aspect-video w-full rounded-2xl" src={`https://www.youtube-nocookie.com/embed/${yt(s.url)}`} allow="encrypted-media" allowFullScreen />}
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 shrink-0 animate-[spin_6s_linear_infinite] rounded-full ring-1 ring-white/20" style={{ background: 'radial-gradient(circle, #FF7A93 0 14%, #150E22 15% 40%, #2B1E40 41% 46%, #150E22 47%)' }} />
            <div className="min-w-0">
              <a href={s.url} target="_blank" rel="noreferrer" className="block truncate font-semibold text-gold underline">{s.title || s.url}</a>
              {s.note && <p className="font-hand text-2xl leading-6">{s.note}</p>}
            </div>
          </div>
          <button onClick={async () => { await sb.from('songs').delete().eq('id', s.id); reload(); }} className="justify-self-start text-xs text-lilac/40">Удалить</button>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [s, setS] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const pl = usePlayer();
  const [surprise, setSurprise] = useState(false);
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => { setS(data.session); setReady(true); });
    const { data } = sb.auth.onAuthStateChange((_e, x) => setS(x));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!ready) return <main className="grid min-h-screen place-items-center"><Loader2 className="animate-spin text-coral" /></main>;
  if (!s) return <Login />;
  const tabs = [['home', Home, 'Мы'], ['album', Img, 'Альбом'], ['mood', Smile, 'Чувства'], ['music', Music, 'Музыка']] as const;
  return (
    <>
      <main className={`mx-auto px-3 pb-32 pt-5 sm:px-6 ${tab === 'album' ? 'max-w-[1440px]' : 'max-w-2xl'}`}>
        <header className="mb-6 flex items-center justify-between">
          <h1 className="font-hand text-6xl text-lilac">Мы</h1>
          <button onClick={() => sb.auth.signOut()} aria-label="Выйти" className="p-2 text-lilac/50"><LogOut size={18} /></button>
        </header>
        {tab === 'home' && <HomeTab onSurprise={() => setSurprise(true)} />}
        {tab === 'album' && <AlbumTab me={s.user.id} />}
        {tab === 'mood' && <MoodTab me={s.user.id} />}
        {tab === 'music' && <MusicTab pl={pl} />}
      </main>
      {pl.audio}
      {tab !== 'music' && <MiniPlayer pl={pl} />}
      {surprise && <Surprise pl={pl} onClose={() => setSurprise(false)} />}
      <nav className="fixed inset-x-0 bottom-3 z-50 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]">
        <div className="flex gap-1 rounded-full bg-ink/85 p-1.5 ring-1 ring-white/10 backdrop-blur-xl">
          {tabs.map(([id, Ic, name]) => (
            <button key={id} onClick={() => setTab(id)} aria-label={name} className="relative rounded-full px-4 py-2.5 text-sm">
              {tab === id && <motion.span layoutId="pill" className="absolute inset-0 rounded-full bg-coral" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className={`relative z-10 flex items-center gap-2 ${tab === id ? 'font-semibold text-ink' : 'text-lilac/70'}`}><Ic size={18} />{tab === id && name}</span>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}