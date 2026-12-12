import { type CSSProperties, type ReactNode, useMemo } from 'react';
import { useNow } from '../shared/hooks';
import { CutePetAvatar, PetEgg } from './pets/Avatar';
import { Headphones } from './pets/ExtrasUI';
import { EGG_MS, computeLiveStats, isEggAt, stageInfo } from './pets/logic';
import { livePets, parseSlots } from './pets/slots';
import { type PetState } from './pets/types';

interface Props {
  cfg: Record<string, string>;
  /** pl.playing — питомцы надевают наушники и покачиваются */
  music?: boolean;
  /** Открыть вкладку питомцев (если не передать — виджет просто показывает малышей) */
  onOpen?: () => void;
}

/* ───────────── анимации виджета: только transform/opacity, синусоидальные easing ───────────── */
const STYLE_ID = 'pet-widget-styles';
const EASE = 'cubic-bezier(.37,0,.63,1)';
const CSS = `
@keyframes pw-bob   { 0%,100%{transform:translateY(0) scale(1,1)} 50%{transform:translateY(-4px) scale(.99,1.02)} }
@keyframes pw-twinkle { 0%,100%{opacity:.25;transform:scale(.8)} 50%{opacity:1;transform:scale(1)} }
@keyframes pw-z     { 0%{transform:translate(0,0) scale(.7);opacity:0} 25%{opacity:.95} 100%{transform:translate(8px,-20px) scale(1.15);opacity:0} }
@keyframes pw-heart { 0%{transform:translateY(0) scale(.6);opacity:0} 20%{opacity:1} 100%{transform:translateY(-26px) scale(1.05);opacity:0} }
@keyframes pw-float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-3px)} }
@keyframes pw-low   { 0%,100%{opacity:1} 50%{opacity:.55} }
@keyframes pw-in    { from{opacity:0;transform:translateY(6px) scale(.985)} to{opacity:1;transform:none} }
.pw-card { animation: pw-in .45s ${EASE} both; }
.pw-stage { transition: background 1.2s ${EASE}; }
@media (prefers-reduced-motion: reduce) { .pw-card, .pw-anim { animation: none !important; } }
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
const Drop = ({ className = 'h-3 w-3' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M12 2.5c3.5 4.4 6.5 7.7 6.5 11.3a6.5 6.5 0 0 1-13 0c0-3.6 3-6.9 6.5-11.3z" fill="currentColor" />
  </svg>
);
const Bowl = ({ className = 'h-3 w-3' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M3 11h18a9 9 0 0 1-18 0z" fill="currentColor" />
    <path d="M8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
  </svg>
);

/* ───────────── состояние одного питомца ───────────── */
function describe(pet: PetState, now: number, music: boolean) {
  const egg = isEggAt(pet, now);
  const live = computeLiveStats(pet, now);
  const grow = stageInfo(pet, now);
  const awake = !pet.sleeping && !egg;
  const hungry = live.hunger < 30;
  const dirty = live.hygiene < 35;
  const happy = live.happiness > 78;
  const mood: 'happy' | 'sleep' | 'hungry' | 'normal' = pet.sleeping ? 'sleep' : hungry ? 'hungry' : happy ? 'happy' : 'normal';
  const eggProgress = egg && typeof pet.hatchAt === 'number' ? Math.min(1, Math.max(0, 1 - (pet.hatchAt - now) / EGG_MS)) : 0;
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
  return { pet, egg, live, grow, awake, hungry, dirty, happy, mood, eggProgress, status, dot };
}
type Info = ReturnType<typeof describe>;

function Stat({ icon, value, from, to, tint, thin = false }: { icon?: ReactNode; value: number; from: string; to: string; tint: string; thin?: boolean }) {
  const v = bar(value);
  const low = v < 30;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      {icon && (
        <span className="grid h-4 w-4 shrink-0 place-items-center" style={{ color: tint }}>
          {icon}
        </span>
      )}
      <div className={`flex-1 overflow-hidden rounded-full bg-white/10 ${thin ? 'h-1' : 'h-1.5'}`}>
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
const STAT_COL = {
  hunger: ['#FFB454', '#FF9440', '#FFB454'],
  happiness: ['#FF8FB5', '#FF6B8B', '#FF6B8B'],
  hygiene: ['#8ED8FF', '#5BB8F5', '#6EC8FF'],
} as const;

const STARS: [number, number, number][] = [[12, 12, 0], [34, 26, 0.6], [66, 10, 1.1], [98, 32, 1.7]];
/** размеры и позиции питомцев в плитке 124×104 */
const LAYOUT: Record<number, { w: number; xs: number[] }> = {
  1: { w: 100, xs: [62] },
  2: { w: 72, xs: [36, 88] },
  3: { w: 56, xs: [24, 62, 100] },
};

export function PetWidget({ cfg, music = false, onOpen }: Props) {
  ensureStyles();
  const now = useNow();
  const slots = useMemo(() => parseSlots(cfg), [cfg.pet_state, cfg.pet_state_2, cfg.pet_state_3]);
  const list = livePets(slots);
  // Питомцев ещё нет (не усыновили) — виджет не показываем
  if (!list.length) return null;
  const infos: Info[] = list.map(({ pet }) => describe(pet, now, music));
  const n = infos.length;
  const solo = n === 1;
  const sleepAll = infos.every((i) => i.pet.sleeping && !i.egg);
  const anyHungry = infos.some((i) => i.awake && i.hungry);
  const lay = LAYOUT[n];
  const first = infos[0];

  const sceneBg = sleepAll
    ? 'linear-gradient(180deg,#171340 0%,#2A2266 62%,#3A2C78 100%)'
    : anyHungry
      ? 'linear-gradient(180deg,#5A3A48 0%,#3C2640 100%)'
      : 'linear-gradient(180deg,#7A5190 0%,#523766 60%,#5E3F58 100%)';

  const Wrap = onOpen ? 'button' : 'div';

  return (
    <Wrap
      {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})}
      className="pw-card group relative flex w-full items-center gap-3 overflow-hidden rounded-3xl bg-plum/75 p-2.5 text-left ring-1 ring-gold/25 backdrop-blur transition-transform duration-200 active:scale-[0.985]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-8 -top-10 h-40 w-40 rounded-full opacity-60 blur-2xl"
        style={{ background: `radial-gradient(circle, ${first.dot}33 0%, transparent 70%)` }}
      />

      {/* сцена */}
      <div className="pw-stage relative h-[104px] w-[124px] shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10" style={{ background: sceneBg }}>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[26px]" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(20,10,30,.38) 100%)' }} />

        {sleepAll && (
          <>
            <svg viewBox="0 0 24 24" className="pw-anim absolute right-2 top-1.5 h-5 w-5" style={{ animation: `pw-float 5s ${EASE} infinite` }} aria-hidden>
              <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="#FFE9A8" />
            </svg>
            {STARS.map(([x, y, d], i) => (
              <span key={i} className="pw-anim absolute h-[3px] w-[3px] rounded-full bg-yellow-100" style={{ left: x, top: y, animation: `pw-twinkle ${2.6 + i * 0.5}s ${EASE} ${d}s infinite` }} />
            ))}
          </>
        )}

        {infos.map((inf, j) => {
          const w = lay.w;
          const h = (w * 205) / 220;
          const cx = lay.xs[j];
          const showHP = music && inf.awake;
          return (
            <div key={j} className="absolute" style={{ left: cx - w / 2, bottom: solo ? 2 : 3, width: w, height: h }}>
              {/* значок состояния над головой */}
              {!inf.egg && (
                <span className="pw-anim absolute -top-1 right-0 z-[3] grid h-4 w-4 place-items-center rounded-full bg-white/90 shadow" style={{ animation: `pw-float 2.2s ${EASE} ${j * 0.3}s infinite`, display: inf.pet.sleeping || inf.hungry || inf.dirty || inf.happy ? undefined : 'none' }}>
                  {inf.pet.sleeping ? <span className="font-hand text-[11px] leading-none font-bold text-indigo-500">z</span> : inf.hungry ? <Bowl className="h-2.5 w-2.5 text-[#C0663A]" /> : inf.dirty ? <Drop className="h-2.5 w-2.5 text-sky-500" /> : <Heart className="h-2.5 w-2.5 text-[#FF6B8B]" />}
                </span>
              )}
              <div className="pw-anim relative h-full w-full" style={showHP ? { animation: `pw-bob ${0.9 + j * 0.07}s ${EASE} infinite`, transformOrigin: '50% 92%', willChange: 'transform' } : undefined}>
                {inf.egg ? (
                  <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full">
                    <PetEgg coat={inf.pet.coat} progress={inf.eggProgress} shake={false} />
                  </div>
                ) : (
                  <CutePetAvatar
                    species={inf.pet.species}
                    coat={inf.pet.coat}
                    accessory={inf.pet.accessory}
                    outfit={inf.pet.outfit}
                    mood={inf.mood}
                    squish={false}
                    stage={inf.grow.stage.id}
                    dirty={inf.dirty}
                    cozy={inf.pet.sleeping}
                    className="h-full w-full"
                  />
                )}
                {showHP && <Headphones species={inf.pet.species} className="h-full w-full" />}
              </div>
            </div>
          );
        })}
      </div>

      {/* информация */}
      <div className="grid min-w-0 flex-1 gap-1.5 pr-1">
        {solo ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-hand text-2xl leading-none text-coral">{first.pet.name}</p>
              {!first.egg && (
                <span className="shrink-0 rounded-full bg-ink/70 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-gold ring-1 ring-gold/20">ур. {first.live.level}</span>
              )}
            </div>
            <p className="flex items-center gap-1.5 truncate text-[11px] text-lilac/70">
              <span className="pw-anim h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: first.dot, boxShadow: `0 0 8px ${first.dot}`, animation: `pw-low 2.4s ${EASE} infinite` }} />
              <span className="truncate">{first.status}</span>
            </p>
            {first.egg ? (
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${Math.round(first.eggProgress * 100)}%`, background: 'linear-gradient(90deg,#FFD58A,#FF9F7A)', transition: `width 900ms ${EASE}` }} />
              </div>
            ) : (
              <div className="grid gap-1.5">
                <Stat icon={<Bowl />} value={first.live.hunger} from={STAT_COL.hunger[0]} to={STAT_COL.hunger[1]} tint={STAT_COL.hunger[2]} />
                <Stat icon={<Heart className="h-3 w-3" />} value={first.live.happiness} from={STAT_COL.happiness[0]} to={STAT_COL.happiness[1]} tint={STAT_COL.happiness[2]} />
                <Stat icon={<Drop />} value={first.live.hygiene} from={STAT_COL.hygiene[0]} to={STAT_COL.hygiene[1]} tint={STAT_COL.hygiene[2]} />
              </div>
            )}
          </>
        ) : (
          <>
            <p className="truncate font-hand text-lg leading-none whitespace-nowrap text-coral">Наши питомцы · {n}</p>
            <div className="grid gap-1.5">
              {infos.map((inf, j) => (
                <div key={j} className="flex items-center gap-1.5">
                  <span className="pw-anim h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: inf.dot, boxShadow: `0 0 6px ${inf.dot}`, animation: `pw-low 2.4s ${EASE} infinite` }} />
                  <span className="w-14 shrink-0 truncate text-[11px] font-semibold text-lilac/90">{inf.pet.name}</span>
                  {inf.egg ? (
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full" style={{ width: `${Math.round(inf.eggProgress * 100)}%`, background: 'linear-gradient(90deg,#FFD58A,#FF9F7A)' }} />
                    </div>
                  ) : (
                    <div className="flex flex-1 items-center gap-1">
                      <Stat thin value={inf.live.hunger} from={STAT_COL.hunger[0]} to={STAT_COL.hunger[1]} tint={STAT_COL.hunger[2]} />
                      <Stat thin value={inf.live.happiness} from={STAT_COL.happiness[0]} to={STAT_COL.happiness[1]} tint={STAT_COL.happiness[2]} />
                      <Stat thin value={inf.live.hygiene} from={STAT_COL.hygiene[0]} to={STAT_COL.hygiene[1]} tint={STAT_COL.hygiene[2]} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {onOpen && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-lilac/40 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden>
          <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </Wrap>
  );
}
