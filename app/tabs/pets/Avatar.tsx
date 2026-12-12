import { memo, type ReactNode, useRef } from 'react';
import { ensurePetMotion } from './petMotion';
import { HATS } from './items';
import { COATS } from './species';
import { type AccessoryId, type CoatId, type OutfitId, type Species } from './types';

/* ───────────────────── ОБЪЁМНЫЙ SVG ПИТОМЕЦ ───────────────────── */
// У каждого вида свой силуэт: голова, уши, тело, лапы, хвост, глаза, нос и рот.
// Окрас (coat) только перекрашивает, форма зависит от species.

export const mirrorX = (x: number) => 220 - x;

export type EyeKind = 'cat' | 'fox' | 'dog' | 'bead' | 'panda';
export const EYES: Record<Species, { kind: EyeKind; x: number; y: number; r: number; iris: [string, string] }> = {
  cat: { kind: 'cat', x: 87, y: 83, r: 9, iris: ['#D8F59A', '#4E9A55'] },
  dog: { kind: 'dog', x: 87, y: 83, r: 8.5, iris: ['#B07A4F', '#4A2C1C'] },
  bunny: { kind: 'bead', x: 89, y: 86, r: 10, iris: ['#6B4A5E', '#1F141B'] },
  fox: { kind: 'fox', x: 88, y: 84, r: 9.5, iris: ['#FFE08A', '#D98A1C'] },
  penguin: { kind: 'bead', x: 95, y: 85, r: 7.5, iris: ['#5A4A66', '#160F1A'] },
  bear: { kind: 'bead', x: 89, y: 84, r: 7, iris: ['#6B4A3E', '#1F141B'] },
  panda: { kind: 'panda', x: 88, y: 85, r: 5.5, iris: ['#5A4A66', '#160F1A'] },
  hamster: { kind: 'bead', x: 90, y: 84, r: 8.5, iris: ['#6B4A5E', '#1F141B'] },
};

export const BLUSH: Record<Species, { x: number; y: number }> = {
  cat: { x: 73, y: 94 },
  dog: { x: 74, y: 95 },
  bunny: { x: 78, y: 99 },
  fox: { x: 80, y: 97 },
  penguin: { x: 84, y: 100 },
  bear: { x: 74, y: 96 },
  panda: { x: 76, y: 102 },
  hamster: { x: 74, y: 104 },
};

// Пингвин и панда перекрашиваются по-своему: у пингвина окрас = цвет спинки, у панды = цвет пятен
export const PENGUIN_COLORS: Record<CoatId, [string, string]> = {
  cream: ['#4D4A63', '#221F33'], // классический чёрный
  ginger: ['#FFB15C', '#D9772A'], // золотистый
  choco: ['#8A6249', '#4E3322'], // шоколадный
  gray: ['#8FA3C2', '#4F5F80'], // голубой
};
export const PANDA_DARK: Record<CoatId, string> = {
  cream: '#2B2430',
  ginger: '#8A3B17',
  choco: '#4A2E1C',
  gray: '#3B4252',
};

/* ───────────────────── ОДЕЖДА (слои SVG, обрезаются по форме тела) ───────────────────── */
export const FOAM: [number, number, number][] = [
  [110, 62, 16], [84, 70, 11], [138, 68, 12], [100, 40, 9], [124, 44, 10], [110, 122, 15], [80, 142, 13],
  [142, 144, 13], [100, 164, 12], [124, 168, 11], [66, 122, 9], [154, 124, 9], [92, 100, 10], [130, 102, 9],
];

/** Плащ рисуется ЗА телом */
export function OutfitBack({ outfit }: { outfit: OutfitId }) {
  if (outfit !== 'cape') return null;
  return (
    <g>
      <path d="M 70 112 Q 34 152 40 192 L 180 192 Q 186 152 150 112 Z" fill="#E5395C" />
      <path d="M 78 120 Q 52 154 56 188 L 164 188 Q 168 154 142 120 Z" fill="#FF6B8B" opacity="0.55" />
    </g>
  );
}

/** Одежда поверх тела: clip = id clipPath с формой тела текущего вида */
export function OutfitFront({ outfit, clip }: { outfit: OutfitId; clip: string }) {
  const cp = `url(#${clip})`;
  switch (outfit) {
    case 'tee':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="54" fill="#5BB8FF" />
            {[124, 134, 144, 154].map((y) => (
              <rect key={y} x="40" y={y} width="140" height="4" fill="#FFFFFF" opacity="0.5" />
            ))}
            <rect x="40" y="165" width="140" height="3.5" fill="#3C97E0" />
          </g>
          <path d="M 90 114 Q 110 129 130 114" fill="none" stroke="#3C97E0" strokeWidth="4.5" strokeLinecap="round" />
        </g>
      );
    case 'hoodie':
      return (
        <g>
          <ellipse cx="110" cy="119" rx="36" ry="11" fill="#8E7CFF" />
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#A594FF" />
            <path d="M 76 158 L 144 158 L 150 182 L 70 182 Z" fill="#8E7CFF" />
            <path d="M 76 158 L 144 158" stroke="#7967E6" strokeWidth="2" />
          </g>
          <path d="M 100 124 L 100 142 M 120 124 L 120 142" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="100" cy="143" r="2.4" fill="#FFFFFF" />
          <circle cx="120" cy="143" r="2.4" fill="#FFFFFF" />
        </g>
      );
    case 'sweater':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#FF8FA3" />
            {[140, 154].map((y) => (
              <path
                key={y}
                d={`M 40 ${y} ${Array.from({ length: 14 }, (_, i) => `L ${50 + i * 10} ${y + (i % 2 ? 0 : -8)}`).join(' ')}`}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinejoin="round"
                opacity="0.9"
              />
            ))}
            {[[84, 128], [136, 128], [96, 170], [124, 170]].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill="#FFE0E6" />
            ))}
            <rect x="40" y="174" width="140" height="8" fill="#E56E85" />
          </g>
          <path d="M 88 114 Q 110 130 132 114" fill="none" stroke="#E56E85" strokeWidth="6" strokeLinecap="round" />
        </g>
      );
    case 'dress':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="24" fill="#FF9EC0" />
          </g>
          <path d="M 72 134 Q 110 144 148 134 L 162 178 Q 110 190 58 178 Z" fill="#FF7FB0" />
          <path d="M 72 134 Q 110 144 148 134" fill="none" stroke="#E5629A" strokeWidth="3" />
          {[66, 80, 94, 108, 122, 136, 150].map((x) => (
            <circle key={x} cx={x} cy="181" r="6.5" fill="#FF7FB0" />
          ))}
          {[[84, 156], [110, 164], [136, 156], [96, 174], [124, 174]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill="#FFE0EC" />
          ))}
          <path d="M 110 139 L 98 132 L 98 146 Z M 110 139 L 122 132 L 122 146 Z" fill="#FFD58A" />
          <circle cx="110" cy="139" r="3" fill="#E5A82A" />
          <path d="M 90 114 Q 110 128 130 114" fill="none" stroke="#E5629A" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'overalls':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="50" fill="#FFE08A" />
            <rect x="40" y="158" width="140" height="34" fill="#5E8DF0" />
            <rect x="88" y="130" width="44" height="34" rx="4" fill="#5E8DF0" />
            <path d="M 40 158 L 180 158" stroke="#4A74D4" strokeWidth="2" />
          </g>
          <path d="M 90 132 L 84 114 M 130 132 L 136 114" stroke="#5E8DF0" strokeWidth="6" strokeLinecap="round" />
          <circle cx="91" cy="136" r="3" fill="#FFD58A" />
          <circle cx="129" cy="136" r="3" fill="#FFD58A" />
          <rect x="99" y="144" width="22" height="12" rx="3" fill="none" stroke="#4A74D4" strokeWidth="1.6" strokeDasharray="3 2" />
        </g>
      );
    case 'sailor':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#FFFFFF" />
            {[146, 156, 166, 176].map((y) => (
              <rect key={y} x="40" y={y} width="140" height="3.2" fill="#2B4B8C" opacity="0.85" />
            ))}
          </g>
          <path d="M 78 114 L 110 146 L 142 114 L 142 123 L 110 156 L 78 123 Z" fill="#2B4B8C" />
          <path d="M 86 118 L 110 142 M 134 118 L 110 142" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M 110 146 L 102 160 L 110 156 L 118 160 Z" fill="#E5395C" />
        </g>
      );
    case 'pajamas':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="74" fill="#A9B8FF" />
            {[[76, 134, 2.6], [96, 152, 2], [128, 140, 2.6], [142, 158, 2], [84, 170, 2], [112, 174, 2.6], [134, 178, 2]].map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#FFF6B0" />
            ))}
            <path d="M 100 146 a 8 8 0 1 0 9 10 a 6.5 6.5 0 1 1 -9 -10 z" fill="#FFF6B0" />
          </g>
          <path d="M 90 114 Q 110 129 130 114" fill="none" stroke="#7E90F0" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="110" cy="132" r="1.8" fill="#7E90F0" />
        </g>
      );
    case 'puffer':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="112" width="140" height="80" fill="#FF7A59" />
            {[127, 141, 155, 169].map((y) => (
              <path key={y} d={`M 40 ${y} Q 110 ${y + 5} 180 ${y}`} stroke="#E4593A" strokeWidth="2.6" fill="none" />
            ))}
            <path d="M 110 120 L 110 190" stroke="#FFD1C4" strokeWidth="2" strokeDasharray="3 3" />
          </g>
          <rect x="80" y="108" width="60" height="16" rx="8" fill="#FF7A59" stroke="#E4593A" strokeWidth="2" />
        </g>
      );
    case 'tux':
      return (
        <g>
          <g clipPath={cp}>
            <rect x="40" y="114" width="140" height="80" fill="#2A2733" />
            <path d="M 92 114 L 110 156 L 128 114 Z" fill="#FFFFFF" />
            <path d="M 92 114 L 104 150 M 128 114 L 116 150" stroke="#4A4658" strokeWidth="2.5" />
            <circle cx="110" cy="148" r="1.8" fill="#2A2733" />
            <circle cx="110" cy="158" r="1.8" fill="#2A2733" />
          </g>
          <path d="M 110 124 L 94 116 L 94 132 Z M 110 124 L 126 116 L 126 132 Z" fill="#E5395C" />
          <circle cx="110" cy="124" r="3.2" fill="#C42848" />
        </g>
      );
    case 'raincoat':
      return (
        <g>
          <ellipse cx="110" cy="119" rx="38" ry="12" fill="#FFC21F" />
          <g clipPath={cp}>
            <rect x="40" y="112" width="140" height="80" fill="#FFD23F" />
            <rect x="40" y="170" width="140" height="4" fill="#FFFFFF" opacity="0.75" />
            <path d="M 110 122 L 110 190" stroke="#D99B00" strokeWidth="1.6" />
          </g>
          {[134, 148, 162].map((y) => (
            <circle key={y} cx="110" cy={y} r="3" fill="#D99B00" />
          ))}
        </g>
      );
    case 'ring':
      return (
        <g>
          <ellipse cx="110" cy="160" rx="54" ry="15" fill="none" stroke="#FF5A5F" strokeWidth="13" />
          <ellipse cx="110" cy="160" rx="54" ry="15" fill="none" stroke="#FFFFFF" strokeWidth="13" strokeDasharray="22 22" />
          <ellipse cx="110" cy="156" rx="54" ry="13" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" />
        </g>
      );
    case 'cape':
      return (
        <g>
          <path d="M 84 116 Q 110 128 136 116" fill="none" stroke="#FFD58A" strokeWidth="3.2" />
          <circle cx="84" cy="116" r="4" fill="#FFD58A" stroke="#D99B26" />
          <circle cx="136" cy="116" r="4" fill="#FFD58A" stroke="#D99B26" />
          <path
            d="M 110 138 l 4.5 9 l 10 1.4 l -7.3 7 l 1.8 10 l -9 -4.8 l -9 4.8 l 1.8 -10 l -7.3 -7 l 10 -1.4 z"
            fill="#FFD58A"
            stroke="#D99B26"
            strokeWidth="1"
          />
        </g>
      );
    default:
      return null;
  }
}

