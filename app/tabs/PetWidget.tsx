import { useMemo } from 'react';
import { useNow } from '../shared/hooks';
import { CutePetAvatar } from './pets/Avatar';
import { Headphones } from './pets/ExtrasUI';
import { computeLiveStats, isEggAt, parsePet, stageInfo } from './pets/logic';

interface Props {
  cfg: Record<string, string>;
  /** pl.playing — питомец надевает наушники и покачивается */
  music?: boolean;
  /** Открыть вкладку питомца (если не передать — виджет просто показывает малыша) */
  onOpen?: () => void;
}

const bar = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

function Stat({ emoji, value, color }: { emoji: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-4 text-center text-[11px] leading-none">{emoji}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${bar(value)}%`, background: color }} />
      </div>
    </div>
  );
}

export function PetWidget({ cfg, music = false, onOpen }: Props) {
  const now = useNow();
  const pet = useMemo(() => parsePet(cfg.pet_state), [cfg.pet_state]);
  // Питомца ещё нет (не усыновили) — parsePet вернул null, виджет не показываем
  if (!pet) return null;
  const egg = isEggAt(pet, now);
  const live = computeLiveStats(pet, now);
  const grow = stageInfo(pet, now);

  const awake = !pet.sleeping && !egg;
  const mood: 'happy' | 'sleep' | 'hungry' | 'normal' = pet.sleeping
    ? 'sleep'
    : live.hunger < 30
      ? 'hungry'
      : live.happiness > 78
        ? 'happy'
        : 'normal';

  const status = egg
    ? 'Яйцо греется 🥚'
    : pet.sleeping
      ? 'Сладко спит 💤'
      : live.hunger < 30
        ? 'Проголодался 🍽️'
        : live.hygiene < 35
          ? 'Хочет в ванную 🫧'
          : music
            ? 'Слушает музыку 🎧'
            : live.happiness > 78
              ? 'Счастлив ♥'
              : 'Всё хорошо';

  const Wrap = onOpen ? 'button' : 'div';

  return (
    <Wrap
      {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})}
      className="flex w-full items-center gap-3 rounded-3xl bg-plum/75 px-3 py-2.5 text-left ring-1 ring-gold/25 backdrop-blur transition active:scale-[0.99]"
    >
      <style>{`@keyframes pw-bob { 0%,100%{transform:translateY(0) rotate(-3deg)} 50%{transform:translateY(-6px) rotate(3deg)} }`}</style>
      <div className="relative h-[104px] w-[112px] shrink-0 overflow-hidden rounded-2xl bg-ink/50 ring-1 ring-white/10">
        {egg ? (
          <div className="grid h-full w-full place-items-center text-5xl">🥚</div>
        ) : (
          <div
            className="absolute left-0 top-0 h-[208px] w-[224px]"
            style={{ transform: 'scale(0.5)', transformOrigin: 'top left' }}
          >
            <div className="relative h-full w-full" style={music && awake ? { animation: 'pw-bob 1.1s ease-in-out infinite', transformOrigin: '50% 100%' } : undefined}>
              <CutePetAvatar
                species={pet.species}
                coat={pet.coat}
                accessory={pet.accessory}
                outfit={pet.outfit}
                mood={mood}
                squish={false}
                stage={grow.stage.id}
                dirty={live.hygiene < 35}
              />
              {music && awake && <Headphones species={pet.species} />}
            </div>
          </div>
        )}
      </div>

      <div className="grid min-w-0 flex-1 gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate font-hand text-2xl leading-none text-coral">{pet.name}</p>
          {!egg && (
            <span className="shrink-0 rounded-full bg-ink/70 px-2 py-0.5 text-[10px] font-semibold text-gold ring-1 ring-white/10">
              ур. {live.level}
            </span>
          )}
        </div>
        <p className="truncate text-[11px] text-lilac/65">{status}</p>
        {!egg && (
          <div className="grid gap-1">
            <Stat emoji="🍖" value={live.hunger} color="#FFB454" />
            <Stat emoji="💗" value={live.happiness} color="#FF6B8B" />
            <Stat emoji="🫧" value={live.hygiene} color="#6EC8FF" />
          </div>
        )}
      </div>
    </Wrap>
  );
}
