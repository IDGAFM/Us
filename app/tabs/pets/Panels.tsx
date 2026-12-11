import { useState } from 'react';
import { toTreat } from './CareGames';
import { ACCESSORIES, DISLIKES, FOOD_CATS, type FoodCat, foodMenu, isOwned, OUTFITS } from './items';
import { findsOf, WALK_BY, WALKS } from './places';
import { type AccessoryId, type OutfitId, type PetState, type Species, type Treat, type WalkId } from './types';

/* ───────────────────── ПАНЕЛИ ───────────────────── */
export function FoodPanel({
  species,
  level,
  tab,
  setTab,
  onFeed,
}: {
  species: Species;
  level: number;
  tab: FoodCat;
  setTab: (t: FoodCat) => void;
  onFeed: (t: Treat) => void;
}) {
  const menu = foodMenu(species);
  const list = menu.filter((f) => f.cat === tab);
  const bad = DISLIKES[species];
  return (
    <div className="grid gap-2 rounded-2xl bg-ink/65 p-2.5 ring-1 ring-gold/30">
      <div className="flex gap-1 overflow-x-auto pb-0.5">
        {FOOD_CATS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setTab(c.id)}
            className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ring-1 transition active:scale-95 ${
              tab === c.id ? 'bg-gold/25 font-semibold text-gold ring-gold/50' : 'bg-white/5 text-lilac/70 ring-white/10'
            }`}
          >
            <span>{c.emoji}</span>
            <span>{c.label}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {list.map((f) => {
          const locked = level < f.minLevel;
          const dislike = bad.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              disabled={locked}
              onClick={() => onFeed(toTreat(f, species))}
              className={`relative grid justify-items-center gap-0.5 rounded-xl py-2 text-xs ring-1 transition active:scale-95 ${
                locked ? 'bg-black/25 opacity-55 ring-white/5' : 'bg-white/5 ring-white/10 hover:bg-white/10'
              }`}
            >
              <span className="absolute top-1 right-1.5 text-[10px]">{f.cat === 'fav' ? '❤️' : dislike ? '🚫' : ''}</span>
              <span className={`text-2xl ${locked ? 'grayscale' : ''}`}>{locked ? '🔒' : f.emoji}</span>
              <span className="px-0.5 text-center font-medium leading-tight text-lilac">{f.label}</span>
              {locked ? (
                <span className="text-[10px] text-lilac/50">Ур. {f.minLevel}</span>
              ) : (
                <span className="text-[10px] text-gold">
                  +{dislike ? Math.round(f.hunger * 0.5) : f.hunger}%
                  {f.teeth >= 6 ? ' 🦷↑' : f.teeth <= -8 ? ' 🦷↓' : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-lilac/45">❤️ любимое · 🚫 не любит · 🦷 влияет на зубки · от еды и питья хочется в туалет</p>
    </div>
  );
}

export function WardrobePanel({
  pet,
  level,
  onOutfit,
  onAccessory,
}: {
  pet: PetState;
  level: number;
  onOutfit: (id: OutfitId) => void;
  onAccessory: (id: AccessoryId) => void;
}) {
  const [tab, setTab] = useState<'outfit' | 'acc'>('outfit');
  const items = tab === 'outfit' ? OUTFITS : ACCESSORIES;
  return (
    <div className="grid gap-2 rounded-2xl bg-ink/70 p-2.5 ring-1 ring-white/15">
      <div className="grid grid-cols-2 gap-1.5">
        {(
          [
            ['outfit', '👕 Одежда'],
            ['acc', '🎩 Аксессуары и шапки'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl py-1.5 text-[11px] ring-1 transition active:scale-95 ${
              tab === id ? 'bg-coral/20 font-semibold text-lilac ring-coral/50' : 'bg-white/5 text-lilac/65 ring-white/10'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {items.map((it) => {
          const owned = isOwned(it, level, pet.found);
          const active = tab === 'outfit' ? pet.outfit === it.id : pet.accessory === it.id;
          const w = it.find ? WALK_BY[it.find] : null;
          return (
            <button
              key={it.id}
              type="button"
              disabled={!owned}
              onClick={() => (tab === 'outfit' ? onOutfit(it.id as OutfitId) : onAccessory(it.id as AccessoryId))}
              className={`grid justify-items-center gap-0.5 rounded-xl px-1 py-2 text-[11px] ring-1 transition ${
                active
                  ? 'bg-coral/20 font-semibold text-lilac ring-coral/50'
                  : owned
                    ? 'bg-white/5 text-lilac/80 ring-white/10 active:scale-95'
                    : 'bg-black/25 text-lilac/40 ring-white/5'
              }`}
            >
              <span className="text-xl">{owned ? it.emoji : '🔒'}</span>
              <span className="text-center leading-tight">{it.label}</span>
              {!owned && (
                <span className="text-[9px] text-lilac/50">{w ? `найти: ${w.emoji} ${w.title}` : `Ур. ${it.minLevel}`}</span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-lilac/45">Часть вещей можно только найти на прогулках 🎁 — загляни в каждую локацию</p>
    </div>
  );
}

export function WalkPicker({
  pet,
  partnerLoc,
  onGo,
}: {
  pet: PetState;
  partnerLoc: WalkId | null;
  onGo: (id: WalkId) => void;
}) {
  return (
    <div className="grid gap-2 rounded-2xl bg-ink/65 p-2.5 ring-1 ring-gold/30">
      <p className="text-[11px] text-lilac/60">🌤️ Куда пойдём гулять? Погода и время суток — как у вас сейчас</p>
      <div className="grid grid-cols-2 gap-2">
        {WALKS.map((w) => {
          const seen = pet.visited.includes(w.id);
          const left = findsOf(w.id).filter((f) => !pet.found.includes(f.id));
          const cozy = w.cozy.includes(pet.outfit) || w.cozy.includes(pet.accessory);
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => onGo(w.id)}
              className={`relative grid gap-0.5 rounded-xl p-2 text-left ring-1 transition active:scale-95 ${
                partnerLoc === w.id ? 'bg-coral/20 ring-coral/60' : 'bg-white/5 ring-white/10 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="text-2xl">{w.emoji}</span>
                <span className="grid">
                  <span className="text-xs font-semibold text-lilac">{w.title}</span>
                  <span className="text-[10px] text-lilac/55">{w.hint}</span>
                </span>
              </span>
              <span className="flex flex-wrap gap-x-2 text-[10px] text-lilac/60">
                <span>⚡−{w.cost.energy}</span>
                <span>🛁−{w.cost.hygiene}</span>
                {w.teethHit ? <span>🦷−{w.teethHit}</span> : null}
              </span>
              <span className="flex flex-wrap gap-x-2 text-[10px]">
                {seen ? <span className="text-emerald-300">✅ были</span> : <span className="text-gold">✨ новое +XP</span>}
                {left.length > 0 && <span className="text-lilac/55">🎁 {left.map((f) => f.emoji).join('')}</span>}
                {cozy && <span className="text-coral">👗 в тему</span>}
              </span>
              {partnerLoc === w.id && <span className="absolute top-1 right-1.5 text-[10px] text-coral">💞 зовёт</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}


/* ───────────────────── ШКАЛА ПОКАЗАТЕЛЯ ───────────────────── */
export function StatPill({
  icon,
  label,
  value,
  barClass,
}: {
  icon: string;
  label: string;
  value: number;
  barClass: string;
}) {
  const pct = Math.round(value);
  return (
    <div className="grid gap-1 rounded-2xl bg-black/25 p-2.5 ring-1 ring-white/10">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1 text-lilac/75">
          <span>{icon}</span>
          <span>{label}</span>
        </span>
        <span className="tabular-nums font-bold text-lilac">{pct}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
