'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Disc3, Heart, Home, Image as Img, LayoutGrid, ListMusic, Loader2, LogOut, Move, Music, Pencil, Play, Plus, RotateCcw, Smile, Trash2, Upload, X } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { sb } from '../lib/supabase';
import { asset, coverSrc, HeartsRain, MiniPlayer, PlayerCard, Surprise, usePlayer, type ExtraTrack } from './extras';

type Photo = { id: string; path: string; kind: string; caption: string | null; author: string; created_at: string; url?: string };
type Mood = { id: string; emoji: string | null; body: string; author: string; created_at: string };
type Song = { id: string; url: string; title: string | null; note: string | null; author: string; resolvedUrl?: string };
type Playlist = { id: string; name: string; tracks: string[]; cover?: string };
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

async function prepareCover(f: File): Promise<Blob> {
  if (!f.size) throw new Error('empty');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    const { heicTo } = await import('heic-to');
    const jpg = await heicTo({ blob: f, type: 'image/jpeg', quality: 0.88 });
    bmp = await createImageBitmap(jpg);
  }
  const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.8));
  if (!out) throw new Error('canvas');
  return out;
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
  const [rainKey, setRainKey] = useState(0);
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
        <button className={btn + ' flex-1'} onClick={() => setRainKey((k) => k + 1)}>💗 Сердечки</button>
        <button className={btn + ' flex-1'} onClick={onSurprise}>💌 Сюрприз</button>
      </div>
      {rainKey > 0 && <HeartsRain key={rainKey} onDone={() => setRainKey(0)} />}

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

// ================= БОЛЬШОЙ ФОТОАЛЬБОМ (4 ИЛИ 6 ФОТО НА СТРАНИЦУ + СТИЛИ КАРТОЧЕК) =================
type PerPage = 4 | 6;
type FrameStyle = 'polaroid' | 'film' | 'vintage' | 'dark' | 'clean';

const FRAME_STYLES: { id: FrameStyle; label: string; badge: string }[] = [
  { id: 'polaroid', label: 'Полароид', badge: '🤍' },
  { id: 'film', label: 'Плёнка', badge: '🎞️' },
  { id: 'vintage', label: 'Винтаж', badge: '📜' },
  { id: 'dark', label: 'Тёмный', badge: '✨' },
  { id: 'clean', label: 'Без рамки', badge: '🖼️' },
];

type Lay = { x: number; y: number; w: number; h: number; r: number; z: number; f: 0 | 1; style?: FrameStyle; ord?: number };
type LP = Photo & { lay: Lay; idx: number; pg: number };
type AddSlot = { kind: 'add'; pg: number; slot: { x: number; y: number; w: number; h: number } };
type SurfaceEntry = LP | AddSlot;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rnd = (v: number) => Math.round(v * 10) / 10;
const PAGE_AR = 3 / 4;

function getPhotoStyle(l: Lay): FrameStyle {
  if (l.style) return l.style;
  return l.f === 0 ? 'clean' : 'polaroid';
}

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
      const style: FrameStyle | undefined =
        o.style === 'polaroid' || o.style === 'film' || o.style === 'vintage' || o.style === 'dark' || o.style === 'clean'
          ? o.style
          : undefined;
      return {
        x: +o.x || 0,
        y: +o.y || 0,
        w: +o.w || 40,
        h: +o.h || 30,
        r: +o.r || 0,
        z: +o.z || 0,
        f: style ? (style === 'clean' ? 0 : 1) : o.f === 0 ? 0 : 1,
        style,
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
    return { ...p, lay: { ...slot, r, z: slotIdx, f: 1, style: 'polaroid', ord: idx }, idx, pg };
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

function PhotoCardFrame({ p, style, on, children }: { p: LP; style: FrameStyle; on: boolean; children: ReactNode }) {
  const ring = on ? 'ring-2 ring-coral' : '';

  if (style === 'clean') {
    return (
      <div className={`flex h-full w-full flex-col overflow-hidden rounded-xl shadow-[0_12px_24px_rgba(0,0,0,0.28)] ${ring}`}>
        <span className="relative min-h-0 flex-1 overflow-hidden">{children}</span>
      </div>
    );
  }

  if (style === 'film') {
    return (
      <div className={`relative flex h-full w-full flex-col rounded-sm bg-[#16131D] p-[3%] shadow-[0_14px_26px_rgba(0,0,0,0.42)] ring-1 ring-white/15 ${ring}`}>
        <div className="flex min-h-0 flex-1 items-stretch gap-[2.5%]">
          {/* Левая перфорация плёнки */}
          <div className="flex w-[6%] flex-col justify-between py-[4%]">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="block h-[9%] w-full rounded-[1px] bg-[#F6EEE2]/80" />
            ))}
          </div>
          <span className="relative min-h-0 flex-1 overflow-hidden rounded-[2px] bg-black">{children}</span>
          {/* Правая перфорация плёнки */}
          <div className="flex w-[6%] flex-col justify-between py-[4%]">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="block h-[9%] w-full rounded-[1px] bg-[#F6EEE2]/80" />
            ))}
          </div>
        </div>
        <span className="pointer-events-none mt-[1.5%] block h-4 truncate text-center font-hand text-xs leading-4 text-[#FFD58A] sm:h-5 sm:text-base sm:leading-5">
          {p.caption || '35mm • мы'}
        </span>
      </div>
    );
  }

  if (style === 'vintage') {
    return (
      <>
        <div className={`flex h-full w-full flex-col rounded-[2px] border border-[#C8AE82] bg-[#F4E6C8] p-[3.8%] pb-[2.2%] shadow-[0_12px_24px_rgba(68,46,20,0.28)] ${ring}`}>
          <span className="relative min-h-0 flex-1 overflow-hidden border border-[#B99B6B]/70 sepia-[0.14]">
            {children}
          </span>
          <span className="pointer-events-none block h-4 truncate text-center font-hand text-xs leading-4 text-[#5A3E24] sm:h-6 sm:text-lg sm:leading-6">
            {p.caption || ''}
          </span>
        </div>
        <span className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 rotate-2 bg-[#D8B26E]/65" />
      </>
    );
  }

  if (style === 'dark') {
    return (
      <div className={`flex h-full w-full flex-col rounded-lg border border-gold/45 bg-gradient-to-b from-[#331F4E] to-[#1D122C] p-[3.5%] pb-[2%] shadow-[0_14px_28px_rgba(14,8,24,0.45)] ${ring}`}>
        <span className="relative min-h-0 flex-1 overflow-hidden rounded-[4px] ring-1 ring-gold/25">
          {children}
        </span>
        <span className="pointer-events-none block h-4 truncate text-center font-hand text-xs leading-4 text-gold sm:h-6 sm:text-lg sm:leading-6">
          {p.caption || ''}
        </span>
      </div>
    );
  }

  // Классический Полароид (polaroid)
  return (
    <>
      <div className={`flex h-full w-full flex-col bg-white p-[3.5%] pb-[2%] shadow-lg ${ring}`}>
        <span className="relative min-h-0 flex-1 overflow-hidden">{children}</span>
        <span className="pointer-events-none block h-4 truncate text-center font-hand text-xs leading-4 text-ink sm:h-6 sm:text-lg sm:leading-6">
          {p.caption || ''}
        </span>
      </div>
      <span className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-3 bg-coral/45" />
    </>
  );
}

