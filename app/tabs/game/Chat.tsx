'use client';
import { useEffect, useRef, useState } from 'react';
import type { CM } from './types';

type Shown = { from: 'me' | 'him' | 'cam' | 'her' | 'sys' | 'sis'; text: string };
const LABEL: Record<string, string> = { cam: 'Камилла', him: 'Он', her: 'Лаура', sis: 'Сестра' };

/** Переписка в рамке телефона: сообщения приходят по одному, можно отвечать. */
export function Chat({ title, sub, avatar, msgs, onDone }: { title: string; sub: string; avatar: string; msgs: CM[]; onDone: () => void }) {
  const [queue, setQueue] = useState<CM[]>(msgs);
  const [shown, setShown] = useState<Shown[]>([]);
  const [typing, setTyping] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const head = queue[0];

  const push = () => {
    if (!head || 'ask' in head) return;
    setTyping(false);
    setShown((s) => [...s, head]);
    setQueue((q) => q.slice(1));
  };

  useEffect(() => {
    if (!head || 'ask' in head) return undefined;
    const incoming = head.from !== 'me';
    setTyping(incoming && head.from !== 'sys');
    const wait = head.from === 'sys' ? Math.min(2400, 900 + head.text.length * 14) : incoming ? 1000 : 550;
    const t = setTimeout(push, wait);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [head]);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' });
  }, [shown, typing, queue.length]);

  const pick = (then: CM[] | undefined) => setQueue((q) => [...(then ?? []), ...q.slice(1)]);

  return (
    <div className="overflow-hidden rounded-3xl bg-[#120e1e] ring-2 ring-[#6d5aa8]">
      <div className="flex items-center gap-3 border-b border-white/10 bg-[#1b1430] px-4 py-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-lg">{avatar}</span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-lilac">{title}</span>
          <span className="block text-[11px] text-emerald-300/80">{sub}</span>
        </span>
      </div>
      <div ref={box} onClick={push} className="h-[19rem] cursor-pointer space-y-2 overflow-y-auto px-3 py-3">
        {shown.map((s, i) =>
          s.from === 'sys' ? (
            <p key={i} className="mx-auto max-w-[92%] rounded-2xl bg-white/[0.04] px-3 py-2 text-center text-[12px] italic leading-snug text-lilac/75">
              {s.text}
            </p>
          ) : (
            <div key={i} className={`flex flex-col ${s.from === 'me' ? 'items-end' : 'items-start'}`}>
              {s.from !== 'me' && (i === 0 || shown[i - 1]?.from !== s.from) && <span className="mb-0.5 ml-1 text-[10px] text-lilac/45">{LABEL[s.from]}</span>}
              <p
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-[13px] leading-snug ${
                  s.from === 'me' ? 'rounded-br-sm bg-coral text-ink' : 'rounded-bl-sm bg-white/10 text-lilac'
                }`}
              >
                {s.text}
              </p>
            </div>
          ),
        )}
        {typing && (
          <div className="flex justify-start">
            <p className="rounded-2xl rounded-bl-sm bg-white/10 px-3 py-2 text-lilac/70">
              <span className="animate-pulse">● ● ●</span>
            </p>
          </div>
        )}
      </div>
      <div className="border-t border-white/10 bg-[#1b1430] p-3">
        {head && 'ask' in head ? (
          <div className="space-y-2">
            {head.ask.map((o) => (
              <button
                key={o.text}
                type="button"
                onClick={() => pick(o.then)}
                className="w-full rounded-2xl bg-coral/15 px-4 py-2.5 text-left text-sm text-lilac ring-1 ring-coral/50 transition active:scale-[0.98]"
              >
                ▸ {o.text}
              </button>
            ))}
          </div>
        ) : !head ? (
          <button type="button" onClick={onDone} className="w-full rounded-2xl bg-coral py-2.5 text-sm font-semibold text-ink active:scale-[0.98]">
            Дальше ▶
          </button>
        ) : (
          <p className="py-2 text-center text-[11px] text-lilac/40">нажми на переписку, чтобы листать быстрее</p>
        )}
      </div>
    </div>
  );
}
