import { type CSSProperties, type ReactNode, useMemo } from 'react';
import { useNow } from '../shared/hooks';
import { CutePetAvatar, PetEgg } from './pets/Avatar';
import { Headphones } from './pets/ExtrasUI';
import { EGG_MS, computeLiveStats, isEggAt, parsePet, stageInfo } from './pets/logic';

interface Props {
  cfg: Record<string, string>;
  /** pl.playing — питомец надевает наушники и покачивается */
  music?: boolean;
  /** Открыть вкладку питомца (если не передать — виджет просто показывает малыша) */
  onOpen?: () => void;
}

/* ───────────── анимации виджета: только transform/opacity, синусоидальные easing ───────────── */
const STYLE_ID = 'pet-widget-styles';
const EASE = 'cubic-bezier(.37,0,.63,1)';
const CSS = `
@keyframes pw-bob   { 0%,100%{transform:translateY(0) scale(1,1)} 50%{transform:translateY(-5px) scale(.99,1.02)} }
@keyframes pw-twinkle { 0%,100%{opacity:.25;transform:scale(.8)} 50%{opacity:1;transform:scale(1)} }
@keyframes pw-z     { 0%{transform:translate(0,0) scale(.7);opacity:0} 25%{opacity:.95} 100%{transform:translate(9px,-24px) scale(1.15);opacity:0} }
@keyframes pw-heart { 0%{transform:translateY(0) scale(.6);opacity:0} 20%{opacity:1} 100%{transform:translateY(-34px) scale(1.05);opacity:0} }
@keyframes pw-float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-3px)} }
@keyframes pw-low   { 0%,100%{opacity:1} 50%{opacity:.55} }
@keyframes pw-glow  { 0%,100%{opacity:.55;transform:translate(-50%,-50%) scale(.94)} 50%{opacity:.9;transform:translate(-50%,-50%) scale(1.05)} }
@keyframes pw-in    { from{opacity:0;transform:translateY(6px) scale(.985)} to{opacity:1;transform:none} }
.pw-card { animation: pw-in .45s ${EASE} both; }
.pw-stage { transition: background 1.2s ${EASE}; }
@media (prefers-reduced-motion: reduce) {
  .pw-card, .pw-anim { animation: none !important; }
}
`;
function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}

const bar = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/* ───────────── мелкие SVG вместо эмодзи ───────────── */
const Heart = ({ className = '', style }: { className?: string; style?: CSSProperties }) => (
  <svg viewBox="0 0 24 24" className={className} style={style} aria-hidden>
    <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.6 5 6 5c2 0 3.4 1 4.1 2.3h3.8C14.6 6 16 5 18 5c3.4 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z" fill="currentColor" />
  </svg>
);
const Drop = () => (
  <svg viewBox="0 0 24 24" className="h-3 w-3" aria-hidden>
    <path d="M12 2.5c3.5 4.4 6.5 7.7 6.5 11.3a6.5 6.5 0 0 1-13 0c0-3.6 3-6.9 6.5-11.3z" fill="currentColor" />
  </svg>
);
const Bowl = () => (
  <svg viewBox="0 0 24 24" className="h-3 w-3" aria-hidden>
    <path d="M3 11h18a9 9 0 0 1-18 0z" fill="currentColor" />
    <path d="M8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
  </svg>
);