function PageSurface({ entries, editing, sel, busy, defaultStyle, onSel, onOpen, onLay, onCommit, onUpload }: {
  entries: SurfaceEntry[]; editing: boolean; sel: string | null; busy: string; defaultStyle: FrameStyle;
  onSel: (id: string | null) => void; onOpen: (p: Photo) => void;
  onLay: (id: string, l: Lay) => void; onCommit: (id: string) => void;
  onUpload: (f: FileList | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const activeStyleMeta = FRAME_STYLES.find((s) => s.id === defaultStyle) || FRAME_STYLES[0];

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
        if ('slot' in item) {
          const s = item.slot;
          return (
            <label key="add-slot" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}
              style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, zIndex: 1 }}
              className="absolute grid cursor-pointer place-items-center rounded-xl border-2 border-dashed border-ink/25 bg-ink/[0.02] text-ink/60 transition hover:border-coral hover:bg-coral/5 hover:text-coral">
              <span className="grid justify-items-center gap-1 px-2 text-center">
                {busy ? <Loader2 className="animate-spin" size={26} /> : <Plus size={30} />}
                <span className="font-hand text-base leading-5 sm:text-2xl sm:leading-6">{busy || 'Добавить'}</span>
                {!busy && (
                  <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-medium text-ink/70 sm:text-xs">
                    {activeStyleMeta.badge} {activeStyleMeta.label}
                  </span>
                )}
              </span>
              <input type="file" multiple accept="image/*,video/*,.heic,.heif" hidden disabled={!!busy} onChange={(e) => { onUpload(e.target.files); e.target.value = ''; }} />
            </label>
          );
        }
        const p = item as LP;
        const l = p.lay, on = editing && sel === p.id;
        const frameStyle = getPhotoStyle(l);
        return (
          <div
            key={p.id}
            role={!editing ? 'button' : undefined}
            tabIndex={!editing ? 0 : undefined}
            onPointerDown={(e) => start(e, p, 'move')}
            onPointerMove={(e) => move(e, p)}
            onPointerUp={() => end(p)}
            onPointerCancel={() => end(p)}
            onClick={(e) => {
              if (editing) return;
              e.stopPropagation();
              onOpen(p);
            }}
            onKeyDown={(e) => {
              if (!editing && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onOpen(p);
              }
            }}
            className={`absolute select-none ${editing ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer transition-transform hover:scale-[1.02]'}`}
            style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, height: `${l.h}%`, transform: `rotate(${l.r}deg)`, zIndex: l.z + 2 + (on ? 1000 : 0), touchAction: editing ? 'none' : 'auto' }}
          >
            <PhotoCardFrame p={p} style={frameStyle} on={on}>
              <Media p={p} cls="pointer-events-none absolute inset-0 h-full w-full object-cover" preview />
              {p.kind === 'video' && (
                <span className="pointer-events-none absolute inset-0 grid place-items-center">
                  <span className="rounded-full bg-black/45 p-1.5 text-white"><Play size={14} className="fill-white" /></span>
                </span>
              )}
            </PhotoCardFrame>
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

// Обложка альбома
function CoverFront({ photos: _photos, onOpen }: { photos: Photo[]; onOpen: () => void }) {
  const rm = useReducedMotion();

  const stars = [
    { left: '14%', top: '16%', size: 14, delay: 0 },
    { left: '86%', top: '18%', size: 16, delay: 0.7 },
    { left: '12%', top: '52%', size: 11, delay: 1.2 },
    { left: '88%', top: '54%', size: 12, delay: 0.4 },
    { left: '20%', top: '82%', size: 15, delay: 0.9 },
    { left: '80%', top: '80%', size: 13, delay: 1.5 },
  ];

  return (
    <div
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen()}
      className="group relative grid h-full w-full cursor-pointer place-items-center overflow-hidden text-center select-none"
      style={{
        background:
          'radial-gradient(120% 90% at 50% 20%, rgba(255, 224, 158, 0.26) 0%, rgba(138, 36, 76, 0.95) 45%, rgba(56, 12, 34, 0.99) 82%, rgba(28, 5, 18, 1) 100%)',
      }}
      aria-label="Открыть книгу"
    >
      <motion.div
        aria-hidden
        animate={
          rm
            ? undefined
            : {
                scale: [1, 1.22, 1],
                opacity: [0.45, 0.8, 0.45],
                rotate: [0, 8, 0],
              }
        }
        transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute h-72 w-72 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(255,213,138,0.42) 0%, rgba(255,122,147,0.18) 55%, transparent 75%)',
        }}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-1/2 -top-1/2 h-[200%] w-[200%] -rotate-12 bg-gradient-to-r from-transparent via-gold/10 to-transparent opacity-0 transition-all duration-700 group-hover:translate-x-12 group-hover:opacity-100"
      />

      {!rm &&
        stars.map((st, i) => (
          <motion.span
            key={i}
            aria-hidden
            style={{ left: st.left, top: st.top }}
            className="pointer-events-none absolute text-gold"
            animate={{
              opacity: [0.2, 0.95, 0.2],
              scale: [0.75, 1.2, 0.75],
            }}
            transition={{
              duration: 2.8 + (i % 3) * 0.6,
              repeat: Infinity,
              delay: st.delay,
              ease: 'easeInOut',
            }}
          >
            <svg width={st.size} height={st.size} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
            </svg>
          </motion.span>
        ))}

      <div className="relative m-[4.5%] flex h-[91%] w-[91%] flex-col items-center justify-center rounded-2xl border border-gold/70 px-6 shadow-[inset_0_0_40px_rgba(255,213,138,0.16),0_0_25px_rgba(0,0,0,0.45)] transition-colors duration-300 group-hover:border-gold">
        <div className="pointer-events-none absolute inset-1.5 rounded-xl border border-gold/30" />

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute left-1.5 top-1.5 h-10 w-10 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute right-1.5 top-1.5 h-10 w-10 rotate-90 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute bottom-1.5 left-1.5 h-10 w-10 -rotate-90 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute bottom-1.5 right-1.5 h-10 w-10 rotate-180 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <div className="mb-3 flex items-center gap-3 text-gold/75">
          <span className="h-px w-10 bg-gradient-to-r from-transparent to-gold/70 sm:w-16" />
          <motion.div
            animate={rm ? undefined : { scale: [1, 1.2, 1] }}
            transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
            className="relative grid place-items-center"
          >
            <span aria-hidden className="absolute h-9 w-9 rounded-full bg-gold/25 blur-md" />
            <Heart className="relative fill-gold text-gold drop-shadow-[0_0_14px_rgba(255,213,138,0.85)]" size={34} />
          </motion.div>
          <span className="h-px w-10 bg-gradient-to-l from-transparent to-gold/70 sm:w-16" />
        </div>

        <h2
          className="bg-gradient-to-b from-[#FFF3C4] via-[#FFD58A] to-[#E3A857] bg-clip-text font-hand text-5xl leading-[3.7rem] text-transparent drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-[1.04] sm:text-7xl sm:leading-[4.9rem]"
        >
          Наша книга
        </h2>

        <div className="mt-4 flex flex-col items-center gap-2">
          <div className="flex items-center gap-3 text-gold/80">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-gold/60 sm:w-14" />
            <span className="text-[11px] font-medium tracking-[0.22em] uppercase sm:text-xs">
              нажми, чтобы открыть
            </span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-gold/60 sm:w-14" />
          </div>
        </div>
      </div>
    </div>
  );
}

