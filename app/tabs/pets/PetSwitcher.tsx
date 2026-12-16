import { CutePetAvatar } from './Avatar';
import { MAX_PETS, type Slots } from './slots';
import { isEggAt } from './logic';

/** Полоска «наши питомцы»: переключение между ними и кнопка «＋ питомец» (до трёх) */
export function PetSwitcher({
  slots,
  active,
  now,
  onSelect,
  onAdd,
  adding = false,
}: {
  slots: Slots;
  active: number;
  now: number;
  onSelect: (slot: number) => void;
  onAdd: () => void;
  adding?: boolean;
}) {
  const list = slots.flatMap((p, i) => (p ? [{ p, i }] : []));
  if (!list.length) return null;
  const canAdd = list.length < MAX_PETS;
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto px-0.5 py-0.5 [scrollbar-width:none]">
      {list.map(({ p, i }) => {
        const egg = isEggAt(p, now);
        const on = !adding && i === active;
        return (
          <button
            key={i}
            type="button"
            onClick={() => onSelect(i)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-xs ring-1 transition active:scale-95 ${
              on ? 'bg-gold/20 font-semibold text-gold ring-gold/50' : 'bg-white/5 text-lilac/70 ring-white/10'
            }`}
          >
            <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-ink/60 ring-1 ring-white/10">
              {egg ? (
                <span className="text-base">🥚</span>
              ) : (
                <CutePetAvatar
                  species={p.species}
                  coat={p.coat}
                  accessory={p.accessory}
                  outfit={p.outfit}
                  mood={p.sleeping ? 'sleep' : 'normal'}
                  squish={false}
                  className="h-[44px] w-[48px] -translate-y-0.5"
                  still
                />
              )}
            </span>
            <span className="max-w-[5.5rem] truncate">{p.name}</span>
          </button>
        );
      })}
      {canAdd && (
        <button
          type="button"
          onClick={onAdd}
          className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs ring-1 transition active:scale-95 ${
            adding ? 'bg-coral/20 font-semibold text-coral ring-coral/50' : 'bg-white/5 text-lilac/70 ring-dashed ring-white/20'
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden>
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
          <span>Питомец</span>
          <span className="text-lilac/60">{list.length}/{MAX_PETS}</span>
        </button>
      )}
    </div>
  );
}
