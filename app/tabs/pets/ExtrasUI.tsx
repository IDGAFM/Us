import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Portal } from '../../Portal';
import { CutePetAvatar } from './Avatar';
import { type DreamItem, type FridgeNote, HP_GEOM, NOTE_COLORS, NOTE_QUICK, NOTE_TTL, type PetCard, type WeatherKind } from './petExtras';
import { WALK_BY, type Tod } from './places';
import { type Species, type WalkId } from './types';

/* ───────────────────── ПОГОДА ЗА ОКНОМ (SVG) ───────────────────── */
export function WindowWeather({ kind, x, y, w, h, id, night }: { kind: WeatherKind; x: number; y: number; w: number; h: number; id: string; night: boolean }) {
  if (kind === 'clear') return null;
  const rainy = kind === 'rain' || kind === 'storm';
  const tint = kind === 'snow' ? '#DCE8F5' : kind === 'fog' ? '#E8ECF0' : '#566579';
  const tintOp = kind === 'snow' ? 0.42 : kind === 'fog' ? 0.62 : kind === 'cloud' ? 0.3 : night ? 0.35 : 0.55;
  const rows = Math.ceil(h / 16) + 2;
  return (
    <>
      <defs>
        <clipPath id={id}>
          <rect x={x} y={y} width={w} height={h} rx="3" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect x={x} y={y} width={w} height={h} fill={tint} opacity={tintOp} />
        {(rainy || kind === 'cloud') && (
          <g fill={night ? '#6C7790' : '#9AA7B8'} opacity="0.9">
            <g>
              <ellipse cx={x + w * 0.3} cy={y + 12} rx={w * 0.28} ry="8" />
              <ellipse cx={x + w * 0.45} cy={y + 8} rx={w * 0.2} ry="8" />
              <animateTransform attributeName="transform" type="translate" values="-3 0; 4 0; -3 0" dur="9s" repeatCount="indefinite" />
            </g>
            <g>
              <ellipse cx={x + w * 0.75} cy={y + 24} rx={w * 0.24} ry="7" />
              <ellipse cx={x + w * 0.62} cy={y + 21} rx={w * 0.16} ry="6" />
              <animateTransform attributeName="transform" type="translate" values="3 0; -4 0; 3 0" dur="11s" repeatCount="indefinite" />
            </g>
          </g>
        )}
        {rainy && (
          <g stroke="#CFE6FF" strokeWidth="1.1" strokeLinecap="round" opacity="0.85">
            {Array.from({ length: rows }, (_, r) =>
              [0, 1, 2].map((j) => {
                const px = x + ((r * 23 + j * 31 + 7) % Math.max(1, w - 4)) + 2;
                const py = y - 16 + r * 16 + j * 5;
                return <line key={`${r}-${j}`} x1={px} y1={py} x2={px - 2} y2={py + 6} />;
              }),
            )}
            <animateTransform attributeName="transform" type="translate" from="0 0" to="0 16" dur="0.5s" repeatCount="indefinite" />
          </g>
        )}
        {kind === 'storm' && (
          <rect x={x} y={y} width={w} height={h} fill="#FFFFFF" opacity="0">
            <animate attributeName="opacity" values="0;0;0;0.75;0;0.45;0;0" keyTimes="0;0.5;0.6;0.62;0.66;0.68;0.75;1" dur="5s" repeatCount="indefinite" />
          </rect>
        )}
        {kind === 'snow' && (
          <g fill="#FFFFFF">
            {Array.from({ length: 14 }, (_, i) => (
              <circle key={i} cx={x + ((i * 17 + 5) % Math.max(1, w - 4)) + 2} cy={y - 4} r={i % 3 === 0 ? 1.7 : 1.2}>
                <animateTransform attributeName="transform" type="translate" values={`0 0; ${i % 2 ? 4 : -4} ${h / 2}; 0 ${h + 8}`} dur={`${3 + (i % 4)}s`} begin={`-${(i * 0.7) % 4}s`} repeatCount="indefinite" />
              </circle>
            ))}
          </g>
        )}
        {kind === 'fog' && (
          <g fill="#FFFFFF" opacity="0.4">
            <rect x={x - 10} y={y + h * 0.5} width={w + 20} height="9" rx="4.5">
              <animateTransform attributeName="transform" type="translate" values="-6 0; 6 0; -6 0" dur="8s" repeatCount="indefinite" />
            </rect>
            <rect x={x - 10} y={y + h * 0.72} width={w + 20} height="7" rx="3.5">
              <animateTransform attributeName="transform" type="translate" values="6 0; -6 0; 6 0" dur="10s" repeatCount="indefinite" />
            </rect>
          </g>
        )}
      </g>
    </>
  );
}