function Stat({ icon, value, from, to, tint }: { icon: ReactNode; value: number; from: string; to: string; tint: string }) {
  const v = bar(value);
  const low = v < 30;
  return (
    <div className="flex items-center gap-1.5">
      <span className="grid h-4 w-4 shrink-0 place-items-center" style={{ color: tint }}>
        {icon}
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full ${low ? 'pw-anim' : ''}`}
          style={{
            width: `${v}%`,
            background: `linear-gradient(90deg, ${from}, ${to})`,
            transition: `width 900ms ${EASE}`,
            animation: low ? `pw-low 1.6s ${EASE} infinite` : undefined,
          }}
        />
      </div>
    </div>
  );
}

const STARS: [number, number, number][] = [[12, 12, 0], [34, 26, 0.6], [66, 10, 1.1], [92, 32, 1.7]];

export function PetWidget({ cfg, music = false, onOpen }: Props) {
  ensureStyles();
  const now = useNow();
  const pet = useMemo(() => parsePet(cfg.pet_state), [cfg.pet_state]);
  // Питомца ещё нет (не усыновили) — parsePet вернул null, виджет не показываем
  if (!pet) return null;
  const egg = isEggAt(pet, now);
  const live = computeLiveStats(pet, now);
  const grow = stageInfo(pet, now);

  const awake = !pet.sleeping && !egg;
  const hungry = live.hunger < 30;
  const dirty = live.hygiene < 35;
  const happy = live.happiness > 78;
  const mood: 'happy' | 'sleep' | 'hungry' | 'normal' = pet.sleeping ? 'sleep' : hungry ? 'hungry' : happy ? 'happy' : 'normal';

  const eggProgress =
    egg && typeof pet.hatchAt === 'number' ? Math.min(1, Math.max(0, 1 - (pet.hatchAt - now) / EGG_MS)) : 0;

  const { status, dot } = egg
    ? { status: 'Яйцо греется', dot: '#FFD58A' }
    : pet.sleeping
      ? { status: 'Сладко спит', dot: '#8FA0FF' }
      : hungry
        ? { status: 'Проголодался', dot: '#FF8A6B' }
        : dirty
          ? { status: 'Хочет в ванную', dot: '#6EC8FF' }
          : music
            ? { status: 'Слушает музыку', dot: '#FF8FB5' }
            : happy
              ? { status: 'Счастлив', dot: '#FF6B8B' }
              : { status: 'Всё хорошо', dot: '#7BE0A4' };

  const sceneBg = pet.sleeping
    ? 'linear-gradient(180deg,#171340 0%,#2A2266 62%,#3A2C78 100%)'
    : hungry
      ? 'linear-gradient(180deg,#5A3A48 0%,#3C2640 100%)'
      : 'linear-gradient(180deg,#7A5190 0%,#523766 60%,#5E3F58 100%)';

  const Wrap = onOpen ? 'button' : 'div';

  return (
    <Wrap
      {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})}
      className="pw-card group relative flex w-full items-center gap-3 overflow-hidden rounded-3xl bg-plum/75 p-2.5 text-left ring-1 ring-gold/25 backdrop-blur transition-transform duration-200 active:scale-[0.985]"
    >
      {/* мягкое свечение за карточкой */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-8 -top-10 h-40 w-40 rounded-full opacity-60 blur-2xl"
        style={{ background: `radial-gradient(circle, ${dot}33 0%, transparent 70%)` }}
      />

      {/* сцена */}
      <div
        className="pw-stage relative h-[104px] w-[112px] shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10"
        style={{ background: sceneBg }}
      >
        {/* пол */}
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[26px]"
          style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(20,10,30,.38) 100%)' }}
        />
        {/* ореол за питомцем */}
        {!egg && (
          <div
            aria-hidden
            className="pw-anim absolute left-1/2 top-[44%] h-16 w-16 rounded-full blur-xl"
            style={{
              background: pet.sleeping ? 'rgba(140,150,255,.28)' : happy ? 'rgba(255,140,170,.32)' : 'rgba(255,200,140,.2)',
              animation: `pw-glow 4.2s ${EASE} infinite`,
              transform: 'translate(-50%,-50%)',
            }}
          />
        )}

        {/* сон: луна, звёзды, «z» */}
        {pet.sleeping && !egg && (
          <>
            <svg
              viewBox="0 0 24 24"
              className="pw-anim absolute right-2 top-1.5 h-5 w-5"
              style={{ animation: `pw-float 5s ${EASE} infinite` }}
              aria-hidden
            >
              <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="#FFE9A8" />
            </svg>
            {STARS.map(([x, y, d], i) => (
              <span
                key={i}
                className="pw-anim absolute h-[3px] w-[3px] rounded-full bg-yellow-100"
                style={{ left: x, top: y, animation: `pw-twinkle ${2.6 + i * 0.5}s ${EASE} ${d}s infinite` }}
              />
            ))}
            {[0, 1].map((i) => (
              <span
                key={i}
                className="pw-anim absolute right-6 top-10 font-hand text-lg font-bold text-indigo-200"
                style={{ animation: `pw-z 3.2s ease-out ${i * 1.6}s infinite` }}
              >
                {i ? 'Z' : 'z'}
              </span>
            ))}
          </>
        )}

        {/* радость: сердечки */}
        {awake &&
          happy &&
          !hungry &&
          [0, 1].map((i) => (
            <Heart
              key={i}
              className="pw-anim absolute top-9 h-3.5 w-3.5 text-[#FF6B8B]"
              style={{ left: 16 + i * 66, animation: `pw-heart 3.4s ease-out ${i * 1.7}s infinite` }}
            />
          ))}

        {/* голод: облачко с миской */}
        {awake && hungry && (
          <span
            className="pw-anim absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-white/90 text-[#C0663A] shadow"
            style={{ animation: `pw-float 1.8s ${EASE} infinite` }}
          >
            <Bowl />
          </span>
        )}

        {/* грязнуля: капелька-подсказка */}
        {awake && dirty && (
          <span
            className="pw-anim absolute left-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-sky-200/80 text-sky-700"
            style={{ animation: `pw-float 2.2s ${EASE} infinite` }}
          >
            <Drop />
          </span>
        )}

        {/* питомец: сцена 224×208 масштабируется ровно в плитку 112×104 */}
        <div
          className="absolute left-0 top-0 h-[208px] w-[224px]"
          style={{ transform: 'scale(0.5)', transformOrigin: 'top left' }}
        >
          <div
            className="pw-anim relative h-full w-full"
            style={
              music && awake
                ? { animation: `pw-bob 0.9s ${EASE} infinite`, transformOrigin: '50% 92%', willChange: 'transform' }
                : undefined
            }
          >
            {egg ? (
              <PetEgg coat={pet.coat} progress={eggProgress} shake={false} />
            ) : (
              <CutePetAvatar
                species={pet.species}
                coat={pet.coat}
                accessory={pet.accessory}
                outfit={pet.outfit}
                mood={mood}
                squish={false}
                stage={grow.stage.id}
                dirty={dirty}
                cozy={pet.sleeping}
              />
            )}
            {music && awake && <Headphones species={pet.species} />}
          </div>
        </div>
      </div>

      {/* информация */}
      <div className="grid min-w-0 flex-1 gap-1.5 pr-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-hand text-2xl leading-none text-coral">{pet.name}</p>
          {!egg && (
            <span className="shrink-0 rounded-full bg-ink/70 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-gold ring-1 ring-gold/20">
              ур. {live.level}
            </span>
          )}
        </div>

        <p className="flex items-center gap-1.5 truncate text-[11px] text-lilac/70">
          <span
            className="pw-anim h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: dot, boxShadow: `0 0 8px ${dot}`, animation: `pw-low 2.4s ${EASE} infinite` }}
          />
          <span className="truncate">{status}</span>
        </p>

        {egg ? (
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.round(eggProgress * 100)}%`,
                background: 'linear-gradient(90deg,#FFD58A,#FF9F7A)',
                transition: `width 900ms ${EASE}`,
              }}
            />
          </div>
        ) : (
          <div className="grid gap-1.5">
            <Stat icon={<Bowl />} value={live.hunger} from="#FFB454" to="#FF9440" tint="#FFB454" />
            <Stat icon={<Heart className="h-3 w-3" />} value={live.happiness} from="#FF8FB5" to="#FF6B8B" tint="#FF6B8B" />
            <Stat icon={<Drop />} value={live.hygiene} from="#8ED8FF" to="#5BB8F5" tint="#6EC8FF" />
          </div>
        )}
      </div>

      {onOpen && (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0 text-lilac/40 transition-transform duration-300 group-hover:translate-x-0.5"
          aria-hidden
        >
          <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </Wrap>
  );
}