const paper = (side: 'l' | 'r') => `linear-gradient(${side === 'r' ? 90 : 270}deg, #D8CAB4 0, #F6EEE2 7%, #F6EEE2 96%, #EADFCF 100%)`;
const coverBg = 'linear-gradient(135deg, #7A2748, #4A1530)';

type BookProps = {
  photos: Photo[]; count: number; N: number; g: number; setG: (n: number) => void; mobile: boolean; editing: boolean;
  surface: (pg: number) => ReactNode; sign: [string, string]; onSign: (i: 0 | 1, v: string) => void;
};

function Book({ photos, count, N, g, setG, mobile, editing, surface, sign, onSign }: BookProps) {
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

  const face = (side: 'l' | 'r', child: ReactNode, back: boolean, interactive: boolean, dark?: boolean) => (
    <div
      className={`absolute inset-0 overflow-hidden ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
      style={{
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        transform: back ? 'rotateY(180deg)' : undefined,
        background: dark ? coverBg : paper(side),
        borderRadius: side === 'r' ? '2px 14px 14px 2px' : '14px 2px 2px 14px',
      }}
    >
      {child}
    </div>
  );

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
              {g === 0 ? <CoverFront photos={photos} onOpen={() => go(1)} /> : g === last ? null : g === 1 ? <SignPage count={count} sign={sign} onSign={onSign} /> : surface(g - 2)}
            </motion.div>
          </AnimatePresence>
        </div>
        <Nav label={label} atStart={atStart} atEnd={atEnd} go={go} />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="mx-auto aspect-[3/2] w-full max-w-[1360px] drop-shadow-[0_32px_45px_rgba(0,0,0,.6)]" style={{ perspective: 2800 }}>
        <div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d', transition: 'transform .65s cubic-bezier(.45,.05,.25,1)', transform: `translateX(${cur === 0 ? '-25%' : '0'})` }}>
          {cur > 0 && cur < L - 1 && (
            <div className="pointer-events-none absolute inset-y-0 left-1/2 z-[1500] w-8 -translate-x-1/2 bg-gradient-to-r from-black/0 via-black/20 to-black/0" />
          )}
          {Array.from({ length: L }, (_, i) => {
            const turned = i < cur, k = i - 1;
            const isFrontVisible = !turned && i === cur;
            const isBackVisible = turned && i === cur - 1;
            const front = i === 0 ? <CoverFront photos={photos} onOpen={() => go(1)} /> : i === L - 1 ? <div className="h-full w-full" /> : surface(2 * k);
            const back = i === 0 ? <SignPage count={count} sign={sign} onSign={onSign} /> : i === L - 1 ? null : surface(2 * k + 1);
            return (
              <div
                key={i}
                className="pointer-events-none absolute right-0 top-0 h-full w-1/2"
                style={{
                  transformOrigin: 'left center',
                  transformStyle: 'preserve-3d',
                  transform: `rotateY(${turned ? -180 : 0}deg)`,
                  zIndex: isFrontVisible || isBackVisible ? 50 : turned ? i : L - i,
                  transition: 'transform .65s cubic-bezier(.45,.05,.25,1)',
                }}
              >
                {face('r', front, false, isFrontVisible, i === 0 || i === L - 1)}
                {face('l', back, true, isBackVisible, false)}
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
  const capRef = useRef<HTMLInputElement>(null);

  const flushCap = () => {
    const val = capRef.current?.value ?? '';
    if (val !== (p.caption || '')) onCap(p, val);
  };

  const handleClose = () => {
    flushCap();
    onClose();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  return (
    <div key={p.id} className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4 backdrop-blur-sm" onClick={handleClose}>
      <div className="grid max-h-full w-full max-w-3xl gap-3 overflow-auto rounded-3xl bg-plum p-4 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end">
          <button onClick={handleClose} aria-label="Закрыть" className="rounded-full p-1 text-lilac/70"><X size={20} /></button>
        </div>
        <Media p={p} cls="mx-auto max-h-[62vh] w-auto max-w-full rounded-xl object-contain" />
        <input
          ref={capRef}
          defaultValue={p.caption || ''}
          placeholder="подпись…"
          onBlur={flushCap}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              flushCap();
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
          className={inp + ' text-center font-hand text-2xl'}
        />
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
  const [defaultStyle, setDefaultStyle] = useState<FrameStyle>('polaroid');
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
  const totalSlots = laid.length + 1;
  const rawPages = Math.max(1, Math.ceil(totalSlots / per));
  const N = Math.max(2, Math.ceil(rawPages / 2) * 2);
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
      const lay: Lay = {
        x,
        y,
        w: rnd(w),
        h: rnd(h),
        r: defaultStyle === 'clean' ? 0 : [-2.5, 2, -1.5, 2.5, -2, 1.5][nextIdx % 6],
        z: nextIdx % per,
        f: defaultStyle === 'clean' ? 0 : 1,
        style: defaultStyle,
        ord: nextIdx,
      };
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
      <PageSurface
        entries={entries}
        editing={editing}
        sel={sel}
        busy={busy}
        defaultStyle={defaultStyle}
        onSel={setSel}
        onOpen={(p) => setOpen(p.id)}
        onLay={(id, l) => setLay(id, l)}
        onCommit={commit}
        onUpload={upload}
      />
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

        {/* Выбор стиля рамки для новых фото перед добавлением */}
        <div className="flex flex-wrap items-center gap-1 rounded-full bg-plum/80 p-1 ring-1 ring-white/15">
          <span className="px-2 text-xs text-lilac/70">Стиль новых:</span>
          {FRAME_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setDefaultStyle(st.id)}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                defaultStyle === st.id ? 'bg-coral text-ink font-semibold' : 'text-lilac/75 hover:text-lilac'
              }`}
            >
              <span>{st.badge}</span>
              <span>{st.label}</span>
            </button>
          ))}
        </div>

        <label className="ml-auto flex cursor-pointer items-center gap-1 rounded-full bg-coral px-4 py-2 font-semibold text-ink">
          {busy ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />}Фото
          <input type="file" multiple accept="image/*,video/*,.heic,.heif" hidden disabled={!!busy} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </label>
      </div>
      {busy && <p className="-mt-3 text-center text-xs text-lilac/60">{busy}</p>}

      {book
        ? <Book photos={photos} count={photos.length} N={N} g={g} setG={setG} mobile={mobile} editing={editing} surface={surface} sign={[cfg.sign1 || '', cfg.sign2 || '']} onSign={saveSign} />
        : photos.length === 0
          ? <p className="py-10 text-center font-hand text-3xl text-lilac/60">Здесь пока пусто. Добавьте первое фото ✨</p>
          : <div className="columns-2 gap-4 sm:columns-3">
              {[...laid].reverse().map((p) => {
                const st = getPhotoStyle(p.lay);
                const tableCardCls =
                  st === 'film'
                    ? 'bg-[#16131D] text-gold ring-1 ring-white/15'
                    : st === 'vintage'
                      ? 'bg-[#F4E6C8] text-[#5A3E24] border border-[#C8AE82]'
                      : st === 'dark'
                        ? 'bg-[#26183B] text-gold border border-gold/40'
                        : st === 'clean'
                          ? 'bg-transparent p-0 text-lilac'
                          : 'bg-[#FFF8F0] text-ink';
                return (
                  <button
                    key={p.id}
                    onClick={() => jump(p.idx)}
                    className={`mb-4 block w-full break-inside-avoid p-2 pb-3 text-left shadow-xl transition hover:rotate-0 ${tableCardCls}`}
                    style={{ transform: `rotate(${((p.idx * 7) % 5) - 2}deg)` }}
                  >
                    <Media key={p.id} p={p} cls="w-full rounded-sm" />
                    <p className="mt-2 min-h-[1.5rem] px-1 font-hand text-xl leading-6">{p.caption}</p>
                  </button>
                );
              })}
            </div>}

      {book && editing && (
        <div className={card + ' mx-auto w-full max-w-2xl grid gap-3 text-sm'}>
          {!selP ? <p className="text-center text-lilac/70">Нажми на фото на странице, чтобы двигать его, менять ширину и высоту (<span className="text-coral">⤡</span>), стиль рамки или поворачивать (<span className="text-gold">↻</span>).</p> : <>
            {/* Переключатель стиля рамки для выбранного фото */}
            <div className="grid gap-1.5">
              <span className="text-xs text-lilac/70">Стиль карточки</span>
              <div className="flex flex-wrap gap-1.5">
                {FRAME_STYLES.map((st) => {
                  const active = getPhotoStyle(selP.lay) === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => patch(selP, { style: st.id, f: st.id === 'clean' ? 0 : 1 })}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
                        active ? 'bg-gold text-ink font-semibold ring-gold' : 'bg-ink/50 text-lilac/80 ring-white/15 hover:ring-gold/50'
                      }`}
                    >
                      <span>{st.badge}</span>
                      <span>{st.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="grid gap-1">Ширина<input type="range" min={12} max={100} step={0.5} value={selP.lay.w} onChange={(e) => patch(selP, { w: +e.target.value })} className="w-full accent-[#FF7A93]" /></label>
            <label className="grid gap-1">Высота<input type="range" min={10} max={100} step={0.5} value={selP.lay.h} onChange={(e) => patch(selP, { h: +e.target.value })} className="w-full accent-[#FF7A93]" /></label>
            <label className="grid gap-1">Поворот<input type="range" min={-180} max={180} step={1} value={selP.lay.r} onChange={(e) => patch(selP, { r: +e.target.value })} className="w-full accent-[#FFD58A]" /></label>
            <input key={selP.id} defaultValue={selP.caption || ''} placeholder="подпись…" onBlur={(e) => e.target.value !== (selP.caption || '') && caption(selP, e.target.value)} className={inp + ' text-center font-hand text-xl'} />
            <div className="flex flex-wrap gap-2">
              <button className={chip} onClick={() => toFront(selP)}>⬆ Наверх</button>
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

const EMOJI = ['❤️', '🥰', '😘', '🥺', '🤗', '😴', '😢', '🔥', '💭'];
const QUICK_TAGS = ['Скучаю 🥺', 'Обнимаю 🤗', 'Думаю о тебе 💭', 'Хорошего дня ✨', 'Устал(а) 😴', 'Люблю ❤️'];

function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startMsg) / 86400000);
  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

function MoodTab({ me }: { me: string }) {
  const [moods, reload] = useLive<Mood[]>('moods', async () => {
    const { data } = await sb.from('moods').select('*').order('created_at', { ascending: false }).limit(100);
    return (data || []) as Mood[];
  }, []);

  const [emoji, setEmoji] = useState('🥰');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [lovedIds, setLovedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('mood-loved') || '[]');
      if (Array.isArray(saved)) setLovedIds(saved);
    } catch {}
  }, []);

  const toggleLove = (id: string) => {
    setLovedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem('mood-loved', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const applyTag = (tag: string) => {
    setBody((prev) => {
      const clean = prev.trim();
      if (!clean) return tag;
      if (clean.includes(tag)) return clean;
      return `${clean} · ${tag}`;
    });
  };

  const send = async () => {
    const txt = body.trim();
    if (!txt || sending) return;
    setSending(true);
    const { error } = await sb.from('moods').insert({ emoji, body: txt });
    setSending(false);
    if (error) { alert('Не отправилось: ' + error.message); return; }
    setBody('');
    reload();
  };

  const removeMood = async (id: string) => {
    if (!confirm('Удалить эту запись?')) return;
    const { error } = await sb.from('moods').delete().eq('id', id);
    if (error) { alert('Не удалилось: ' + error.message); return; }
    reload();
  };

  const latestMine = moods.find((m) => m.author === me);
  const latestPartner = moods.find((m) => m.author !== me);

  return (
    <div className="grid gap-4">
      {(latestMine || latestPartner) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {latestPartner && (
            <div className="rounded-3xl bg-plum/60 p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-lilac/60">
                <span>Сейчас у партнёра ♥</span>
                <span>{new Date(latestPartner.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-3xl">{latestPartner.emoji || '💭'}</span>
                <p className="line-clamp-2 text-sm text-lilac">{latestPartner.body}</p>
              </div>
            </div>
          )}
          {latestMine && (
            <div className="rounded-3xl bg-plum/60 p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-lilac/60">
                <span>Сейчас у тебя</span>
                <span>{new Date(latestMine.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-3xl">{latestMine.emoji || '💭'}</span>
                <p className="line-clamp-2 text-sm text-lilac">{latestMine.body}</p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className={card + ' grid gap-3'}>
        <div className="flex flex-wrap gap-2">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              className={`rounded-full px-3 py-1 text-3xl transition ${emoji === e ? 'scale-110 bg-lilac/20 ring-2 ring-coral' : 'opacity-70 hover:opacity-100'}`}
            >
              {e}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => applyTag(tag)}
              className="rounded-full bg-ink/50 px-3 py-1 text-xs text-lilac/80 ring-1 ring-white/10 transition hover:bg-ink/80 hover:text-lilac"
            >
              + {tag}
            </button>
          ))}
        </div>

        <textarea
          className={inp}
          rows={3}
          placeholder="Что ты сейчас чувствуешь?"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className={btn} onClick={send} disabled={!body.trim() || sending}>
          {sending ? 'Отправляю…' : 'Отправить'}
        </button>
      </div>

      {moods.map((m, i) => {
        const mine = m.author === me;
        const prevDay = i > 0 ? dayLabel(moods[i - 1].created_at) : null;
        const curDay = dayLabel(m.created_at);
        const showDay = curDay !== prevDay;
        const loved = lovedIds.includes(m.id);

        return (
          <div key={m.id} className="grid gap-2">
            {showDay && (
              <div className="my-1 flex items-center gap-3 text-xs text-lilac/45">
                <span className="h-px flex-1 bg-white/10" />
                <span>{curDay}</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>
            )}
            <div className={`group flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <span className="text-4xl select-none">{m.emoji}</span>
              <div className={`relative max-w-[80%] rounded-3xl px-4 py-3 ${mine ? 'rounded-br-md bg-coral/90 text-ink' : 'rounded-bl-md bg-plum ring-1 ring-white/10'}`}>
                <p className="whitespace-pre-wrap">{m.body}</p>
                <div className={`mt-1.5 flex items-center justify-between gap-3 text-[11px] ${mine ? 'text-ink/65' : 'text-lilac/50'}`}>
                  <span>{new Date(m.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleLove(m.id)}
                      aria-label="Отметить сердечком"
                      className={`transition active:scale-125 ${loved ? 'scale-110 text-red-500' : 'opacity-65 hover:opacity-100'}`}
                    >
                      {loved ? '❤️' : '🤍'}
                    </button>
                    {mine && (
                      <button
                        type="button"
                        onClick={() => removeMood(m.id)}
                        aria-label="Удалить"
                        className="opacity-65 transition hover:opacity-100"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ================= МУЗЫКА: ЕДИНАЯ ПЛАСТИНКА + КАСТОМНЫЕ ОБЛОЖКИ ПЛЕЙЛИСТОВ =================
function sourceBadge(u: string) {
  if (/(?:v=|youtu\.be\/|shorts\/)[\w-]{11}/.test(u)) return 'YouTube';
  if (/spotify\.com/i.test(u)) return 'Spotify';
  if (/music\.yandex/i.test(u)) return 'Яндекс';
  if (/music\.apple/i.test(u)) return 'Apple Music';
  if (/soundcloud\.com/i.test(u)) return 'SoundCloud';
  if (/vk\.com|vk\.ru/i.test(u)) return 'VK';
  if (u.startsWith('storage:') || /\.(mp3|m4a|aac|ogg|wav|flac|opus)(\?|$)/i.test(u)) return 'Аудио';
  return 'Ссылка';
}

function MusicTab({ me, pl, songs, reloadSongs }: {
  me: string;
  pl: ReturnType<typeof usePlayer>;
  songs: Song[];
  reloadSongs: () => void;
}) {
  const [cfg, reloadCfg] = useLive('settings', async () => {
    const { data } = await sb.from('settings').select('*');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);

  const [sub, setSub] = useState<'all' | 'playlists'>('all');
  const [adding, setAdding] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [upBusy, setUpBusy] = useState(false);

  const [openPlId, setOpenPlId] = useState<string | null>(null);
  const [editingPl, setEditingPl] = useState<Playlist | null>(null);
  const [plName, setPlName] = useState('');
  const [plCover, setPlCover] = useState('');
  const [plTracks, setPlTracks] = useState<string[]>([]);
  const [trackQuery, setTrackQuery] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});

  const [confirmDelPl, setConfirmDelPl] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const openedRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  };

  const playlists = useMemo<Playlist[]>(() => {
    try {
      const arr = JSON.parse(cfg.playlists || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }, [cfg.playlists]);

  // Динамически подписываем storage:-обложки плейлистов, чтобы ссылки не протухали
  useEffect(() => {
    const paths = playlists
      .map((p) => p.cover)
      .filter((c): c is string => !!c && c.startsWith('storage:'))
      .map((c) => c.slice(8));
    if (plCover.startsWith('storage:')) paths.push(plCover.slice(8));

    const unique = Array.from(new Set(paths));
    const need = unique.filter((p) => !urlCache.has(p));

    const syncMap = () => {
      const next: Record<string, string> = {};
      unique.forEach((p) => {
        const u = urlCache.get(p);
        if (u) next[`storage:${p}`] = u;
      });
      setCoverUrls(next);
    };

    if (!need.length) {
      syncMap();
      return;
    }

    sb.storage
      .from('album')
      .createSignedUrls(need, 86400)
      .then(({ data }) => {
        (data || []).forEach((x) => {
          if (x.path && x.signedUrl) urlCache.set(x.path, x.signedUrl);
        });
        syncMap();
      });
  }, [playlists, plCover]);

  const resolveCover = (raw?: string) => {
    if (!raw) return undefined;
    if (raw.startsWith('storage:')) return coverUrls[raw];
    return coverSrc(raw);
  };

  const toggleOpenPlaylist = (id: string) => {
    setConfirmDelPl(null);
    setOpenPlId((prev) => {
      const next = prev === id ? null : id;
      if (next) {
        requestAnimationFrame(() => {
          openedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      return next;
    });
  };

  const savePlaylists = async (next: Playlist[]) => {
    const { error } = await sb.from('settings').upsert({ key: 'playlists', value: JSON.stringify(next) });
    if (error) {
      showToast('Не сохранилось: ' + error.message);
      return;
    }
    reloadCfg();
  };

  const add = async () => {
    const cleanUrl = url.trim();
    if (!cleanUrl || addBusy) return;
    setAddBusy(true);
    const { error } = await sb.from('songs').insert({
      url: cleanUrl,
      title: title.trim() || null,
      note: note.trim() || null,
    });
    setAddBusy(false);
    if (error) {
      showToast('Не добавилось: ' + error.message);
      return;
    }
    setUrl('');
    setTitle('');
    setNote('');
    setAdding(false);
    reloadSongs();
  };

  const uploadAudio = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (f.size > 35 * 1024 * 1024) {
      showToast('Файл больше 35 МБ — лучше добавить ссылкой');
      return;
    }
    setUpBusy(true);
    const ext = (f.name.split('.').pop() || 'mp3').toLowerCase();
    const path = `${me}/audio/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from('album').upload(path, f, { contentType: f.type || 'audio/mpeg' });
    if (up.error) {
      showToast('Не загрузилось: ' + up.error.message);
      setUpBusy(false);
      return;
    }
    const cleanName = f.name.replace(/\.[^.]+$/, '');
    await sb.from('songs').insert({
      url: `storage:${path}`,
      title: title.trim() || cleanName,
      note: note.trim() || null,
    });
    setUrl('');
    setTitle('');
    setNote('');
    setUpBusy(false);
    setAdding(false);
    reloadSongs();
  };

  const uploadPlaylistCover = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setCoverBusy(true);
    try {
      const blob = await prepareCover(f);
      const path = `${me}/covers/${crypto.randomUUID()}.jpg`;
      const up = await sb.storage.from('album').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) {
        showToast('Не загрузилась обложка: ' + up.error.message);
      } else {
        if (plCover.startsWith('storage:')) {
          sb.storage.from('album').remove([plCover.slice(8)]).catch(() => {});
        }
        const { data: signed } = await sb.storage.from('album').createSignedUrl(path, 86400);
        if (signed?.signedUrl) urlCache.set(path, signed.signedUrl);
        setPlCover(`storage:${path}`);
      }
    } catch {
      showToast('Не удалось обработать обложку');
    }
    setCoverBusy(false);
  };

  const removeById = async (trackId: string) => {
    if (!trackId.startsWith('db:')) return;
    const dbId = trackId.slice(3);
    const s = songs.find((x) => x.id === dbId);
    if (!s) return;
    if (pl.track?.id === trackId) pl.clear();
    if (s.url.startsWith('storage:')) {
      await sb.storage.from('album').remove([s.url.slice(8)]);
    }
    await sb.from('songs').delete().eq('id', dbId);
    reloadSongs();
  };

  const startNewPlaylist = () => {
    setEditingPl({ id: crypto.randomUUID(), name: '', tracks: [], cover: '' });
    setPlName('');
    setPlCover('');
    setPlTracks([]);
    setTrackQuery('');
    setConfirmDelPl(null);
  };

  const startEditPlaylist = (p: Playlist) => {
    setEditingPl(p);
    setPlName(p.name);
    setPlCover(p.cover || '');
    setPlTracks(p.tracks);
    setTrackQuery('');
    setConfirmDelPl(null);
  };

  const toggleTrack = (uid: string) => {
    setPlTracks((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const commitPlaylist = async () => {
    if (!editingPl) return;
    const name = plName.trim() || 'Наш плейлист';
    const nextItem: Playlist = {
      id: editingPl.id,
      name,
      tracks: plTracks,
      cover: plCover.trim() || undefined,
    };
    const exists = playlists.some((x) => x.id === editingPl.id);
    const next = exists ? playlists.map((x) => (x.id === editingPl.id ? nextItem : x)) : [nextItem, ...playlists];
    await savePlaylists(next);
    setOpenPlId(nextItem.id);
    setEditingPl(null);
  };

  const deletePlaylist = async (p: Playlist) => {
    if (p.cover?.startsWith('storage:')) {
      sb.storage.from('album').remove([p.cover.slice(8)]).catch(() => {});
    }
    await savePlaylists(playlists.filter((x) => x.id !== p.id));
    if (openPlId === p.id) setOpenPlId(null);
    setConfirmDelPl(null);
  };

  const playPlaylist = (p: Playlist) => {
    const firstValid = p.tracks.find((uid) => pl.tracks.some((t) => t.id === uid));
    if (!firstValid) {
      showToast('В плейлисте пока нет доступных треков');
      return;
    }
    pl.playById(firstValid);
  };

  const openedPlaylist = playlists.find((x) => x.id === openPlId);

  const filteredTracks = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    if (!q) return pl.tracks;
    return pl.tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.note && t.note.toLowerCase().includes(q)) ||
        (t.badge && t.badge.toLowerCase().includes(q))
    );
  }, [pl.tracks, trackQuery]);

  const playlistsBlock = (
    <motion.section
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="grid gap-4 pt-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="font-hand text-3xl text-lilac/85">Плейлисты</h2>
          {playlists.length > 0 && (
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs tabular-nums text-lilac/70">
              {playlists.length}
            </span>
          )}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={startNewPlaylist}
          className="flex items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-xs font-semibold text-ink shadow-md shadow-gold/15 transition"
        >
          <Plus size={15} />
          <span>Новый плейлист</span>
        </motion.button>
      </div>

      {/* Редактор / создание плейлиста */}
      <AnimatePresence>
        {editingPl && (
          <motion.div
            key="playlist-editor"
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.985 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={card + ' grid gap-3.5 ring-1 ring-gold/35'}
          >
            <div className="flex items-center justify-between">
              <span className="font-hand text-3xl text-gold">
                {playlists.some((x) => x.id === editingPl.id) ? 'Настроить плейлист' : 'Новый плейлист'}
              </span>
              <button type="button" onClick={() => setEditingPl(null)} className="rounded-full p-1 text-lilac/60 hover:text-lilac">
                <X size={18} />
              </button>
            </div>

            <input
              className={inp}
              placeholder="Название (например: Вечер вдвоём)"
              value={plName}
              onChange={(e) => setPlName(e.target.value)}
            />

            {/* Обложка */}
            <div className="flex items-center gap-3 rounded-2xl bg-ink/45 p-3 ring-1 ring-white/10">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-plum ring-1 ring-white/15">
                {resolveCover(plCover) ? (
                  <img src={resolveCover(plCover)} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ListMusic size={24} className="text-gold/70" />
                )}
              </div>
              <div className="grid flex-1 gap-2">
                <div className="flex flex-wrap gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-plum px-3 py-1.5 text-xs font-medium text-lilac ring-1 ring-white/15 transition hover:ring-coral">
                    {coverBusy ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}
                    <span>{coverBusy ? 'Сжимаю…' : 'Загрузить фото'}</span>
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      hidden
                      disabled={coverBusy}
                      onChange={(e) => {
                        uploadPlaylistCover(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {plCover && (
                    <button
                      type="button"
                      onClick={() => setPlCover('')}
                      className="rounded-xl px-2.5 py-1.5 text-xs text-coral ring-1 ring-white/15 hover:bg-coral/10"
                    >
                      Убрать
                    </button>
                  )}
                </div>
                <input
                  className={inp + ' !rounded-xl !px-3 !py-1.5 text-xs'}
                  placeholder="Или ссылка на картинку (https://...)"
                  value={plCover.startsWith('storage:') ? '' : plCover}
                  onChange={(e) => setPlCover(e.target.value)}
                />
              </div>
            </div>

            {/* Выбор треков в плейлист */}
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-lilac/75">
                  Треки в плейлисте: <strong className="text-gold">{plTracks.length}</strong>
                </span>
                {pl.tracks.length > 6 && (
                  <input
                    className="w-44 rounded-full bg-ink/60 px-3 py-1 text-xs text-lilac ring-1 ring-white/15 outline-none placeholder:text-lilac/40 focus:ring-coral"
                    placeholder="Поиск трека…"
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                  />
                )}
              </div>

              <div className="grid max-h-64 gap-1.5 overflow-y-auto pr-1">
                {filteredTracks.map((item) => {
                  const checked = plTracks.includes(item.id);
                  const src = coverSrc(item.cover);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleTrack(item.id)}
                      className={`flex items-center gap-3 rounded-2xl p-2 text-left transition ${
                        checked ? 'bg-coral/20 ring-1 ring-coral' : 'bg-ink/40 hover:bg-ink/65'
                      }`}
                    >
                      <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-plum">
                        {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <Music size={15} className="text-gold" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-lilac">{item.title}</p>
                        <p className="truncate text-xs text-lilac/50">{item.note || item.badge || 'В списке'}</p>
                      </div>
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full transition ${
                          checked ? 'bg-coral text-ink' : 'ring-1 ring-white/25'
                        }`}
                      >
                        {checked && <Check size={14} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button className={btn} onClick={commitPlaylist} disabled={coverBusy}>
              Сохранить плейлист
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Плавное раскрытие выбранного плейлиста */}
      <AnimatePresence mode="wait">
        {openedPlaylist && !editingPl && (
          <motion.div
            ref={openedRef}
            key={openedPlaylist.id}
            layout
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.9 }}
            className={card + ' grid gap-3.5 ring-1 ring-gold/30 shadow-xl shadow-black/30'}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                {resolveCover(openedPlaylist.cover) ? (
                  <motion.img
                    initial={{ scale: 0.9, opacity: 0.6 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    src={resolveCover(openedPlaylist.cover)}
                    alt={openedPlaylist.name}
                    className="h-16 w-16 shrink-0 rounded-2xl object-cover shadow-md ring-1 ring-white/15"
                  />
                ) : (
                  <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-ink/60 text-gold ring-1 ring-white/10">
                    <ListMusic size={26} />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="truncate font-hand text-4xl text-gold">{openedPlaylist.name}</h3>
                  <p className="text-xs text-lilac/60">
                    {openedPlaylist.tracks.length} {plural(openedPlaylist.tracks.length, ['трек', 'трека', 'треков'])}
                  </p>
                  {openedPlaylist.tracks.length > 0 && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => playPlaylist(openedPlaylist)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-coral px-3.5 py-1 text-xs font-semibold text-ink transition"
                    >
                      <Play size={12} className="fill-ink" />
                      <span>Включить</span>
                    </motion.button>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 self-start">
                <button
                  type="button"
                  onClick={() => startEditPlaylist(openedPlaylist)}
                  className="rounded-full p-2 text-lilac/80 ring-1 ring-white/15 transition hover:bg-white/5 hover:text-lilac"
                  title="Редактировать"
                >
                  <Pencil size={15} />
                </button>
                {confirmDelPl === openedPlaylist.id ? (
                  <div className="flex items-center gap-1 rounded-full bg-ink/80 px-2 py-1 ring-1 ring-coral/50">
                    <button
                      type="button"
                      onClick={() => deletePlaylist(openedPlaylist)}
                      className="px-1.5 text-xs font-semibold text-coral"
                    >
                      Удалить
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelPl(null)}
                      className="px-1 text-xs text-lilac/60"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelPl(openedPlaylist.id)}
                    className="rounded-full p-2 text-coral/85 ring-1 ring-white/15 transition hover:bg-coral/10"
                    title="Удалить плейлист"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpenPlId(null);
                    setConfirmDelPl(null);
                  }}
                  className="rounded-full p-2 text-lilac/60 ring-1 ring-white/15 transition hover:bg-white/5 hover:text-lilac"
                  aria-label="Свернуть"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {openedPlaylist.tracks.length === 0 ? (
              <p className="py-4 text-center text-sm text-lilac/60">
                Плейлист пуст — нажми на карандаш, чтобы выбрать треки.
              </p>
            ) : (
              <div className="grid gap-1.5">
                {openedPlaylist.tracks.map((uid, idx) => {
                  const info = pl.tracks.find((c) => c.id === uid);
                  if (!info) return null;
                  const src = coverSrc(info.cover);
                  const isCurrent = pl.track?.id === uid;
                  return (
                    <motion.button
                      key={uid}
                      type="button"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.24), ease: 'easeOut' }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => pl.playById(uid)}
                      className={`group flex items-center gap-3 rounded-2xl p-2.5 text-left transition ${
                        isCurrent ? 'bg-coral/20 ring-1 ring-coral/60' : 'bg-ink/45 hover:bg-ink/75'
                      }`}
                    >
                      <span className="w-4 text-center text-xs tabular-nums text-lilac/45">
                        {isCurrent ? '♪' : idx + 1}
                      </span>
                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-plum">
                        {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <Disc3 size={17} className="text-gold" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm font-semibold ${isCurrent ? 'text-gold' : 'text-lilac'}`}>
                          {info.title}
                        </p>
                        <p className="truncate text-xs text-lilac/55">{info.note || info.badge || 'В списке'}</p>
                      </div>
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${
                          isCurrent
                            ? 'bg-gold text-ink'
                            : 'bg-coral/90 text-ink opacity-85 group-hover:scale-105 group-hover:opacity-100'
                        }`}
                      >
                        <Play size={13} className="fill-ink" />
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Сетка карточек плейлистов */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {playlists.map((p, idx) => {
          const customImg = resolveCover(p.cover);
          const thumbs = p.tracks
            .map((uid) => pl.tracks.find((c) => c.id === uid)?.cover)
            .filter(Boolean)
            .slice(0, 4) as string[];
          const isSelected = openPlId === p.id;
          return (
            <motion.div
              key={p.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.2) }}
              whileTap={{ scale: 0.98 }}
              onClick={() => toggleOpenPlaylist(p.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggleOpenPlaylist(p.id)}
              className={`group relative cursor-pointer rounded-3xl bg-plum/70 p-3 text-left ring-1 transition duration-200 hover:-translate-y-0.5 hover:bg-plum/90 ${
                isSelected ? 'ring-2 ring-gold shadow-lg shadow-gold/10' : 'ring-white/10'
              }`}
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-ink/60">
                {customImg ? (
                  <img
                    src={customImg}
                    alt={p.name}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : thumbs.length === 0 ? (
                  <div className="grid h-full w-full place-items-center text-gold/65">
                    <ListMusic size={34} />
                  </div>
                ) : (
                  <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-1 p-1">
                    {Array.from({ length: 4 }, (_, i) => {
                      const c = thumbs[i];
                      const src = coverSrc(c);
                      return src ? (
                        <img key={i} src={src} alt="" className="h-full w-full rounded-lg object-cover" />
                      ) : (
                        <div key={i} className="rounded-lg bg-plum/60" />
                      );
                    })}
                  </div>
                )}

                {p.tracks.length > 0 && (
                  <button
                    type="button"
                    aria-label={`Включить ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenPlId(p.id);
                      playPlaylist(p);
                    }}
                    className="absolute bottom-2.5 right-2.5 grid h-10 w-10 translate-y-1 place-items-center rounded-full bg-coral text-ink opacity-0 shadow-lg transition duration-200 hover:scale-105 group-hover:translate-y-0 group-hover:opacity-100"
                  >
                    <Play size={16} className="fill-ink" />
                  </button>
                )}
              </div>

              <p className="mt-2.5 truncate font-hand text-xl text-lilac">{p.name}</p>
              <p className="text-xs text-lilac/55">
                {p.tracks.length} {plural(p.tracks.length, ['трек', 'трека', 'треков'])}
              </p>
            </motion.div>
          );
        })}

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={startNewPlaylist}
          className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-white/20 bg-plum/30 p-4 text-center text-lilac/65 transition hover:border-gold/60 hover:bg-plum/50 hover:text-gold"
        >
          <span className="grid h-11 w-11 place-items-center rounded-full bg-white/5 ring-1 ring-white/10">
            <Plus size={20} />
          </span>
          <span className="text-xs font-medium">Создать плейлист</span>
        </motion.button>
      </div>
    </motion.section>
  );

  return (
    <div className="grid gap-5">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-2xl bg-plum px-4 py-2.5 text-center text-xs font-medium text-gold ring-1 ring-gold/30"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Верхняя панель переключения */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="flex rounded-full bg-plum/70 p-1 ring-1 ring-white/10">
          <button
            type="button"
            onClick={() => setSub('all')}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 transition ${
              sub === 'all' ? 'bg-lilac font-semibold text-ink shadow-sm' : 'text-lilac/75 hover:text-lilac'
            }`}
          >
            <Music size={15} />
            <span>Все треки</span>
          </button>
          <button
            type="button"
            onClick={() => setSub('playlists')}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 transition ${
              sub === 'playlists' ? 'bg-lilac font-semibold text-ink shadow-sm' : 'text-lilac/75 hover:text-lilac'
            }`}
          >
            <ListMusic size={15} />
            <span>Плейлисты{playlists.length > 0 ? ` (${playlists.length})` : ''}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className={`ml-auto flex items-center gap-1.5 rounded-full px-4 py-2 font-semibold transition active:scale-95 ${
            adding ? 'bg-plum text-lilac ring-1 ring-white/20' : 'bg-coral text-ink shadow-md shadow-coral/20'
          }`}
        >
          {adding ? <X size={16} /> : <Plus size={16} />}
          <span>{adding ? 'Закрыть' : 'Добавить трек'}</span>
        </button>
      </div>

      {/* Форма добавления трека */}
      <AnimatePresence>
        {adding && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className={card + ' grid gap-3'}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-hand text-3xl text-gold">Добавить в общий список</p>
                  <p className="text-xs text-lilac/55">Ссылки не занимают место в хранилище</p>
                </div>
                <button type="button" onClick={() => setAdding(false)} aria-label="Закрыть" className="rounded-full p-1 text-lilac/60 hover:text-lilac">
                  <X size={18} />
                </button>
              </div>
              <input
                className={inp}
                placeholder="Ссылка (YouTube, Spotify, Яндекс Музыка...)"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  className={inp}
                  placeholder="Название трека"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <input
                  className={inp}
                  placeholder="Заметка (например: наша песня)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button className={btn + ' flex-1'} onClick={add} disabled={!url.trim() || upBusy || addBusy}>
                  {addBusy ? 'Добавляю…' : 'Добавить по ссылке'}
                </button>
                <label
                  title="Загрузить аудиофайл (если нет ссылки)"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-ink/55 px-4 py-3 text-xs font-medium text-lilac/80 ring-1 ring-white/10 transition hover:text-lilac hover:ring-coral/60"
                >
                  {upBusy ? <Loader2 className="animate-spin" size={15} /> : <Upload size={15} />}
                  <span>{upBusy ? 'Загружаю…' : 'Файл MP3'}</span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.m4a,.wav,.ogg"
                    hidden
                    disabled={upBusy}
                    onChange={(e) => {
                      uploadAudio(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Плавный переход между «Все треки» и «Плейлисты» */}
      <AnimatePresence mode="wait">
        {sub === 'all' ? (
          <motion.div
            key="view-all"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="grid gap-5"
          >
            <PlayerCard pl={pl} onRemove={removeById} />
            {playlistsBlock}
          </motion.div>
        ) : (
          <motion.div
            key="view-playlists"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="grid gap-5"
          >
            <div className="[&>div>div:last-child]:hidden">
              <PlayerCard pl={pl} onRemove={removeById} />
            </div>
            {playlistsBlock}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  const [s, setS] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [surpriseKey, setSurpriseKey] = useState(0);

  const [songs, reloadSongs] = useLive<Song[]>('songs', async () => {
    const { data } = await sb.from('songs').select('*').order('created_at', { ascending: true });
    const rows = (data || []) as Song[];
    const paths = rows.filter((r) => r.url.startsWith('storage:')).map((r) => r.url.slice(8));
    const need = paths.filter((p) => !urlCache.has(p));
    if (need.length) {
      const { data: signed } = await sb.storage.from('album').createSignedUrls(need, 86400);
      (signed || []).forEach((x) => { if (x.path && x.signedUrl) urlCache.set(x.path, x.signedUrl); });
    }
    rows.forEach((r) => {
      r.resolvedUrl = r.url.startsWith('storage:') ? urlCache.get(r.url.slice(8)) : r.url;
    });
    return rows;
  }, []);

  const extraTracks = useMemo<ExtraTrack[]>(
    () =>
      songs.map((song) => ({
        id: `db:${song.id}`,
        title: song.title || song.url,
        src: song.resolvedUrl || song.url,
        note: song.note,
        badge: sourceBadge(song.url),
        removable: true,
      })),
    [songs]
  );

  const pl = usePlayer(extraTracks, tab === 'music');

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
        {tab === 'home' && <HomeTab onSurprise={() => setSurpriseKey((k) => k + 1)} />}
        {tab === 'album' && <AlbumTab me={s.user.id} />}
        {tab === 'mood' && <MoodTab me={s.user.id} />}
        {tab === 'music' && <MusicTab me={s.user.id} pl={pl} songs={songs} reloadSongs={reloadSongs} />}
      </main>
      {pl.audio}
      {tab !== 'music' && <MiniPlayer pl={pl} />}
      {surpriseKey > 0 && <Surprise key={surpriseKey} pl={pl} onClose={() => setSurpriseKey(0)} />}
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