/* ───────────────────── ХОЛОДИЛЬНИК: листочки с магнитами (SVG) ───────────────────── */
const SPOTS: [number, number, number][] = [
  [274, 106, -6],
  [304, 102, 5],
  [276, 146, 4],
  [306, 142, -5],
];
const MAGNETS = ['#FF5C7A', '#5CA8FF', '#FFC94D', '#7C5BB5'];

export function FridgeStickies({ notes, fresh, onOpen }: { notes: FridgeNote[]; fresh: number; onOpen: () => void }) {
  const list = notes.slice(0, SPOTS.length);
  return (
    <g>
      {list.length === 0 && (
        <g transform="translate(284 108) rotate(-4)">
          <rect width="34" height="38" rx="2" fill="#FFFDF2" stroke="#E6D9A8" strokeWidth="1" strokeDasharray="3 2" />
          <text x="17" y="26" textAnchor="middle" fontSize="20" fill="#C9B77A">+</text>
          <circle cx="17" cy="4" r="3.2" fill="#FF5C7A" />
        </g>
      )}
      {list.map((n, i) => {
        const [sx, sy, rot] = SPOTS[i];
        return (
          <g key={n.id} transform={`translate(${sx} ${sy}) rotate(${rot})`}>
            <rect width="26" height="28" rx="1.5" fill={NOTE_COLORS[n.color]} stroke="#00000022" strokeWidth="0.8" />
            <path d="M 26 20 L 26 28 L 18 28 Z" fill="#00000018" />
            {[8, 13, 18].map((ly, k) => (
              <line key={ly} x1="4" y1={ly} x2={k === 2 ? 14 : 22} y2={ly} stroke="#3B2A4A" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
            ))}
            <circle cx="13" cy="2.5" r="3" fill={MAGNETS[i % MAGNETS.length]} />
          </g>
        );
      })}
      {fresh > 0 && (
        <g>
          <circle cx="338" cy="36" r="7.5" fill="#FF4D6D" stroke="#FFFFFF" strokeWidth="1.5" />
          <text x="338" y="39.2" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFFFFF">{fresh}</text>
        </g>
      )}
      {/* кликабельная вся дверца */}
      <rect
        x="262"
        y="30"
        width="82"
        height="176"
        rx="9"
        fill="transparent"
        style={{ pointerEvents: 'auto', cursor: 'pointer' }}
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      />
    </g>
  );
}