/** Шапки и колпаки — центр в точке (0,0) на макушке */
export function HatArt({ id }: { id: AccessoryId }) {
  switch (id) {
    case 'beanie':
      return (
        <g>
          <path d="M -24 8 C -26 -22, 26 -22, 24 8 Z" fill="#7C9CFF" stroke="#5B78E6" strokeWidth="1.5" />
          {[-16, -8, 0, 8, 16].map((x) => (
            <line key={x} x1={x} y1={-14 + Math.abs(x) / 3} x2={x} y2="2" stroke="#5B78E6" strokeWidth="1.5" opacity="0.5" />
          ))}
          <rect x="-26" y="2" width="52" height="10" rx="5" fill="#9DB5FF" stroke="#5B78E6" strokeWidth="1.5" />
          <circle cx="0" cy="-21" r="6" fill="#FFFFFF" stroke="#D7E0FF" />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M -21 7 C -21 -16, 21 -16, 21 7 Z" fill="#FF6B6B" stroke="#D84A4A" strokeWidth="1.5" />
          <path d="M 6 5 Q 34 1 38 10 Q 18 13 6 9 Z" fill="#D84A4A" />
          <circle cx="0" cy="-12" r="2.6" fill="#FFD58A" />
        </g>
      );
    case 'party':
      return (
        <g transform="rotate(-12)">
          <path d="M 0 -36 L -15 7 L 15 7 Z" fill="#FF8AD8" stroke="#E25FB8" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M -9 -12 L 8 -16 M -12 -2 L 11 -7" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.8" />
          <circle cx="0" cy="-37" r="4.5" fill="#FFE27A" />
        </g>
      );
    case 'chef':
      return (
        <g>
          <circle cx="-13" cy="-9" r="11" fill="#FFFFFF" stroke="#E6DDD2" />
          <circle cx="13" cy="-9" r="11" fill="#FFFFFF" stroke="#E6DDD2" />
          <circle cx="0" cy="-17" r="13" fill="#FFFFFF" stroke="#E6DDD2" />
          <rect x="-18" y="-2" width="36" height="11" rx="3" fill="#FFFFFF" stroke="#E6DDD2" />
        </g>
      );
    case 'straw':
      return (
        <g>
          <ellipse cx="0" cy="5" rx="36" ry="8" fill="#F2D18B" stroke="#C9A24E" strokeWidth="1.5" />
          <path d="M -19 5 C -19 -16, 19 -16, 19 5 Z" fill="#F7DD9E" stroke="#C9A24E" strokeWidth="1.5" />
          <rect x="-19" y="-3" width="38" height="6" fill="#FF6B8B" />
          <circle cx="12" cy="-1" r="3.2" fill="#FFFFFF" />
        </g>
      );
    case 'wizard':
      return (
        <g>
          <path d="M -23 7 L 2 -44 L 23 7 Z" fill="#6A4FD6" stroke="#4A33A8" strokeWidth="1.5" strokeLinejoin="round" />
          <ellipse cx="0" cy="7" rx="32" ry="7" fill="#5A3FC0" stroke="#4A33A8" strokeWidth="1.5" />
          {[[-2, -22, 2.6], [8, -8, 2], [-10, -4, 2.2]].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#FFD58A" />
          ))}
          <rect x="-21" y="-2" width="42" height="5" fill="#FFD58A" opacity="0.9" />
        </g>
      );
    default:
      return null;
  }
}

export type Stage = 'baby' | 'kid' | 'adult';

