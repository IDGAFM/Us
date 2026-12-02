import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { useLive } from '../shared/hooks';
import { type Mood } from '../shared/types';
import { btn, card, inp } from '../shared/ui';

export const EMOJI = ['❤️', '🥰', '😘', '🥺', '🤗', '😴', '😢', '🔥', '💭'];
export const QUICK_TAGS = ['Скучаю 🥺', 'Обнимаю 🤗', 'Думаю о тебе 💭', 'Хорошего дня ✨', 'Устал(а) 😴', 'Люблю ❤️'];

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startMsg) / 86400000);
  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

export function MoodTab({ me }: { me: string }) {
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