/* ───────────────────── ПАНЕЛЬ ЗАПИСОК ───────────────────── */
export function FridgePanel({
  me,
  notes,
  now,
  busy,
  onAdd,
  onRemove,
  onClose,
}: {
  me: string;
  notes: FridgeNote[];
  now: number;
  busy: boolean;
  onAdd: (text: string, color: number) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [color, setColor] = useState(0);
  const send = () => {
    if (!text.trim() || busy) return;
    onAdd(text, color);
    setText('');
  };
  return (
    <Portal>
      <div className="fixed inset-0 z-[92] grid place-items-center bg-black/70 px-4 backdrop-blur-sm" onClick={onClose}>
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ animation: 'pet-pop 0.25s ease-out' }}
          className="grid max-h-[85dvh] w-full max-w-sm gap-3 overflow-y-auto rounded-3xl bg-[#1E1430] p-4 ring-1 ring-white/15"
        >
          <div className="flex items-center justify-between">
            <p className="font-hand text-3xl text-gold">🧲 Холодильник</p>
            <button type="button" onClick={onClose} aria-label="Закрыть" className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-white/15 active:scale-90">
              <X size={16} />
            </button>
          </div>
          <p className="-mt-2 text-[11px] text-lilac/60">Короткие записки друг другу — висят полтора суток и сами отваливаются</p>

          {notes.length === 0 ? (
            <p className="rounded-2xl bg-white/5 px-3 py-5 text-center text-sm text-lilac/60">Пока пусто. Повесь первую записку 💌</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {notes.map((n, i) => {
                const mine = n.by === me;
                const left = Math.max(0, NOTE_TTL - (now - n.at));
                const hrs = Math.ceil(left / 3_600_000);
                return (
                  <div
                    key={n.id}
                    style={{ background: NOTE_COLORS[n.color], transform: `rotate(${i % 2 ? 1.6 : -1.6}deg)` }}
                    className="relative grid min-h-[5.5rem] content-between gap-2 rounded-md p-2.5 pt-3.5 text-[#2A1B24] shadow-lg"
                  >
                    <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#FF5C7A] ring-2 ring-white/70" />
                    <p className="font-hand text-lg leading-tight break-words">{n.text}</p>
                    <div className="flex items-center justify-between text-[10px] opacity-65">
                      <span>{mine ? 'от тебя' : 'от половинки'} · ещё {hrs} ч</span>
                      <button type="button" onClick={() => onRemove(n.id)} className="rounded px-1 active:scale-90" aria-label="Снять записку">
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid gap-2 rounded-2xl bg-ink/60 p-2.5 ring-1 ring-white/10">
            <div className="flex gap-1 overflow-x-auto pb-0.5">
              {NOTE_QUICK.map((q) => (
                <button key={q} type="button" onClick={() => setText(q)} className="shrink-0 rounded-full bg-white/8 px-2.5 py-1 text-[11px] text-lilac/85 ring-1 ring-white/12 active:scale-95">
                  {q}
                </button>
              ))}
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 60))}
              rows={2}
              placeholder="Напиши записку на день…"
              className="w-full resize-none rounded-xl bg-white/8 px-3 py-2 text-sm text-lilac placeholder:text-lilac/35 outline-none ring-1 ring-white/12 focus:ring-gold/50"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {NOTE_COLORS.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(i)}
                    aria-label={`Цвет ${i + 1}`}
                    style={{ background: c }}
                    className={`h-6 w-6 rounded-md ring-2 active:scale-90 ${color === i ? 'ring-white' : 'ring-transparent'}`}
                  />
                ))}
              </div>
              <span className="text-[10px] text-lilac/45">{text.length}/60</span>
              <button
                type="button"
                onClick={send}
                disabled={!text.trim() || busy}
                className="rounded-full bg-gradient-to-r from-coral to-[#FF9472] px-4 py-2 text-sm font-bold text-ink active:scale-95 disabled:opacity-40"
              >
                Приклеить
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}

/* ───────────────────── ОТКРЫТКИ С ПРОГУЛОК ───────────────────── */
const SKY: Record<WalkId, [string, string]> = {
  park: ['#7FD08A', '#E9FFD8'],
  beach: ['#6FCBF2', '#FFE7A8'],
  forest: ['#2F7F4F', '#B3E19A'],
  city: ['#7E84D6', '#FFD3E6'],
  winter: ['#9DBFEA', '#F6FBFF'],
  fair: ['#FF8FB8', '#FFE08F'],
};
const TOD_LABEL: Record<Tod, string> = { day: 'день', dusk: 'вечер', night: 'ночь' };
const fmtDate = (t: number) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });

export function PostcardView({ card }: { card: PetCard }) {
  const w = WALK_BY[card.loc];
  const [a, b] = SKY[card.loc];
  return (
    <div className="grid gap-1.5 rounded-2xl bg-[#FFF8EA] p-1.5 text-[#2A1B24] shadow-lg ring-1 ring-black/10">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl" style={{ background: `linear-gradient(180deg, ${a}, ${b})` }}>
        {card.tod !== 'day' && <div className="absolute inset-0" style={{ background: card.tod === 'night' ? 'rgba(10,8,40,.58)' : 'rgba(255,120,60,.22)' }} />}
        <span className="absolute top-1.5 left-2 text-2xl opacity-90">{card.tod === 'night' ? '🌙' : card.tod === 'dusk' ? '🌇' : '☀️'}</span>
        <span className="absolute top-2 right-6 text-xl opacity-80">{w.emoji}</span>
        <span className="absolute right-2 bottom-5 text-3xl opacity-90">{w.emoji}</span>
        <span className="absolute bottom-6 left-2 text-xl opacity-70">{w.emoji}</span>
        <div className="absolute inset-x-0 bottom-0 h-5 bg-black/15" />
        <div style={{ position: 'absolute', bottom: -6, left: '50%', width: 224, marginLeft: -112, transform: 'scale(.4)', transformOrigin: '50% 100%' }}>
          <CutePetAvatar species={card.species} coat={card.coat} accessory={card.accessory} outfit={card.outfit} mood="happy" squish={false} />
        </div>
        <div className="absolute top-1.5 right-1.5 grid h-6 w-5 place-items-center rounded-[2px] border border-dashed border-white/80 text-[9px] text-white/90">💌</div>
      </div>
      <div className="flex items-center justify-between gap-1 px-1 pb-0.5 text-[10px]">
        <span className="min-w-0 truncate font-semibold">
          {w.emoji} {w.title} · {TOD_LABEL[card.tod]}
        </span>
        <span className="shrink-0 opacity-60">{fmtDate(card.at)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1 px-1 pb-1 text-[9px]">
        <span className="opacity-70">{card.name}</span>
        {card.stars > 0 && <span>{'⭐'.repeat(card.stars)}</span>}
        {card.rare && <span className="rounded-full bg-[#FFD58A] px-1.5 py-px font-bold text-[#7A4A00]">✨ редкая</span>}
        {card.duo && <span className="rounded-full bg-[#FFB5C8] px-1.5 py-px font-bold text-[#8A1E45]">вдвоём 💞</span>}
      </div>
    </div>
  );
}

export function CardsAlbum({ cards, onClose }: { cards: PetCard[]; onClose: () => void }) {
  const places = new Set(cards.map((c) => c.loc)).size;
  return (
    <Portal>
      <div className="fixed inset-0 z-[92] grid place-items-center bg-black/70 px-4 backdrop-blur-sm" onClick={onClose}>
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ animation: 'pet-pop 0.25s ease-out' }}
          className="grid max-h-[85dvh] w-full max-w-sm gap-3 overflow-y-auto rounded-3xl bg-[#1E1430] p-4 ring-1 ring-white/15"
        >
          <div className="flex items-center justify-between">
            <p className="font-hand text-3xl text-gold">🗺️ Альбом путешествий</p>
            <button type="button" onClick={onClose} aria-label="Закрыть" className="grid h-8 w-8 place-items-center rounded-full ring-1 ring-white/15 active:scale-90">
              <X size={16} />
            </button>
          </div>
          <p className="-mt-2 text-[11px] text-lilac/60">
            {cards.length ? `${cards.length} открыток · ${places} из 6 мест` : 'С прогулок малыш приносит открытки: первая прогулка в новом месте — всегда с открыткой'}
          </p>
          {cards.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5">
              {cards.slice(0, 30).map((c) => (
                <PostcardView key={c.id} card={c} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}

/* ───────────────────── СОН ПИТОМЦА ───────────────────── */
export function DreamCloud({ items, x, y, scale = 1, phase = 0 }: { items: DreamItem[]; x?: number; y?: number; scale?: number; phase?: number }) {
  const [i, setI] = useState(phase);
  useEffect(() => {
    if (items.length < 2) return;
    const iv = setInterval(() => setI((v) => v + 1), 2900);
    return () => clearInterval(iv);
  }, [items.length]);
  if (!items.length) return null;
  const it = items[i % items.length];
  return (
    <div
      className={`pointer-events-none absolute z-10 ${x == null ? 'top-9 left-[9%]' : ''}`}
      style={x == null ? undefined : { left: `${(x / 360) * 100}%`, top: `${((y ?? 100) / 420) * 100}%`, transform: `translateX(-50%) scale(${scale})`, transformOrigin: '50% 100%' }}
    >
      <style>{`
        @keyframes dream-in { 0%{opacity:0;transform:scale(.55) translateY(8px)} 18%{opacity:1;transform:scale(1) translateY(0)} 82%{opacity:1;transform:scale(1) translateY(-2px)} 100%{opacity:0;transform:scale(1.12) translateY(-8px)} }
        @keyframes dream-bob { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-4px)} }
      `}</style>
      <div style={{ animation: 'dream-bob 4s ease-in-out infinite' }} className="relative">
        <div className="grid h-[4.6rem] w-24 place-items-center rounded-[2.4rem] bg-white/14 ring-1 ring-white/30 backdrop-blur-[2px]">
          <span key={`${i}-${it.v.slice(-12)}`} style={{ animation: 'dream-in 2.9s ease-in-out forwards' }} className="grid place-items-center">
            {it.t === 'emo' && <span className="text-4xl drop-shadow">{it.v}</span>}
            {it.t === 'img' && <img src={it.v} alt="" className="h-14 w-14 object-contain drop-shadow" draggable={false} />}
            {it.t === 'photo' && <img src={it.v} alt="" className="h-14 w-14 rounded-xl object-cover ring-2 ring-white/60" draggable={false} />}
          </span>
        </div>
        <span className="absolute -bottom-2 right-5 h-3.5 w-3.5 rounded-full bg-white/14 ring-1 ring-white/30" />
        <span className="absolute -right-0.5 -bottom-5 h-2 w-2 rounded-full bg-white/14 ring-1 ring-white/30" />
      </div>
    </div>
  );
}

/* ───────────────────── МУЗЫКА: наушники и нотки ───────────────────── */
export function Headphones({ species, className = 'h-52 w-56' }: { species: Species; className?: string }) {
  const { half, top, cy } = HP_GEOM[species];
  const l = 110 - half;
  const r = 110 + half;
  const d = `M ${l} ${cy - 8} Q ${l} ${top} 110 ${top} Q ${r} ${top} ${r} ${cy - 8}`;
  return (
    <svg viewBox="0 0 220 205" className={`pointer-events-none absolute top-0 left-0 z-[2] overflow-visible ${className}`}>
      <path d={d} fill="none" stroke="#2A1B24" strokeWidth="7" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#FF8FB5" strokeWidth="3" strokeLinecap="round" />
      {[l, r].map((x) => (
        <g key={x}>
          <rect x={x - 10} y={cy - 17} width="20" height="34" rx="9" fill="#2A1B24" />
          <rect x={x - 6} y={cy - 13} width="12" height="26" rx="6" fill="#FF8FB5" />
        </g>
      ))}
    </svg>
  );
}

export function MusicNotes() {
  return (
    <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden">
      <style>{`@keyframes note-rise { 0%{transform:translateY(0) rotate(-8deg);opacity:0} 15%{opacity:.95} 100%{transform:translateY(-70px) rotate(10deg);opacity:0} }`}</style>
      {['♪', '♫', '♪', '♬'].map((n, i) => (
        <span
          key={i}
          style={{ left: `${24 + i * 15}%`, animation: `note-rise ${2.4 + (i % 2) * 0.5}s ease-out ${i * 0.55}s infinite` }}
          className="absolute bottom-24 text-xl font-bold text-gold drop-shadow"
        >
          {n}
        </span>
      ))}
    </div>
  );
}

/* ───────────────────── ПОЧТАЛЬОН ───────────────────── */
export function PostmanLetter({ onOpen }: { onOpen?: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen?.();
      }}
      aria-label="Открыть письмо"
      className="absolute right-1 bottom-2 z-[4] grid justify-items-center active:scale-90"
    >
      <span
        style={{ animation: 'pet-pop 0.35s ease-out' }}
        className="mb-0.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-[#C9456E] shadow-lg"
      >
        Тебе письмо! 💌
      </span>
      <span style={{ animation: 'walk-float 1.6s ease-in-out infinite' }} className="text-4xl drop-shadow-lg">
        ✉️
      </span>
    </button>
  );
}