function CutePetAvatarBase({
  species,
  coat,
  accessory,
  outfit = 'none',
  mood,
  squish,
  stage = 'adult',
  foam = 0,
  dirty = false,
  cozy = false,
  className = 'mx-auto h-52 w-56',
  still = false,
}: {
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit?: OutfitId;
  mood: 'happy' | 'love' | 'sleep' | 'hungry' | 'normal' | 'eat';
  squish: boolean;
  stage?: Stage;
  /** 0..1 — сколько пены на питомце (купание) */
  foam?: number;
  /** грязные пятнышки и запах */
  dirty?: boolean;
  /** ночной колпачок (когда лежит в кроватке) */
  cozy?: boolean;
  /** размеры обёртки (по умолчанию 224×208) */
  className?: string;
  /** без собственного дыхания (когда им управляет родитель) */
  still?: boolean;
}) {
  ensurePetMotion();
  // Уникальные id градиентов: иначе несколько аватаров на странице берут цвета у первого SVG
  const uid = useRef(`pet${Math.random().toString(36).slice(2, 9)}`).current;
  const g = (n: string) => `${uid}-${n}`;
  const url = (n: string) => `url(#${g(n)})`;

  const p = COATS[coat];
  const s = species;
  const joyful = mood === 'happy' || mood === 'love' || mood === 'eat';
  const white = '#FFFDF9';
  const dark = '#2A1B24';
  const foxDark = '#3B2820';
  const pandaDark = PANDA_DARK[coat];

  let bodyTop = p.mainTop;
  let bodyBottom = p.mainBottom;
  let edge = p.earOuter;
  if (s === 'fox' && coat === 'ginger') {
    bodyTop = '#FF8C42';
    bodyBottom = '#C94E18';
  } else if (s === 'penguin') {
    [bodyTop, bodyBottom] = PENGUIN_COLORS[coat];
    edge = bodyBottom;
  } else if (s === 'panda') {
    bodyTop = '#FFFFFF';
    bodyBottom = '#E4DFEA';
    edge = '#CFC8D8';
  }
  const bellyFill = ['fox', 'dog', 'penguin', 'panda'].includes(s) ? white : p.belly;
  const eye = EYES[s];
  const eyeXs = [eye.x, mirrorX(eye.x)];
  const blush = BLUSH[s];
  const lineCol = s === 'panda' ? '#FFFFFF' : '#3A2631';

  /* ── ХВОСТ ── */
  const tailOrigin: Record<Species, string> = {
    cat: '146px 166px',
    fox: '142px 160px',
    dog: '150px 154px',
    bunny: '152px 152px',
    penguin: '140px 176px',
    bear: '150px 160px',
    panda: '150px 160px',
    hamster: '150px 160px',
  };
  let tail: ReactNode = null;
  if (s === 'cat') {
    const d = 'M 146 166 C 184 166, 192 136, 180 114 C 172 100, 180 86, 192 92';
    tail = (
      <g>
        <path d={d} fill="none" stroke={url('body')} strokeWidth="14" strokeLinecap="round" />
        <path d={d} fill="none" stroke={p.accent} strokeWidth="14" strokeDasharray="4 10" opacity="0.4" />
      </g>
    );
  } else if (s === 'fox') {
    tail = (
      <g>
        <path d="M 138 162 C 190 170, 214 128, 198 92 C 186 68, 154 80, 148 122 Z" fill={url('body')} />
        <path d="M 198 92 C 192 74, 172 74, 164 88 C 174 98, 188 102, 202 104 C 202 99, 200 95, 198 92 Z" fill={white} />
      </g>
    );
  } else if (s === 'dog') {
    tail = (
      <g>
        <ellipse cx="156" cy="146" rx="15" ry="11" transform="rotate(-28 156 146)" fill={url('body')} />
        <ellipse cx="163" cy="141" rx="7" ry="5.5" transform="rotate(-28 163 141)" fill={white} />
      </g>
    );
  } else if (s === 'bunny') {
    tail = (
      <g>
        <circle cx="154" cy="152" r="15" fill={white} />
        <circle cx="160" cy="146" r="8" fill="#FFFFFF" />
      </g>
    );
  } else if (s === 'penguin') {
    tail = <path d="M 132 174 L 156 182 L 136 184 Z" fill={bodyBottom} stroke={bodyBottom} strokeWidth="4" strokeLinejoin="round" />;
  } else if (s === 'bear' || s === 'panda') {
    tail = <circle cx="153" cy="160" r="9" fill={s === 'panda' ? '#FFFFFF' : bodyBottom} />;
  }

  /* ── ТЕЛО ── */
  const BODY: Record<Species, string> = {
    dog: 'M 56 158 C 54 128, 78 112, 110 112 C 142 112, 166 128, 164 158 C 162 176, 140 183, 110 183 C 80 183, 58 176, 56 158 Z',
    bunny: 'M 66 150 C 66 122, 86 110, 110 110 C 134 110, 154 122, 154 150 C 154 172, 136 183, 110 183 C 84 183, 66 172, 66 150 Z',
    fox: 'M 74 154 C 72 126, 88 110, 110 110 C 132 110, 148 126, 146 154 C 144 174, 130 182, 110 182 C 90 182, 76 174, 74 154 Z',
    cat: 'M 66 152 C 64 124, 82 108, 110 108 C 138 108, 156 124, 154 152 C 152 174, 134 182, 110 182 C 86 182, 68 174, 66 152 Z',
    penguin: 'M 68 150 C 64 118, 82 100, 110 100 C 138 100, 156 118, 152 150 C 150 172, 134 182, 110 182 C 86 182, 70 172, 68 150 Z',
    bear: 'M 58 154 C 56 124, 80 108, 110 108 C 140 108, 164 124, 162 154 C 160 175, 138 183, 110 183 C 82 183, 60 175, 58 154 Z',
    panda: 'M 58 154 C 56 124, 80 108, 110 108 C 140 108, 164 124, 162 154 C 160 175, 138 183, 110 183 C 82 183, 60 175, 58 154 Z',
    hamster: 'M 60 152 C 58 122, 82 110, 110 110 C 138 110, 162 122, 160 152 C 160 175, 138 184, 110 184 C 82 184, 60 175, 60 152 Z',
  };

  let hindFeet: ReactNode;
  if (s === 'bunny') {
    hindFeet = (
      <g>
        <ellipse cx="76" cy="178" rx="24" ry="8.5" fill={bodyBottom} />
        <ellipse cx="144" cy="178" rx="24" ry="8.5" fill={bodyBottom} />
        <ellipse cx="68" cy="179" rx="12" ry="5" fill={white} />
        <ellipse cx="152" cy="179" rx="12" ry="5" fill={white} />
        {[62, 68, 74, 146, 152, 158].map((x) => (
          <circle key={x} cx={x} cy="178.5" r="1.6" fill={p.earInner} />
        ))}
      </g>
    );
  } else if (s === 'penguin') {
    hindFeet = (
      <g fill="#FFA94D" stroke="#F08A2C" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M 80 176 L 74 186 L 84 183 L 90 188 L 94 182 L 100 186 L 98 176 Z" />
        <path d="M 140 176 L 146 186 L 136 183 L 130 188 L 126 182 L 120 186 L 122 176 Z" />
      </g>
    );
  } else if (s === 'hamster') {
    hindFeet = (
      <g>
        <ellipse cx="80" cy="180" rx="11" ry="6" fill={p.earInner} />
        <ellipse cx="140" cy="180" rx="11" ry="6" fill={p.earInner} />
      </g>
    );
  } else if (s === 'dog') {
    hindFeet = (
      <g>
        <ellipse cx="70" cy="178" rx="17" ry="8" fill={bodyBottom} />
        <ellipse cx="150" cy="178" rx="17" ry="8" fill={bodyBottom} />
        <ellipse cx="68" cy="179" rx="10" ry="5" fill={white} />
        <ellipse cx="152" cy="179" rx="10" ry="5" fill={white} />
      </g>
    );
  } else {
    const footCol = s === 'fox' ? foxDark : s === 'panda' ? pandaDark : bodyBottom;
    hindFeet = (
      <g>
        <ellipse cx="76" cy="176" rx={s === 'bear' || s === 'panda' ? 18 : 15} ry="10" fill={footCol} />
        <ellipse cx="144" cy="176" rx={s === 'bear' || s === 'panda' ? 18 : 15} ry="10" fill={footCol} />
        {s === 'cat' && (
          <>
            <ellipse cx="76" cy="177" rx="9" ry="5.5" fill={bellyFill} opacity="0.75" />
            <ellipse cx="144" cy="177" rx="9" ry="5.5" fill={bellyFill} opacity="0.75" />
          </>
        )}
        {s === 'bear' && (
          <>
            <ellipse cx="74" cy="177" rx="9" ry="5.5" fill={p.belly} />
            <ellipse cx="146" cy="177" rx="9" ry="5.5" fill={p.belly} />
          </>
        )}
      </g>
    );
  }

  let belly: ReactNode = null;
  if (s === 'dog') {
    belly = (
      <path
        d="M 84 116 L 136 116 C 142 132, 140 160, 132 172 C 124 180, 96 180, 88 172 C 80 160, 78 132, 84 116 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'fox') {
    belly = (
      <path
        d="M 92 118 C 100 126, 120 126, 128 118 C 136 134, 134 164, 124 174 C 116 180, 104 180, 96 174 C 86 164, 84 134, 92 118 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'penguin') {
    belly = (
      <path
        d="M 80 150 C 78 124, 92 112, 110 112 C 128 112, 142 124, 140 150 C 140 170, 128 180, 110 180 C 92 180, 80 170, 80 150 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'panda') {
    // Тёмная «жилетка» через плечи
    belly = (
      <path d="M 60 146 C 58 122, 82 108, 110 108 C 138 108, 162 122, 160 146 C 144 136, 76 136, 60 146 Z" fill={pandaDark} />
    );
  } else if (s === 'hamster' || s === 'bear') {
    belly = <ellipse cx="110" cy="154" rx={s === 'hamster' ? 34 : 30} ry="26" fill={url('belly')} />;
  } else {
    belly = (
      <path
        d="M 83 153 C 83 132, 95 121, 110 121 C 125 121, 137 132, 137 153 C 137 169, 125 177, 110 177 C 95 177, 83 169, 83 153 Z"
        fill={url('belly')}
      />
    );
  }

  let frontPaws: ReactNode;
  if (s === 'bunny') {
    frontPaws = (
      <g>
        <ellipse cx="97" cy="168" rx="9" ry="10" fill={url('body')} />
        <ellipse cx="123" cy="168" rx="9" ry="10" fill={url('body')} />
        <ellipse cx="97" cy="174" rx="6" ry="3.5" fill={white} />
        <ellipse cx="123" cy="174" rx="6" ry="3.5" fill={white} />
      </g>
    );
  } else if (s === 'dog') {
    frontPaws = (
      <g>
        <rect x="84" y="160" width="19" height="22" rx="9" fill={url('body')} />
        <rect x="117" y="160" width="19" height="22" rx="9" fill={url('body')} />
        <ellipse cx="93.5" cy="178" rx="8" ry="4.5" fill={white} />
        <ellipse cx="126.5" cy="178" rx="8" ry="4.5" fill={white} />
      </g>
    );
  } else if (s === 'fox') {
    frontPaws = (
      <g>
        <rect x="90" y="142" width="14" height="38" rx="7" fill={url('body')} />
        <rect x="116" y="142" width="14" height="38" rx="7" fill={url('body')} />
        <rect x="90" y="162" width="14" height="18" rx="7" fill={foxDark} />
        <rect x="116" y="162" width="14" height="18" rx="7" fill={foxDark} />
      </g>
    );
  } else if (s === 'penguin') {
    // Крылышки-ласты по бокам, машут когда радуется
    frontPaws = (
      <g>
        <g style={{ transformOrigin: '72px 122px', animation: joyful ? 'pet-flap-l 0.7s cubic-bezier(.37,0,.63,1) infinite' : undefined }}>
          <ellipse cx="66" cy="144" rx="9" ry="26" transform="rotate(20 66 144)" fill={url('body')} />
        </g>
        <g style={{ transformOrigin: '148px 122px', animation: joyful ? 'pet-flap-r 0.7s cubic-bezier(.37,0,.63,1) infinite' : undefined }}>
          <ellipse cx="154" cy="144" rx="9" ry="26" transform="rotate(-20 154 144)" fill={url('body')} />
        </g>
      </g>
    );
  } else if (s === 'hamster') {
    // Крошечные ладошки прижаты к груди
    frontPaws = (
      <g>
        <ellipse cx="98" cy="136" rx="7" ry="6" fill={p.earInner} />
        <ellipse cx="122" cy="136" rx="7" ry="6" fill={p.earInner} />
      </g>
    );
  } else {
    const pawFill = s === 'panda' ? pandaDark : url('body');
    frontPaws = (
      <g>
        <rect x="84" y="144" width="19" height="35" rx="9.5" fill={pawFill} />
        <rect x="117" y="144" width="19" height="35" rx="9.5" fill={pawFill} />
        {s === 'cat' && (
          <>
            <ellipse cx="93.5" cy="175" rx="7" ry="4.5" fill={bellyFill} />
            <ellipse cx="126.5" cy="175" rx="7" ry="4.5" fill={bellyFill} />
            <g stroke={p.accent} strokeWidth="1.4" strokeLinecap="round" opacity="0.6">
              <line x1="91" y1="174" x2="91" y2="178" />
              <line x1="96" y1="174" x2="96" y2="178" />
              <line x1="124" y1="174" x2="124" y2="178" />
              <line x1="129" y1="174" x2="129" y2="178" />
            </g>
          </>
        )}
        {s === 'bear' && (
          <>
            <ellipse cx="93.5" cy="174" rx="6" ry="4" fill={p.accent} opacity="0.55" />
            <ellipse cx="126.5" cy="174" rx="6" ry="4" fill={p.accent} opacity="0.55" />
          </>
        )}
      </g>
    );
  }

  /* ── УШИ ── */
  const earAnim = (side: 'l' | 'r', o: string, dur: string) => ({
    transformOrigin: o,
    animation: `pet-ear-${side} ${dur} linear infinite`,
  });
  let ears: ReactNode = null;
  if (s === 'cat') {
    ears = (
      <g>
        <g style={earAnim('l', '76px 64px', '4.5s')}>
          <path d="M 64 72 L 58 32 L 94 52 Z" fill={edge} stroke={edge} strokeWidth="6" strokeLinejoin="round" />
          <path d="M 67 66 L 63 39 L 87 53 Z" fill={url('ear')} />
          <path d="M 66 56 L 72 52 M 67 61 L 74 56" stroke={white} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
        </g>
        <g style={earAnim('r', '144px 64px', '5.2s')}>
          <path d="M 156 72 L 162 32 L 126 52 Z" fill={edge} stroke={edge} strokeWidth="6" strokeLinejoin="round" />
          <path d="M 153 66 L 157 39 L 133 53 Z" fill={url('ear')} />
          <path d="M 154 56 L 148 52 M 153 61 L 146 56" stroke={white} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
        </g>
      </g>
    );
  } else if (s === 'fox') {
    ears = (
      <g>
        {[
          { side: 'l' as const, o: '75px 64px', d: '4.2s', m: (x: number) => x },
          { side: 'r' as const, o: '145px 64px', d: '4.8s', m: mirrorX },
        ].map(({ side, o, d, m }) => (
          <g key={side} style={earAnim(side, o, d)}>
            <path d={`M ${m(64)} 72 L ${m(54)} 16 L ${m(98)} 50 Z`} fill={bodyBottom} stroke={bodyBottom} strokeWidth="6" strokeLinejoin="round" />
            <path d={`M ${m(54)} 16 L ${m(57)} 34 L ${m(68)} 27 Z`} fill={foxDark} stroke={foxDark} strokeWidth="6" strokeLinejoin="round" />
            <path d={`M ${m(68)} 66 L ${m(62)} 34 L ${m(90)} 52 Z`} fill="#FFF3E6" />
          </g>
        ))}
      </g>
    );
  } else if (s === 'dog') {
    ears = (
      <g>
        {[
          { side: 'l' as const, o: '74px 66px', d: '3.9s', m: (x: number) => x },
          { side: 'r' as const, o: '146px 66px', d: '4.4s', m: mirrorX },
        ].map(({ side, o, d, m }) => (
          <g key={side} style={earAnim(side, o, d)}>
            <path d={`M ${m(60)} 80 C ${m(42)} 54, ${m(44)} 14, ${m(62)} 12 C ${m(80)} 12, ${m(96)} 40, ${m(98)} 58 Z`} fill={edge} />
            <path d={`M ${m(65)} 72 C ${m(52)} 52, ${m(54)} 24, ${m(64)} 23 C ${m(76)} 23, ${m(86)} 42, ${m(89)} 57 Z`} fill={url('ear')} />
          </g>
        ))}
      </g>
    );
  } else if (s === 'bunny') {
    ears = (
      <g>
        <g style={earAnim('l', '88px 60px', '3.6s')}>
          <path d="M 80 64 C 70 40, 70 4, 86 2 C 102 2, 102 40, 98 64 Z" fill={url('head')} />
          <path d="M 84 58 C 78 40, 78 12, 87 11 C 96 11, 95 40, 93 58 Z" fill={url('ear')} />
        </g>
        <g style={earAnim('r', '132px 60px', '4.1s')}>
          <path d="M 122 62 C 120 34, 132 14, 148 18 C 164 22, 170 44, 162 60 C 158 52, 150 40, 140 42 C 136 48, 138 56, 140 62 Z" fill={url('head')} />
          <path d="M 128 56 C 128 36, 136 25, 147 27 C 157 30, 161 42, 158 50 C 152 42, 144 34, 134 38 C 131 44, 132 50, 133 56 Z" fill={url('ear')} />
        </g>
      </g>
    );
  } else if (s === 'bear' || s === 'panda') {
    const outer = s === 'panda' ? pandaDark : edge;
    const inner = s === 'panda' ? '#4A3F4F' : p.belly;
    ears = (
      <g>
        <g style={earAnim('l', '70px 62px', '4.6s')}>
          <circle cx="68" cy="58" r="17" fill={outer} />
          <circle cx="69" cy="60" r="9" fill={inner} opacity={s === 'panda' ? 0.6 : 1} />
        </g>
        <g style={earAnim('r', '150px 62px', '5.1s')}>
          <circle cx="152" cy="58" r="17" fill={outer} />
          <circle cx="151" cy="60" r="9" fill={inner} opacity={s === 'panda' ? 0.6 : 1} />
        </g>
      </g>
    );
  } else if (s === 'hamster') {
    ears = (
      <g>
        <g style={earAnim('l', '74px 64px', '3.4s')}>
          <circle cx="72" cy="60" r="12" fill={edge} />
          <circle cx="73" cy="61" r="7" fill={url('ear')} />
        </g>
        <g style={earAnim('r', '146px 64px', '3.9s')}>
          <circle cx="148" cy="60" r="12" fill={edge} />
          <circle cx="147" cy="61" r="7" fill={url('ear')} />
        </g>
      </g>
    );
  }

  /* ── ГОЛОВА ── */
  const HEAD: Record<Species, string> = {
    fox: 'M 54 80 C 58 54, 82 44, 110 44 C 138 44, 162 54, 166 80 L 172 92 L 158 96 C 146 106, 126 114, 110 124 C 94 114, 74 106, 62 96 L 48 92 Z',
    dog: 'M 56 86 C 56 58, 80 46, 110 46 C 140 46, 164 58, 164 86 C 166 106, 146 116, 110 116 C 74 116, 54 106, 56 86 Z',
    bunny: 'M 64 92 C 62 66, 84 54, 110 54 C 136 54, 158 66, 156 92 C 158 110, 140 120, 110 120 C 80 120, 62 110, 64 92 Z',
    cat: 'M 60 88 C 60 60, 82 48, 110 48 C 138 48, 160 60, 160 88 C 164 106, 146 118, 110 118 C 74 118, 56 106, 60 88 Z',
    penguin: 'M 64 88 C 64 60, 84 46, 110 46 C 136 46, 156 60, 156 88 C 158 108, 140 120, 110 120 C 80 120, 62 108, 64 88 Z',
    bear: 'M 58 90 C 58 62, 82 50, 110 50 C 138 50, 162 62, 162 90 C 164 110, 146 120, 110 120 C 74 120, 56 110, 58 90 Z',
    panda: 'M 58 90 C 58 62, 82 50, 110 50 C 138 50, 162 62, 162 90 C 164 110, 146 120, 110 120 C 74 120, 56 110, 58 90 Z',
    hamster: 'M 56 94 C 54 66, 82 54, 110 54 C 138 54, 166 66, 164 94 C 168 114, 146 124, 110 124 C 74 124, 52 114, 56 94 Z',
  };

  let faceMarks: ReactNode = null;
  if (s === 'fox') {
    faceMarks = (
      <path
        d="M 50 90 C 66 88, 90 94, 110 104 C 130 94, 154 88, 170 90 L 158 96 C 146 106, 126 114, 110 124 C 94 114, 74 106, 62 96 Z"
        fill={white}
      />
    );
  } else if (s === 'dog') {
    faceMarks = (
      <>
        <path d="M 103 58 Q 110 52 117 58 L 116 88 L 104 88 Z" fill={white} />
        <path
          d="M 58 92 C 66 86, 80 88, 90 94 C 98 90, 104 88, 110 88 C 116 88, 122 90, 130 94 C 140 88, 154 86, 162 92 C 162 108, 144 116, 110 116 C 76 116, 58 108, 58 92 Z"
          fill={white}
        />
        <ellipse cx="110" cy="101" rx="24" ry="15" fill={white} />
        {[97, 100, 120, 123].map((x, i) => (
          <circle key={x} cx={x} cy={i % 3 === 0 ? 100 : 104} r="1.1" fill={p.accent} opacity="0.5" />
        ))}
      </>
    );
  } else if (s === 'cat') {
    faceMarks = (
      <>
        <g stroke={p.accent} strokeWidth="3" strokeLinecap="round" opacity="0.55" fill="none">
          <path d="M 98 64 L 102 54 L 110 62 L 118 54 L 122 64" strokeLinejoin="round" />
          <path d="M 60 84 L 70 86 M 61 92 L 70 92" />
          <path d="M 160 84 L 150 86 M 159 92 L 150 92" />
        </g>
        <ellipse cx="110" cy="99" rx="20" ry="12" fill={url('belly')} opacity="0.92" />
      </>
    );
  } else if (s === 'bunny') {
    faceMarks = (
      <>
        <circle cx="102" cy="102" r="9.5" fill={url('belly')} />
        <circle cx="118" cy="102" r="9.5" fill={url('belly')} />
      </>
    );
  } else if (s === 'penguin') {
    // Белая «маска»-сердечко
    faceMarks = (
      <path
        d="M 110 68 C 100 56, 74 60, 74 84 C 74 104, 94 114, 110 116 C 126 114, 146 104, 146 84 C 146 60, 120 56, 110 68 Z"
        fill={url('belly')}
      />
    );
  } else if (s === 'bear') {
    faceMarks = <ellipse cx="110" cy="101" rx="20" ry="14" fill={p.belly} />;
  } else if (s === 'panda') {
    faceMarks = (
      <>
        {eyeXs.map((x, i) => (
          <ellipse
            key={x}
            cx={x}
            cy={eye.y + 2}
            rx="11"
            ry="14"
            transform={`rotate(${i === 0 ? 32 : -32} ${x} ${eye.y + 2})`}
            fill={pandaDark}
          />
        ))}
        <ellipse cx="110" cy="102" rx="16" ry="11" fill="#FFFFFF" />
      </>
    );
  } else if (s === 'hamster') {
    // Пухлые защёчные мешочки
    faceMarks = (
      <>
        <circle cx="78" cy="102" r="18" fill={url('belly')} />
        <circle cx="142" cy="102" r="18" fill={url('belly')} />
        <path d="M 104 56 Q 110 52 116 56 L 113 74 L 107 74 Z" fill={p.accent} opacity="0.35" />
      </>
    );
  }

  /* ── ГЛАЗА ── */
  let eyes: ReactNode;
  if (mood === 'sleep' || joyful) {
    eyes = (
      <g stroke={lineCol} strokeWidth="3" strokeLinecap="round" fill="none">
        {eyeXs.map((x) =>
          mood === 'sleep' ? (
            <path key={x} d={`M ${x - 7} ${eye.y + 1} Q ${x} ${eye.y + 7} ${x + 7} ${eye.y + 1}`} />
          ) : (
            <path key={x} d={`M ${x - 7} ${eye.y + 3} Q ${x} ${eye.y - 5} ${x + 7} ${eye.y + 3}`} />
          )
        )}
      </g>
    );
  } else {
    eyes = (
      <g style={{ transformOrigin: `110px ${eye.y}px`, animation: 'pet-blink 4.8s infinite' }}>
        {eyeXs.map((x, i) => {
          const side = i === 0 ? -1 : 1;
          const y = eye.y;
          switch (eye.kind) {
            case 'cat':
              return (
                <g key={x}>
                  <ellipse cx={x} cy={y} rx="9" ry="10" fill={url('iris')} stroke={dark} strokeWidth="1.6" />
                  <ellipse cx={x} cy={y + 0.5} rx="2.6" ry="7.5" fill={dark} />
                  <circle cx={x - 3} cy={y - 4} r="2.6" fill="#FFFFFF" />
                </g>
              );
            case 'fox':
              return (
                <g key={x} transform={`rotate(${side * 14} ${x} ${y})`}>
                  <ellipse cx={x} cy={y} rx="9.5" ry="6.5" fill={url('iris')} stroke={dark} strokeWidth="1.8" />
                  <circle cx={x} cy={y} r="3.4" fill={dark} />
                  <circle cx={x - 2.5} cy={y - 2.2} r="1.8" fill="#FFFFFF" />
                </g>
              );
            case 'dog':
              return (
                <g key={x}>
                  <circle cx={x} cy={y} r="8.5" fill={dark} />
                  <circle cx={x} cy={y + 1} r="6" fill={url('iris')} />
                  <circle cx={x} cy={y + 1} r="3.2" fill={dark} />
                  <circle cx={x - 2.8} cy={y - 3} r="2.8" fill="#FFFFFF" />
                  <circle cx={x + 2.6} cy={y + 3} r="1.3" fill="#FFFFFF" opacity="0.85" />
                </g>
              );
            case 'panda':
              return (
                <g key={x}>
                  <circle cx={x} cy={y} r="6" fill="#FFFFFF" />
                  <circle cx={x + side * -0.5} cy={y + 0.5} r="4.2" fill={dark} />
                  <circle cx={x - 1.5} cy={y - 1.2} r="1.5" fill="#FFFFFF" />
                </g>
              );
            default:
              return (
                <g key={x}>
                  <circle cx={x} cy={y} r={eye.r} fill={url('iris')} />
                  <circle cx={x - eye.r * 0.35} cy={y - eye.r * 0.35} r={eye.r * 0.36} fill="#FFFFFF" />
                  <circle cx={x + eye.r * 0.35} cy={y + eye.r * 0.35} r={eye.r * 0.18} fill="#FFFFFF" opacity="0.85" />
                </g>
              );
          }
        })}
      </g>
    );
  }

  /* ── НОС И РОТ ── */
  const smallMouth = (y: number, w = 8) => (
    <path
      d={`M ${110 - w} ${y} Q ${110 - w / 2} ${y + 4} 110 ${y} Q ${110 + w / 2} ${y + 4} ${110 + w} ${y}`}
      fill="none"
      stroke="#3A2631"
      strokeWidth="2"
      strokeLinecap="round"
    />
  );
  const openMouth = (y: number, w = 7, h = 9) => (
    <g>
      <path d={`M ${110 - w} ${y} Q 110 ${y + h * 1.6} ${110 + w} ${y} Z`} fill="#6E2D3B" />
      <path d={`M ${110 - w / 2} ${y + h * 0.35} Q 110 ${y + h} ${110 + w / 2} ${y + h * 0.35} Z`} fill="#FF7A93" />
    </g>
  );
  const hungryMouth = (y: number) => <ellipse cx="110" cy={y} rx="4" ry="3" fill="#6E3B49" />;
  const blackNose = (y: number, rx: number, ry: number) => (
    <>
      <ellipse cx="110" cy={y} rx={rx} ry={ry} fill={url('nose')} />
      <ellipse cx={110 - rx * 0.35} cy={y - ry * 0.35} rx={rx * 0.3} ry={ry * 0.25} fill="#FFFFFF" opacity="0.6" />
    </>
  );
  const teeth = (y: number) => (
    <>
      <rect x="106.5" y={y} width="7" height="6.5" rx="1.6" fill="#FFFFFF" stroke="#E7D9DE" strokeWidth="0.8" />
      <line x1="110" y1={y + 0.5} x2="110" y2={y + 6} stroke="#E7D9DE" strokeWidth="0.8" />
    </>
  );

  let snout: ReactNode;
  switch (s) {
    case 'dog':
      snout = (
        <g>
          {blackNose(93, 9, 6.5)}
          <line x1="110" y1="99" x2="110" y2="103" stroke="#3A2631" strokeWidth="2.2" strokeLinecap="round" />
          {joyful ? (
            <g>
              <path d="M 97 103 Q 110 120 123 103 Z" fill="#6E2D3B" />
              <path d="M 104 108 C 104 120, 116 120, 116 108 Z" fill="#FF7A93" />
            </g>
          ) : mood === 'hungry' ? (
            hungryMouth(107)
          ) : (
            smallMouth(102, 10)
          )}
        </g>
      );
      break;
    case 'bunny':
    case 'hamster': {
      const ny = s === 'bunny' ? 96 : 98;
      snout = (
        <g>
          <path d={`M 106 ${ny} L 114 ${ny} L 110 ${ny + 4.5} Z`} fill="#F48FB1" stroke="#F48FB1" strokeWidth="2.4" strokeLinejoin="round" />
          <path d={`M 110 ${ny + 4.5} L 110 ${ny + 7}`} stroke="#3A2631" strokeWidth="1.8" strokeLinecap="round" />
          {mood === 'hungry' ? (
            hungryMouth(ny + 10)
          ) : (
            <>
              {smallMouth(ny + 7, 6)}
              {teeth(ny + 8)}
            </>
          )}
        </g>
      );
      break;
    }
    case 'fox':
      snout = (
        <g>
          {blackNose(107, 6, 4.5)}
          {joyful ? openMouth(112, 7, 7) : mood === 'hungry' ? hungryMouth(115) : smallMouth(112, 6)}
        </g>
      );
      break;
    case 'bear':
    case 'panda':
      snout = (
        <g>
          {blackNose(s === 'bear' ? 95 : 97, 7.5, 5.5)}
          <line x1="110" y1={s === 'bear' ? 100 : 102} x2="110" y2={s === 'bear' ? 103 : 105} stroke="#3A2631" strokeWidth="2" strokeLinecap="round" />
          {joyful
            ? openMouth(s === 'bear' ? 103 : 105, 8, 8)
            : mood === 'hungry'
              ? hungryMouth(s === 'bear' ? 107 : 109)
              : smallMouth(s === 'bear' ? 102.5 : 104.5, 8)}
        </g>
      );
      break;
    case 'penguin':
      snout =
        joyful || mood === 'hungry' ? (
          <g fill="#FFA94D" stroke="#F08A2C" strokeWidth="1.2" strokeLinejoin="round">
            <path d="M 101 94 Q 110 86 119 94 Q 110 97 101 94 Z" />
            <path d="M 102 99 Q 110 98 118 99 Q 110 107 102 99 Z" />
            <ellipse cx="110" cy="97.5" rx="5" ry="1.8" fill="#6E2D3B" stroke="none" />
          </g>
        ) : (
          <g>
            <path d="M 100 95 Q 110 86 120 95 Q 110 104 100 95 Z" fill="#FFA94D" stroke="#F08A2C" strokeWidth="1.2" />
            <path d="M 101 95 L 119 95" stroke="#F08A2C" strokeWidth="1" />
          </g>
        );
      break;
    default:
      snout = (
        <g>
          <path d="M 105.5 93 L 114.5 93 L 110 98 Z" fill="#F48FB1" stroke="#F48FB1" strokeWidth="2.6" strokeLinejoin="round" />
          {joyful ? (
            <g>
              {smallMouth(101, 9)}
              <path d="M 106 103.5 Q 110 112 114 103.5 Z" fill="#FF7A93" />
            </g>
          ) : mood === 'hungry' ? (
            hungryMouth(104)
          ) : (
            smallMouth(101, 8)
          )}
        </g>
      );
  }

  /* ── УСЫ ── */
  let whiskers: ReactNode = null;
  if (s === 'cat') {
    whiskers = (
      <g stroke="#5A424E" strokeWidth="1.6" strokeLinecap="round" opacity="0.5">
        <line x1="46" y1="88" x2="72" y2="94" />
        <line x1="44" y1="98" x2="71" y2="98" />
        <line x1="47" y1="107" x2="72" y2="102" />
        <line x1="174" y1="88" x2="148" y2="94" />
        <line x1="176" y1="98" x2="149" y2="98" />
        <line x1="173" y1="107" x2="148" y2="102" />
      </g>
    );
  } else if (s === 'bunny' || s === 'hamster') {
    const y = s === 'bunny' ? 100 : 102;
    whiskers = (
      <g stroke="#5A424E" strokeWidth="1.3" strokeLinecap="round" opacity="0.4">
        <line x1="80" y1={y} x2="94" y2={y + 1} />
        <line x1="81" y1={y + 6} x2="94" y2={y + 4} />
        <line x1="140" y1={y} x2="126" y2={y + 1} />
        <line x1="139" y1={y + 6} x2="126" y2={y + 4} />
      </g>
    );
  }

  const headTop = s === 'bunny' || s === 'hamster' ? 54 : s === 'bear' || s === 'panda' ? 50 : s === 'fox' ? 44 : 48;

  return (
    <div className={`pet-root ${still ? 'pet-root--still' : mood === 'sleep' ? 'pet-root--sleep' : ''} ${className}`}>
    <svg
      viewBox="0 0 220 205"
      className={`block h-full w-full select-none overflow-visible transition-transform duration-300 ease-out ${
        squish ? 'scale-x-[1.07] scale-y-[0.92]' : 'scale-100'
      }`}
      style={{ transformOrigin: '50% 90%', filter: 'drop-shadow(0 0 0.7px rgba(50, 24, 42, 0.62))' }}
    >
      <defs>
        <clipPath id={g('bodyclip')}>
          <path d={BODY[s]} />
        </clipPath>
        <clipPath id={g('headclip')}>
          <path d={HEAD[s]} />
        </clipPath>
        <radialGradient id={g('gloss')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={g('under')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3A1F2E" stopOpacity="0" />
          <stop offset="100%" stopColor="#3A1F2E" stopOpacity="0.2" />
        </linearGradient>
        <radialGradient id={g('body')} cx="42%" cy="28%" r="72%">
          <stop offset="0%" stopColor={bodyTop} />
          <stop offset="72%" stopColor={bodyBottom} />
          <stop offset="100%" stopColor={edge} />
        </radialGradient>
        <radialGradient id={g('head')} cx="44%" cy="30%" r="70%">
          <stop offset="0%" stopColor={bodyTop} />
          <stop offset="78%" stopColor={bodyBottom} />
          <stop offset="100%" stopColor={edge} />
        </radialGradient>
        <radialGradient id={g('belly')} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor={bellyFill} />
        </radialGradient>
        <linearGradient id={g('ear')} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={p.earInner} />
          <stop offset="100%" stopColor="#E57A90" />
        </linearGradient>
        <radialGradient id={g('nose')} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#6D4C54" />
          <stop offset="100%" stopColor="#1E1418" />
        </radialGradient>
        <radialGradient id={g('iris')} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor={eye.iris[0]} />
          <stop offset="100%" stopColor={eye.iris[1]} />
        </radialGradient>
        <radialGradient id={g('shadow')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(10, 6, 20, 0.58)" />
          <stop offset="70%" stopColor="rgba(10, 6, 20, 0.22)" />
          <stop offset="100%" stopColor="rgba(10, 6, 20, 0)" />
        </radialGradient>
      </defs>

      <ellipse cx="110" cy="186" rx={s === 'dog' || s === 'bear' || s === 'panda' ? 72 : 64} ry="12" fill={url('shadow')} />

      <g
        style={{
          transformOrigin: tailOrigin[s],
          animation:
            mood === 'sleep'
              ? 'none'
              : joyful
                ? `pet-tail-fast ${s === 'dog' ? '0.5s' : '0.9s'} cubic-bezier(.37,0,.63,1) infinite`
                : 'pet-tail 2.8s cubic-bezier(.37,0,.63,1) infinite',
        }}
      >
        {tail}
      </g>

      <g>
        <OutfitBack outfit={outfit} />
        {hindFeet}
        <path d={BODY[s]} fill={url('body')} />
        <g clipPath={`url(#${g('bodyclip')})`} style={{ pointerEvents: 'none' }}>
          <ellipse cx="82" cy="128" rx="26" ry="11" transform="rotate(-18 82 128)" fill={url('gloss')} opacity="0.8" />
        </g>
        {belly}

        {s === 'cat' && (
          <g stroke={p.accent} strokeWidth="3" strokeLinecap="round" opacity="0.4" fill="none">
            <path d="M 70 136 Q 76 138 80 144" />
            <path d="M 68 148 Q 74 150 79 156" />
            <path d="M 150 136 Q 144 138 140 144" />
            <path d="M 152 148 Q 146 150 141 156" />
          </g>
        )}

        <OutfitFront outfit={outfit} clip={g('bodyclip')} />

        {dirty && (
          <g clipPath={`url(#${g('bodyclip')})`} opacity="0.55">
            {[[84, 150, 5], [132, 160, 6.5], [100, 128, 4], [126, 134, 3.5], [92, 172, 4.5], [148, 144, 3.5]].map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#7A5A3C" />
            ))}
          </g>
        )}

        {accessory === 'scarf' && (
          <g>
            <path d="M 74 114 Q 110 128 146 114 L 143 126 Q 110 139 77 126 Z" fill="#FF6B8B" />
            <path d="M 124 124 L 132 150 L 118 152 L 114 126 Z" fill="#E85374" />
            {[120, 125, 130].map((x, i) => (
              <line key={x} x1={x} y1={150 - i} x2={x + (i ? 1 : 0)} y2={155 - i} stroke="#FFD58A" strokeWidth="2" strokeLinecap="round" />
            ))}
          </g>
        )}

        {accessory === 'bell' && (
          <g>
            <path d="M 79 116 Q 110 128 141 116" fill="none" stroke="#FF6B8B" strokeWidth="5" strokeLinecap="round" />
            <circle cx="110" cy={s === 'fox' ? 128 : 126} r="7" fill="#FFD58A" stroke="#D99B26" strokeWidth="1.5" />
            <circle cx="108" cy={s === 'fox' ? 126 : 124} r="2" fill="#FFFDF5" />
            <circle cx="110" cy={s === 'fox' ? 130 : 128} r="1.5" fill="#8C5811" />
          </g>
        )}

        {frontPaws}
        {ears}
        <path d={HEAD[s]} fill={url('head')} />
        {/* объём: мягкий блик сверху и тень под подбородком */}
        <g clipPath={`url(#${g('headclip')})`} style={{ pointerEvents: 'none' }}>
          <ellipse cx="86" cy="62" rx="36" ry="15" transform="rotate(-16 86 62)" fill={url('gloss')} />
          <rect x="40" y="100" width="140" height="30" fill={url('under')} />
        </g>
        {faceMarks}
        {eyes}

        {s === 'dog' && mood !== 'sleep' && (
          <g>
            <ellipse cx="87" cy="70" rx="5" ry="2.6" fill={white} />
            <ellipse cx="133" cy="70" rx="5" ry="2.6" fill={white} />
          </g>
        )}

        {accessory === 'glasses' && (
          <g stroke="#3B2B35" strokeWidth="2.4" fill="rgba(255,255,255,0.14)">
            <circle cx={eyeXs[0]} cy={eye.y} r="13" />
            <circle cx={eyeXs[1]} cy={eye.y} r="13" />
            <line x1={eyeXs[0] + 13} y1={eye.y} x2={eyeXs[1] - 13} y2={eye.y} />
          </g>
        )}

        {[blush.x, mirrorX(blush.x)].map((x) => (
          <ellipse key={x} cx={x} cy={blush.y} rx="8" ry="4.5" fill="#FF7A93" opacity={joyful ? 0.65 : 0.36} />
        ))}

        {accessory === 'shades' && (
          <g>
            {eyeXs.map((x) => (
              <rect key={x} x={x - 15} y={eye.y - 10} width="30" height="20" rx="8" fill="#1F1830" />
            ))}
            <line x1={eyeXs[0] + 15} y1={eye.y - 2} x2={eyeXs[1] - 15} y2={eye.y - 2} stroke="#1F1830" strokeWidth="3" />
            {eyeXs.map((x) => (
              <path key={x} d={`M ${x - 9} ${eye.y - 4} L ${x + 3} ${eye.y - 4}`} stroke="rgba(255,255,255,0.4)" strokeWidth="2.2" strokeLinecap="round" />
            ))}
          </g>
        )}

        {accessory === 'flower' && (
          <g transform={`translate(80, ${headTop + 12})`}>
            {[0, 72, 144, 216, 288].map((a) => (
              <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 6} cy={Math.sin((a * Math.PI) / 180) * 6} r="4.5" fill="#FF9EC0" />
            ))}
            <circle r="3.6" fill="#FFD58A" />
          </g>
        )}

        {whiskers}
        <g style={mood === 'eat' ? { transformBox: 'fill-box', transformOrigin: '50% 20%', animation: 'pet-chew 0.42s cubic-bezier(.37,0,.63,1) infinite' } : undefined}>{snout}</g>
        {mood === 'eat' && (
          <g fill="#FF7A93" opacity="0.5" style={{ animation: 'pet-twinkle 0.42s ease-in-out infinite' }}>
            <ellipse cx={blush.x - 2} cy={blush.y + 2} rx="10" ry="6" />
            <ellipse cx={mirrorX(blush.x) + 2} cy={blush.y + 2} rx="10" ry="6" />
          </g>
        )}

        {accessory === 'bow' && (
          <g transform={`translate(140, ${headTop + 8}) rotate(18)`}>
            <path d="M 0 0 L -11 -7 C -14 -2, -14 4, -11 7 Z" fill="#FF6B8B" />
            <path d="M 0 0 L 11 -7 C 14 -2, 14 4, 11 7 Z" fill="#FF6B8B" />
            <circle cx="0" cy="0" r="3.5" fill="#FFD58A" />
          </g>
        )}

        {/* Скорлупка на макушке у только что вылупившегося малыша */}
        {stage === 'baby' && !HATS.includes(accessory) && (
          <g transform={`translate(110, ${headTop + 2})`}>
            <path
              d="M -22 4 C -22 -16, 22 -16, 22 4 L 16 -2 L 10 6 L 4 -2 L -2 6 L -8 -2 L -14 6 Z"
              fill="#FFF6EA"
              stroke="#E3CFB4"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="-8" cy="-7" r="2.4" fill={p.swatch} opacity="0.7" />
            <circle cx="7" cy="-9" r="1.8" fill={p.swatch} opacity="0.7" />
          </g>
        )}

        {accessory === 'crown' && (
          <g transform={`translate(110, ${headTop})`}>
            <path
              d="M -14 5 L -16 -9 L -6 -2 L 0 -12 L 6 -2 L 16 -9 L 14 5 Z"
              fill="#FFD58A"
              stroke="#D99B26"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="-4" r="2" fill="#FF6B8B" />
          </g>
        )}

        {HATS.includes(accessory) && accessory !== 'crown' && (
          <g transform={`translate(110, ${headTop + 2})`}>
            <HatArt id={accessory} />
          </g>
        )}

        {cozy && mood === 'sleep' && !HATS.includes(accessory) && stage !== 'baby' && (
          <g transform={`translate(110, ${headTop + 4})`}>
            <path d="M -27 6 C -26 -20, 10 -34, 34 -8 C 40 -2, 38 6, 30 8 Z" fill="#7B8CFF" />
            <path d="M -27 6 C -26 -20, 10 -34, 34 -8" fill="none" stroke="#A9B6FF" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
            <rect x="-30" y="2" width="64" height="9" rx="4.5" fill="#FFFFFF" />
            <circle cx="40" cy="2" r="7" fill="#FFFFFF" />
            <path d="M -12 -8 l 2 4 l 4.4 .6 l -3.2 3 l .8 4.4 l -4 -2.2 l -4 2.2 l .8 -4.4 l -3.2 -3 l 4.4 -.6 z" fill="#FFE27A" transform="translate(6 -4) scale(.8)" />
          </g>
        )}

        {/* Запах: пора купаться */}
        {dirty && (
          <g fill="none" stroke="#8FB04A" strokeWidth="2.4" strokeLinecap="round" style={{ animation: 'pet-twinkle 1.6s ease-in-out infinite' }}>
            <path d="M 66 40 q 6 -8 0 -16 q -6 -8 0 -16" />
            <path d="M 154 44 q 6 -8 0 -16 q -6 -8 0 -16" />
            <path d="M 110 22 q 5 -7 0 -14" opacity="0.7" />
          </g>
        )}

        {/* Пена при купании */}
        {foam > 0 &&
          FOAM.slice(0, Math.ceil(foam * FOAM.length)).map(([x, y, r], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r={r} fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1.5" opacity="0.96" />
              <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.28} fill="#E8F7FF" />
            </g>
          ))}
      </g>
    </svg>
    </div>
  );
}

/** memo: useNow тикает каждую секунду, а аватар — тяжёлый SVG; без memo он перерисовывался впустую */
export const CutePetAvatar = memo(CutePetAvatarBase);

/* ───────────────────── ЯЙЦО ───────────────────── */
export function PetEgg({ coat, progress, shake }: { coat: CoatId; progress: number; shake: boolean }) {
  ensurePetMotion();
  const uid = useRef(`egg${Math.random().toString(36).slice(2, 9)}`).current;
  const p = COATS[coat];
  const speed = progress > 0.9 ? 0.5 : progress > 0.6 ? 1.1 : 2.4;
  return (
    <svg viewBox="0 0 220 205" className="mx-auto h-52 w-56 select-none overflow-visible">
      <defs>
        <radialGradient id={`${uid}-shell`} cx="38%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#FFF1DE" />
          <stop offset="100%" stopColor="#E3CFB4" />
        </radialGradient>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(255, 213, 138, 0.55)" />
          <stop offset="100%" stopColor="rgba(255, 213, 138, 0)" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="110" rx="92" ry="92" fill={`url(#${uid}-glow)`} opacity={0.4 + progress * 0.6} />
      <ellipse cx="110" cy="186" rx="50" ry="10" fill="rgba(10, 6, 20, 0.45)" />
      {/* Гнёздышко */}
      <path d="M 58 168 Q 110 196 162 168 L 158 182 Q 110 204 62 182 Z" fill="#B98A5A" />
      <g
        style={{
          transformOrigin: '110px 180px',
          animation: `pet-egg-wobble ${shake ? 0.4 : speed}s cubic-bezier(.37,0,.63,1) infinite`,
        }}
      >
        <path
          d="M 110 40 C 146 40, 166 104, 164 136 C 162 166, 140 184, 110 184 C 80 184, 58 166, 56 136 C 54 104, 74 40, 110 40 Z"
          fill={`url(#${uid}-shell)`}
          stroke="#E3CFB4"
          strokeWidth="1.5"
        />
        {/* Пятнышки цвета будущего окраса */}
        <ellipse cx="88" cy="96" rx="9" ry="11" fill={p.swatch} opacity="0.75" />
        <ellipse cx="132" cy="128" rx="12" ry="9" fill={p.swatch} opacity="0.75" />
        <ellipse cx="96" cy="150" rx="7" ry="6" fill={p.swatch} opacity="0.75" />
        <ellipse cx="128" cy="78" rx="5" ry="6" fill={p.swatch} opacity="0.75" />
        <ellipse cx="88" cy="70" rx="7" ry="12" transform="rotate(-20 88 70)" fill="#FFFFFF" opacity="0.7" />
        {/* Трещинки появляются по мере созревания */}
        <g fill="none" stroke="#8C6A4A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {progress > 0.35 && <path d="M 120 52 L 116 62 L 124 70 L 118 80" />}
          {progress > 0.65 && <path d="M 70 112 L 82 108 L 86 118 L 98 114 L 102 122" />}
          {progress > 0.88 && <path d="M 118 80 L 130 86 L 136 98 L 150 100" />}
        </g>
      </g>
    </svg>
  );
}
