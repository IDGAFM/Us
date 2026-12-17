'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useLive } from '../shared/hooks';
import type { Tab } from '../shared/types';
import { plural } from '../shared/ui';

/* Лента «Что нового»: только действия партнёра. Данные берём из уже существующих таблиц,
   новых запросов к тяжёлым данным нет: по 20–40 последних строк только с нужными полями. */

type Kind = 'photos' | 'moods' | 'songs' | 'letters' | 'vibe';
type Row = { id: string; author: string; created_at: string };
type PhotoRow = Row & { kind: string | null };
type MoodRow = Row & { emoji: string | null; body: string | null };
type SongRow = Row & { title: string | null };
type Ev = { id: string; kind: Kind; at: number; emoji: string; text: string; tab: Tab; anchor?: string };

const SEEN_KEY = 'us_feed_seen_v1';
const KINDS: Kind[] = ['photos', 'moods', 'songs', 'letters', 'vibe'];
const WINDOW_MS = 14 * 24 * 3600 * 1000;

function loadSeen(): Record<Kind, number> {
  const fallback = Date.now() - 36 * 3600 * 1000; // в первый раз показываем последние сутки-полтора
  const out = Object.fromEntries(KINDS.map((k) => [k, fallback])) as Record<Kind, number>;
  try {
    const o = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') as Partial<Record<Kind, number>>;
    KINDS.forEach((k) => {
      if (typeof o[k] === 'number') out[k] = o[k] as number;
    });
  } catch {}
  return out;
}

export function ago(ts: number, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - ts) / 60000));
  if (m < 1) return 'только что';
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ${plural(h, ['час', 'часа', 'часов'])} назад`;
  const d = Math.floor(h / 24);
  return `${d} ${plural(d, ['день', 'дня', 'дней'])} назад`;
}

const short = (s: string, n = 42) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

export function WhatsNew({
  me,
  cfg,
  onOpen,
}: {
  me: string;
  cfg: Record<string, string>;
  onOpen: (tab: Tab) => void;
}) {
  const [seen, setSeen] = useState<Record<Kind, number> | null>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setSeen(loadSeen()), []);

  const [photos] = useLive<PhotoRow[]>('photos', async () => {
    const { data } = await sb.from('photos').select('id,author,kind,created_at').order('created_at', { ascending: false }).limit(40);
    return (data || []) as PhotoRow[];
  }, []);
  const [moods] = useLive<MoodRow[]>('moods', async () => {
    const { data } = await sb.from('moods').select('id,author,emoji,body,created_at').order('created_at', { ascending: false }).limit(20);
    return (data || []) as MoodRow[];
  }, []);
  const [songs] = useLive<SongRow[]>('songs', async () => {
    const { data } = await sb.from('songs').select('id,author,title,created_at').order('created_at', { ascending: false }).limit(20);
    return (data || []) as SongRow[];
  }, []);

  const events = useMemo<Ev[]>(() => {
    if (!seen) return [];
    const now = Date.now();
    const fresh = (iso: string | undefined, kind: Kind) => {
      const t = iso ? Date.parse(iso) : NaN;
      return Number.isFinite(t) && t > seen[kind] && now - t < WINDOW_MS ? t : null;
    };
    const out: Ev[] = [];

    // фото и видео партнёра: одна строка на каждый день
    const byDay = new Map<string, { n: number; v: number; at: number }>();
    for (const p of photos) {
      if (!p.author || p.author === me) continue;
      const t = fresh(p.created_at, 'photos');
      if (t === null) continue;
      const k = dayKey(t);
      const g = byDay.get(k) || { n: 0, v: 0, at: 0 };
      if (p.kind === 'video') g.v += 1;
      else g.n += 1;
      g.at = Math.max(g.at, t);
      byDay.set(k, g);
    }
    byDay.forEach((g, k) => {
      const bits: string[] = [];
      if (g.n) bits.push(`${g.n} ${plural(g.n, ['новое фото', 'новых фото', 'новых фото'])}`);
      if (g.v) bits.push(`${g.v} ${plural(g.v, ['новое видео', 'новых видео', 'новых видео'])}`);
      out.push({ id: 'p' + k, kind: 'photos', at: g.at, emoji: g.v && !g.n ? '🎞️' : '🖼️', text: `В альбоме: ${bits.join(' и ')}`, tab: 'album' });
    });

    moods
      .filter((m) => m.author && m.author !== me)
      .slice(0, 6)
      .forEach((m) => {
        const t = fresh(m.created_at, 'moods');
        if (t === null) return;
        const body = (m.body || '').trim();
        out.push({
          id: 'm' + m.id,
          kind: 'moods',
          at: t,
          emoji: m.emoji || '💭',
          text: body ? `Настроение: ${short(body)}` : 'Поделился настроением',
          tab: 'mood',
        });
      });

    songs
      .filter((s) => s.author && s.author !== me)
      .slice(0, 4)
      .forEach((s) => {
        const t = fresh(s.created_at, 'songs');
        if (t === null) return;
        out.push({ id: 's' + s.id, kind: 'songs', at: t, emoji: '🎵', text: `Новый трек: «${short(s.title || 'без названия', 36)}»`, tab: 'music' });
      });

    // письма лежат в settings как letter:<id>; непрочитанные показываем, пока их не откроют
    for (const [k, v] of Object.entries(cfg)) {
      if (!k.startsWith('letter:')) continue;
      try {
        const l = JSON.parse(v) as { by?: string; title?: string; at?: string; openedAt?: string };
        if (!l.by || l.by === me) continue;
        const t = l.at ? Date.parse(l.at) : NaN;
        if (!Number.isFinite(t) || now - t > WINDOW_MS) continue;
        if (l.openedAt) continue;
        out.push({ id: k, kind: 'letters', at: t, emoji: '💌', text: `Тебе письмо: «${short(l.title || 'без названия', 34)}»`, tab: 'home', anchor: 'us-letters' });
      } catch {}
    }

    // вайб-чек партнёра
    try {
      const vibe = JSON.parse(cfg.vibe_check || '{}') as Record<string, { battery?: number; mode?: string; updatedAt?: string }>;
      for (const [uid, e] of Object.entries(vibe)) {
        if (uid === me) continue;
        const t = fresh(e.updatedAt, 'vibe');
        if (t === null) continue;
        const bits = [typeof e.battery === 'number' ? `заряд ${e.battery}%` : '', e.mode || ''].filter(Boolean).join(', ');
        out.push({ id: 'v' + uid, kind: 'vibe', at: t, emoji: '🔋', text: `Вайб-чек обновлён${bits ? `: ${bits}` : ''}`, tab: 'home', anchor: 'us-vibe' });
      }
    } catch {}

    return out.sort((a, b) => b.at - a.at);
  }, [seen, photos, moods, songs, cfg, me]);

  const mark = useCallback((kinds: Kind[]) => {
    setSeen((prev) => {
      const next = { ...(prev || loadSeen()) };
      const now = Date.now();
      kinds.forEach((k) => (next[k] = now));
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  if (!events.length) return null;
  const shown = expanded ? events : events.slice(0, 4);
  const hidden = events.length - shown.length;

  return (
    <section aria-label="Что нового" className="mb-3 rounded-[1.75rem] bg-plum/85 p-4 ring-1 ring-white/10">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-lilac">
          <Sparkles size={16} className="text-coral" aria-hidden />
          Что нового
          <span className="rounded-full bg-coral px-2 py-0.5 text-xs font-bold text-ink" aria-label={`${events.length} новых`}>
            {events.length}
          </span>
        </h2>
        <button type="button" onClick={() => mark(KINDS)} className="rounded-full px-3 py-2 text-xs text-lilac/70 hover:text-lilac">
          Прочитано
        </button>
      </div>
      <ul className="grid gap-1.5">
        {shown.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => {
                mark([e.kind]);
                onOpen(e.tab);
                if (e.anchor) {
                  const id = e.anchor;
                  window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
                }
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5 text-left ring-1 ring-white/5 transition hover:bg-white/10 active:scale-[0.99]"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-lg" aria-hidden>
                {e.emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-lilac">{e.text}</span>
                <span className="block text-xs text-lilac/60">{ago(e.at)}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-lilac/40" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {(hidden > 0 || expanded) && events.length > 4 && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 w-full rounded-xl py-2.5 text-xs text-lilac/70 hover:text-lilac">
          {expanded ? 'Свернуть' : `Ещё ${hidden}`}
        </button>
      )}
    </section>
  );
}
