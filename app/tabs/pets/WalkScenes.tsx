import { type ReactNode } from 'react';
import { Stars } from './RoomScenes';
import { type Tod } from './places';
import { type WalkId } from './types';

/* ───────────────────── ЛОКАЦИИ ДЛЯ ПРОГУЛОК ───────────────────── */
/** Слой, который бесконечно едет влево: контент рисуется в ширину 360 и дублируется */
export function Scroll({ dur, children }: { dur: number; children: ReactNode }) {
  return (
    <g style={{ animation: `walk-scroll ${dur}s linear infinite` }}>
      {children}
      <g transform="translate(360 0)">{children}</g>
    </g>
  );
}

export const SKY: Record<Tod, [string, string]> = {
  day: ['#63BBF2', '#D8F1FF'],
  dusk: ['#5B3F94', '#FFA880'],
  night: ['#080B2A', '#2A2F6E'],
};
export const STARS_WALK = [[30, 20, 1.4], [74, 46, 1.1], [120, 16, 1.5], [168, 38, 1.2], [214, 14, 1.4], [262, 44, 1.2], [310, 22, 1.5], [344, 60, 1.1], [52, 84, 1.1], [196, 76, 1.2]];

export function SkyArt({ id, tod, winter }: { id: string; tod: Tod; winter?: boolean }) {
  const [a, b] = SKY[tod];
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={winter && tod === 'day' ? '#9ACFF2' : a} />
          <stop offset="1" stopColor={winter && tod === 'day' ? '#EAF6FF' : b} />
        </linearGradient>
      </defs>
      <rect width="360" height="280" fill={`url(#${id}-sky)`} />
      {tod === 'night' && <Stars list={STARS_WALK} />}
      {tod === 'night' ? (
        <path d="M 296 40 a 16 16 0 1 0 18 22 a 13 13 0 1 1 -18 -22 z" fill="#FFF3B8" />
      ) : (
        <>
          <circle cx="300" cy={tod === 'dusk' ? 118 : 46} r={tod === 'dusk' ? 26 : 20} fill={tod === 'dusk' ? '#FFB36B' : '#FFE27A'} opacity="0.35" />
          <circle cx="300" cy={tod === 'dusk' ? 118 : 46} r={tod === 'dusk' ? 17 : 13} fill={tod === 'dusk' ? '#FF9150' : '#FFE27A'} />
        </>
      )}
      <Scroll dur={90}>
        <g fill="#FFFFFF" opacity={tod === 'night' ? 0.16 : tod === 'dusk' ? 0.45 : 0.9}>
          <ellipse cx="60" cy="52" rx="26" ry="9" />
          <ellipse cx="78" cy="46" rx="16" ry="9" />
          <ellipse cx="200" cy="82" rx="30" ry="10" />
          <ellipse cx="222" cy="75" rx="18" ry="9" />
          <ellipse cx="316" cy="60" rx="22" ry="8" />
        </g>
      </Scroll>
    </>
  );
}

export function Tree({ x, y, r, dark }: { x: number; y: number; r: number; dark: boolean }) {
  const c = dark ? '#245B3A' : '#4FAE5C';
  const c2 = dark ? '#2C6B45' : '#66C474';
  return (
    <g>
      <rect x={x - 4} y={y} width="8" height={44} rx="2" fill="#7A5236" />
      <circle cx={x} cy={y - 6} r={r} fill={c} />
      <circle cx={x - r * 0.6} cy={y + 6} r={r * 0.62} fill={c} />
      <circle cx={x + r * 0.6} cy={y + 4} r={r * 0.66} fill={c2} />
    </g>
  );
}

export function Pine({ x, y, s, snow, dark }: { x: number; y: number; s: number; snow?: boolean; dark?: boolean }) {
  const c = dark ? '#1C4A3B' : '#2F7A55';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-4" y="40" width="8" height="18" fill="#6B4A32" />
      <path d="M 0 -40 L 22 -6 L 8 -6 L 28 24 L -28 24 L -8 -6 L -22 -6 Z" fill={c} />
      <path d="M 0 -4 L 30 40 L -30 40 Z" fill={c} opacity="0.95" />
      {snow && (
        <g fill="#FFFFFF">
          <path d="M 0 -40 L 8 -28 Q 0 -24 -8 -28 Z" />
          <path d="M -12 -2 Q 0 4 12 -2 L 22 -6 L 8 -6 L 0 -14 L -8 -6 L -22 -6 Z" opacity="0.95" />
          <path d="M -22 30 Q 0 38 22 30 L 30 40 L -30 40 Z" opacity="0.95" />
        </g>
      )}
    </g>
  );
}

export function ParkArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  return (
    <>
      <Scroll dur={70}>
        <path d="M 0 176 Q 60 134 120 170 T 240 164 T 360 176 L 360 232 L 0 232 Z" fill={night ? '#1E3B4A' : tod === 'dusk' ? '#6EA06E' : '#8ED38E'} />
      </Scroll>
      <Scroll dur={34}>
        {[44, 134, 226, 312].map((x, i) => (
          <Tree key={x} x={x} y={166 - (i % 2) * 4} r={26 - (i % 2) * 4} dark={night} />
        ))}
        {[90, 270].map((x) => (
          <g key={x}>
            <rect x={x - 1.5} y="152" width="3" height="58" fill="#4B4B5E" />
            <circle cx={x} cy="150" r="7" fill="#FFE9A8" />
            {night && <circle cx={x} cy="150" r="22" fill="#FFE9A8" opacity="0.25" />}
          </g>
        ))}
        <g>
          <rect x="172" y="190" width="40" height="5" rx="2" fill="#B8864F" />
          <rect x="172" y="180" width="40" height="4" rx="2" fill="#B8864F" />
          <rect x="176" y="195" width="3" height="14" fill="#6B4A32" />
          <rect x="205" y="195" width="3" height="14" fill="#6B4A32" />
        </g>
      </Scroll>
      <rect y="206" width="360" height="74" fill={night ? '#264B33' : tod === 'dusk' ? '#5E9A5C' : '#6CC46C'} />
      <rect y="230" width="360" height="34" fill={night ? '#4A4560' : '#E8D3A8'} />
      <rect y="230" width="360" height="3" fill="#000000" opacity="0.1" />
      <Scroll dur={9}>
        {[[30, 216, '#FF8FA3'], [86, 270, '#FFD58A'], [150, 214, '#FFFFFF'], [210, 272, '#FF8FA3'], [270, 218, '#FFD58A'], [326, 270, '#FFFFFF']].map(([x, y, c]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x as number} cy={y as number} r="4" fill={c as string} />
            <circle cx={x as number} cy={y as number} r="1.6" fill="#FFE27A" />
          </g>
        ))}
        {[56, 128, 204, 288].map((x) => (
          <ellipse key={x} cx={x} cy="262" rx="5" ry="2.4" fill="#BFA77A" />
        ))}
      </Scroll>
    </>
  );
}

export function BeachArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  const wavePath = (y: number) => `M 0 ${y} q 30 -8 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0`;
  return (
    <>
      <defs>
        <linearGradient id="bc-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#16336B' : '#43C0E0'} />
          <stop offset="1" stopColor={night ? '#0E2250' : '#1F8FC0'} />
        </linearGradient>
      </defs>
      <rect y="146" width="360" height="66" fill="url(#bc-sea)" />
      <g transform="translate(250 140)" style={{ animation: 'walk-float 3.4s ease-in-out infinite' }}>
        <path d="M -14 6 L 14 6 L 9 14 L -9 14 Z" fill="#B8864F" />
        <path d="M 0 -18 L 0 6 L 12 6 Z" fill="#FFFFFF" />
        <line x1="0" y1="-20" x2="0" y2="6" stroke="#6B4A32" strokeWidth="1.5" />
      </g>
      {[158, 172, 188].map((y, i) => (
        <g key={y} style={{ animation: `walk-wave ${3 + i}s ease-in-out infinite` }}>
          <path d={wavePath(y)} fill="none" stroke="#FFFFFF" strokeWidth="2" opacity={0.55 - i * 0.1} />
        </g>
      ))}
      {night && <circle cx="300" cy="175" r="26" fill="#FFF3B8" opacity="0.12" />}
      <rect y="206" width="360" height="74" fill={night ? '#6E5F4E' : tod === 'dusk' ? '#E0B380' : '#F6DDA3'} />
      <Scroll dur={6}>
        <path d="M 0 206 q 30 -10 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 L 360 214 L 0 214 Z" fill="#FFFFFF" opacity="0.65" />
      </Scroll>
      <Scroll dur={34}>
        <g>
          <line x1="70" y1="150" x2="70" y2="214" stroke="#6B4A32" strokeWidth="3" />
          <path d="M 34 152 Q 70 108 106 152 Z" fill="#FF5A5F" />
          <path d="M 52 140 Q 58 150 52 152 L 70 152 Q 64 148 70 130 Z M 88 140 Q 82 150 88 152 L 70 152 Q 76 148 70 130 Z" fill="#FFFFFF" opacity="0.9" />
        </g>
        <g transform="translate(176 190)">
          <rect x="-24" y="4" width="48" height="20" fill="#E8C98A" />
          <rect x="-24" y="-6" width="12" height="10" fill="#E8C98A" />
          <rect x="12" y="-6" width="12" height="10" fill="#E8C98A" />
          <rect x="-8" y="-14" width="16" height="18" fill="#EED39A" />
          <line x1="0" y1="-14" x2="0" y2="-28" stroke="#6B4A32" strokeWidth="1.5" />
          <path d="M 0 -28 L 12 -24 L 0 -20 Z" fill="#FF5A5F" />
        </g>
        <g>
          <path d="M 296 214 Q 304 180 294 150" fill="none" stroke="#8A5A32" strokeWidth="7" strokeLinecap="round" />
          {[[-34, -6], [-26, -22], [4, -28], [30, -16], [34, 0]].map(([dx, dy], i) => (
            <path key={i} d={`M 294 150 q ${dx / 2} ${dy - 12} ${dx} ${dy}`} fill="none" stroke="#3FA15A" strokeWidth="8" strokeLinecap="round" />
          ))}
        </g>
      </Scroll>
      <rect y="230" width="360" height="34" fill={night ? '#5E5043' : '#E9C98A'} opacity="0.9" />
      <Scroll dur={9}>
        {[44, 140, 232, 310].map((x, i) => (
          <ellipse key={x} cx={x} cy={i % 2 ? 268 : 246} rx="6" ry="3.4" fill="#FF9EC0" />
        ))}
        <path d="M 90 262 l 3 -8 l 3 8 l 8 -3 l -6 6 l 5 7 l -8 -3 l -3 8 l -3 -8 l -8 3 l 5 -7 l -6 -6 z" fill="#FF8F6B" />
        {[196, 268].map((x) => (
          <g key={x} fill="#BFA060" opacity="0.55">
            <ellipse cx={x} cy="252" rx="3" ry="5" />
            <ellipse cx={x + 8} cy="258" rx="3" ry="5" />
          </g>
        ))}
      </Scroll>
    </>
  );
}

export function ForestArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  return (
    <>
      <Scroll dur={70}>
        {[20, 70, 120, 170, 220, 270, 320].map((x, i) => (
          <Pine key={x} x={x} y={150 + (i % 3) * 6} s={0.9 + (i % 2) * 0.25} dark />
        ))}
      </Scroll>
      <rect y="150" width="360" height="70" fill="#FFFFFF" opacity={night ? 0.04 : 0.16} />
      <Scroll dur={34}>
        {[40, 112, 196, 282].map((x, i) => (
          <Pine key={x} x={x} y={146 + (i % 2) * 8} s={1.35 + (i % 2) * 0.3} dark={night} />
        ))}
        <g transform="translate(150 206)">
          <rect x="-26" y="-6" width="52" height="14" rx="6" fill="#7A5236" />
          <ellipse cx="26" cy="1" rx="3" ry="7" fill="#9A6B45" />
        </g>
      </Scroll>
      <rect y="214" width="360" height="66" fill={night ? '#1D4A31' : '#2F7A4A'} />
      <rect y="230" width="360" height="34" fill="#8B6B45" opacity="0.92" />
      <rect y="230" width="360" height="3" fill="#000000" opacity="0.12" />
      {tod === 'day' && (
        <g opacity="0.2" fill="#FFFFFF">
          <path d="M 40 0 L 72 0 L 150 232 L 96 232 Z" />
          <path d="M 190 0 L 214 0 L 270 232 L 232 232 Z" />
        </g>
      )}
      <Scroll dur={9}>
        <g>
          <rect x="52" y="250" width="5" height="12" rx="2" fill="#F3E9D2" />
          <path d="M 44 252 Q 54 238 64 252 Z" fill="#E5395C" />
          <circle cx="50" cy="248" r="1.6" fill="#FFFFFF" />
          <circle cx="58" cy="246" r="1.6" fill="#FFFFFF" />
        </g>
        <g>
          <rect x="220" y="260" width="4" height="9" rx="2" fill="#F3E9D2" />
          <path d="M 214 262 Q 222 252 230 262 Z" fill="#FF9F43" />
        </g>
        {[130, 296].map((x) => (
          <path key={x} d={`M ${x} 270 q -8 -14 -14 -16 M ${x} 270 q 0 -16 2 -22 M ${x} 270 q 8 -14 14 -16`} stroke="#4FAE5C" strokeWidth="3" fill="none" strokeLinecap="round" />
        ))}
      </Scroll>
      {tod !== 'day' &&
        Array.from({ length: 12 }, (_, i) => (
          <circle
            key={i}
            cx={20 + ((i * 47) % 330)}
            cy={120 + ((i * 29) % 110)}
            r="2.4"
            fill="#E8FF8A"
            style={{ animation: `pet-twinkle ${1.6 + (i % 4) * 0.5}s ease-in-out ${(i % 5) * 0.3}s infinite, walk-float ${3 + (i % 3)}s ease-in-out infinite` }}
          />
        ))}
    </>
  );
}

export function CityArt({ tod }: { tod: Tod }) {
  const night = tod !== 'day';
  const win = night ? '#FFE9A8' : '#BFE3F5';
  const bld = (x: number, w: number, h: number, c: string) => (
    <g key={x}>
      <rect x={x} y={206 - h} width={w} height={h} fill={c} />
      {Array.from({ length: Math.floor(h / 22) }, (_, r) =>
        Array.from({ length: Math.floor(w / 18) }, (_, k) => (
          <rect key={`${r}-${k}`} x={x + 6 + k * 18} y={206 - h + 8 + r * 22} width="9" height="12" rx="1.5" fill={win} opacity={night && (r + k) % 3 === 0 ? 0.25 : 0.95} />
        ))
      )}
    </g>
  );
  return (
    <>
      <Scroll dur={70}>
        <g opacity="0.7">
          {[[10, 38, 90], [58, 30, 120], [100, 44, 80], [156, 34, 110], [200, 40, 96], [250, 30, 126], [292, 46, 84]].map(([x, w, h]) => (
            <rect key={x} x={x} y={206 - h} width={w} height={h} fill={night ? '#171B45' : '#8FA2C9'} />
          ))}
        </g>
      </Scroll>
      <Scroll dur={36}>
        {bld(8, 70, 110, night ? '#4A3A7A' : '#F2A7B8')}
        {bld(86, 58, 90, night ? '#2F4F7A' : '#9BD8C8')}
        {/* кафе с полосатым навесом */}
        <g>
          <rect x="152" y="142" width="86" height="64" fill={night ? '#6A4A5A' : '#FFE0B8'} />
          <path d="M 148 142 L 242 142 L 236 160 L 154 160 Z" fill="#E5395C" />
          {[158, 174, 190, 206, 222].map((x) => (
            <path key={x} d={`M ${x} 142 L ${x + 8} 142 L ${x + 6} 160 L ${x - 2} 160 Z`} fill="#FFFFFF" opacity="0.92" />
          ))}
          <rect x="164" y="170" width="28" height="36" rx="3" fill={night ? '#FFE9A8' : '#8FC8E8'} opacity="0.9" />
          <rect x="204" y="176" width="22" height="30" rx="2" fill="#7A5236" />
          <circle cx="222" cy="192" r="1.6" fill="#FFD58A" />
          <text x="170" y="136" fontSize="11" fill="#FFD58A">☕ КАФЕ</text>
        </g>
        {bld(250, 70, 126, night ? '#5A4A8A' : '#C9B8F0')}
        {[110, 244, 340].map((x) => (
          <g key={x}>
            <rect x={x - 1.5} y="160" width="3" height="48" fill="#3E3E52" />
            <circle cx={x} cy="158" r="6" fill="#FFE9A8" />
            {night && <circle cx={x} cy="158" r="20" fill="#FFE9A8" opacity="0.28" />}
          </g>
        ))}
      </Scroll>
      <rect y="206" width="360" height="18" fill="#555B75" />
      <g style={{ animation: 'walk-car 7s linear infinite' }}>
        <rect x="0" y="208" width="42" height="9" rx="3" fill="#FF8F3F" />
        <rect x="10" y="202" width="22" height="8" rx="3" fill="#FFB36B" />
        <circle cx="10" cy="218" r="4" fill="#2A2A38" />
        <circle cx="32" cy="218" r="4" fill="#2A2A38" />
        {night && <circle cx="44" cy="212" r="9" fill="#FFF3B8" opacity="0.5" />}
      </g>
      <rect y="224" width="360" height="56" fill={night ? '#6C6F8C' : '#D3D3DE'} />
      <rect y="224" width="360" height="4" fill="#000000" opacity="0.14" />
      <Scroll dur={9}>
        {[0, 60, 120, 180, 240, 300].map((x) => (
          <line key={x} x1={x} y1="228" x2={x} y2="280" stroke="#000000" strokeOpacity="0.08" strokeWidth="2" />
        ))}
        <rect x="150" y="262" width="26" height="12" rx="3" fill="#7A5236" />
        <path d="M 156 262 Q 150 248 156 242 M 163 262 Q 163 246 163 238 M 170 262 Q 176 248 170 242" stroke="#4FAE5C" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      </Scroll>
    </>
  );
}

export function WinterArt({ tod }: { tod: Tod }) {
  const night = tod === 'night';
  return (
    <>
      {tod !== 'day' && (
        <g style={{ animation: 'walk-float 6s ease-in-out infinite' }} opacity={night ? 0.5 : 0.25}>
          <path d="M 0 70 Q 90 20 180 66 T 360 54 L 360 96 Q 270 70 180 104 T 0 100 Z" fill="#6DF2B8" />
          <path d="M 40 90 Q 120 50 200 92 T 340 80 L 340 112 Q 240 94 160 124 T 40 114 Z" fill="#9D7BFF" opacity="0.7" />
        </g>
      )}
      <Scroll dur={80}>
        <path d="M 0 190 L 50 120 L 90 170 L 130 110 L 190 190 L 240 130 L 290 180 L 330 124 L 360 190 Z" fill={night ? '#32406E' : '#CFE0F5'} />
        <path d="M 50 120 L 38 138 L 52 134 L 60 140 Z M 130 110 L 116 134 L 132 128 L 142 138 Z M 240 130 L 228 148 L 242 144 L 252 150 Z M 330 124 L 318 144 L 332 140 L 342 146 Z" fill="#FFFFFF" />
      </Scroll>
      <Scroll dur={34}>
        {[44, 120, 262].map((x, i) => (
          <Pine key={x} x={x} y={156 + (i % 2) * 6} s={1.25 + (i % 2) * 0.2} snow dark={night} />
        ))}
        <g transform="translate(192 176)">
          <circle cx="0" cy="26" r="17" fill="#FFFFFF" stroke="#D4E4F5" />
          <circle cx="0" cy="4" r="12" fill="#FFFFFF" stroke="#D4E4F5" />
          <circle cx="0" cy="-12" r="9" fill="#FFFFFF" stroke="#D4E4F5" />
          <rect x="-8" y="-28" width="16" height="9" rx="2" fill="#3A3A52" />
          <rect x="-12" y="-20" width="24" height="3" fill="#3A3A52" />
          <path d="M 0 -12 l 11 3 l -11 2 z" fill="#FF8F3F" />
          <circle cx="-3" cy="-15" r="1.3" fill="#2A2A38" />
          <circle cx="3.5" cy="-15" r="1.3" fill="#2A2A38" />
          <path d="M -12 -2 Q 0 4 12 -2 L 12 3 Q 0 9 -12 3 Z" fill="#E5395C" />
        </g>
      </Scroll>
      <rect y="214" width="360" height="66" fill={night ? '#B9CBE6' : '#F3F9FF'} />
      <rect y="230" width="360" height="34" fill={night ? '#9FB4D4' : '#DDEBFA'} />
      <rect y="230" width="360" height="3" fill="#7BA0CF" opacity="0.35" />
      <Scroll dur={9}>
        {[30, 120, 210, 300].map((x, i) => (
          <ellipse key={x} cx={x} cy={i % 2 ? 270 : 246} rx="14" ry="4.5" fill="#FFFFFF" />
        ))}
        {[70, 160, 250].map((x) => (
          <g key={x} fill="#A9C4E6" opacity="0.7">
            <ellipse cx={x} cy="256" rx="3" ry="4.5" />
            <ellipse cx={x + 9} cy="262" rx="3" ry="4.5" />
          </g>
        ))}
      </Scroll>
      {Array.from({ length: 26 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 53) % 360}
          cy="-8"
          r={1.6 + (i % 3) * 0.7}
          fill="#FFFFFF"
          style={{ animation: `walk-snow ${6 + (i % 5) * 1.6}s linear ${(i % 9) * -1.2}s infinite` }}
        />
      ))}
    </>
  );
}

export function FairArt({ tod }: { tod: Tod }) {
  const night = tod !== 'day';
  const colors = ['#FF6B8B', '#FFD58A', '#7FD6C2', '#A594FF', '#FF9F43'];
  return (
    <>
      <Scroll dur={70}>
        {[[30, '#FF6B8B'], [120, '#7FD6C2'], [220, '#FFD58A'], [310, '#A594FF']].map(([x, c]) => (
          <g key={x as number} opacity="0.85">
            <path d={`M ${(x as number) - 34} 190 L ${x as number} 138 L ${(x as number) + 34} 190 Z`} fill={c as string} />
            <rect x={(x as number) - 34} y="190" width="68" height="20" fill={c as string} />
            <path d={`M ${x as number} 138 L ${x as number} 126`} stroke="#FFFFFF" strokeWidth="2" />
            <path d={`M ${x as number} 126 l 14 4 l -14 4 z`} fill="#FFFFFF" />
          </g>
        ))}
      </Scroll>
      {/* колесо обозрения: одно на всю сцену, крутится */}
      <g transform="translate(250 130)">
        <path d="M -30 80 L 0 0 L 30 80" fill="none" stroke="#8C7AB0" strokeWidth="4" />
        <g style={{ transformOrigin: '0px 0px', animation: 'walk-spin 40s linear infinite' }}>
          <circle r="52" fill="none" stroke="#C9B8F0" strokeWidth="3" />
          <circle r="30" fill="none" stroke="#C9B8F0" strokeWidth="2" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return (
              <g key={i}>
                <line x1="0" y1="0" x2={Math.cos(a) * 52} y2={Math.sin(a) * 52} stroke="#C9B8F0" strokeWidth="2" />
                <circle cx={Math.cos(a) * 52} cy={Math.sin(a) * 52} r="6" fill={colors[i % colors.length]} />
              </g>
            );
          })}
        </g>
        <circle r="5" fill="#FFD58A" />
      </g>
      <Scroll dur={34}>
        <g transform="translate(86 188)">
          <ellipse cx="0" cy="22" rx="34" ry="6" fill="#7A5A9A" />
          <path d="M -34 -16 L 0 -44 L 34 -16 Z" fill="#FF6B8B" />
          <path d="M -34 -16 Q 0 -6 34 -16" fill="none" stroke="#FFD58A" strokeWidth="3" />
          {[-24, -8, 8, 24].map((x, i) => (
            <g key={x}>
              <line x1={x} y1="-12" x2={x} y2="22" stroke="#FFD58A" strokeWidth="2" />
              <circle cx={x} cy={4 + (i % 2) * 6} r="5" fill={colors[i]} />
            </g>
          ))}
        </g>
        <g transform="translate(200 190)">
          <rect x="-30" y="-10" width="60" height="32" fill="#FFF3D6" />
          {[-30, -18, -6, 6, 18].map((x, i) => (
            <rect key={x} x={x} y="-24" width="12" height="16" fill={i % 2 ? '#FFFFFF' : '#E5395C'} />
          ))}
          <rect x="-22" y="0" width="44" height="22" rx="3" fill="#8A5A32" opacity="0.85" />
          <text x="-12" y="-28" fontSize="12">🍭</text>
        </g>
        <g transform="translate(300 150)">
          {[[0, 0, '#FF6B8B'], [14, -8, '#FFD58A'], [-14, -4, '#7FD6C2']].map(([dx, dy, c]) => (
            <g key={dx as number} style={{ animation: 'walk-float 2.4s ease-in-out infinite' }}>
              <ellipse cx={dx as number} cy={dy as number} rx="11" ry="14" fill={c as string} />
              <path d={`M ${dx as number} ${(dy as number) + 14} Q ${(dx as number) - 3} ${(dy as number) + 36} 0 ${(dy as number) + 56}`} fill="none" stroke="#FFFFFF" strokeOpacity="0.7" />
            </g>
          ))}
        </g>
      </Scroll>
      {/* гирлянда флажков */}
      <path d="M 0 22 Q 90 48 180 22 T 360 22" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.5" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} transform={`translate(${14 + i * 30} ${i % 2 ? 36 : 30})`} d="M -6 0 L 6 0 L 0 12 Z" fill={colors[i % colors.length]} />
      ))}
      <rect y="214" width="360" height="66" fill={night ? '#5A3F82' : '#C9A3E0'} />
      <rect y="230" width="360" height="34" fill={night ? '#7A5AA8' : '#EBD3F5'} />
      <Scroll dur={9}>
        {[[26, 244, 0], [100, 266, 30], [170, 240, 60], [250, 262, 15], [320, 248, 45]].map(([x, y, r], i) => (
          <rect key={x as number} x={x as number} y={y as number} width="7" height="3.4" fill={colors[i % colors.length]} transform={`rotate(${r} ${x} ${y})`} />
        ))}
      </Scroll>
      {night &&
        [20, 90, 160, 230, 300].map((x, i) => (
          <circle key={x} cx={x} cy="214" r="3" fill="#FFE9A8" style={{ animation: `pet-twinkle ${1.4 + i * 0.3}s ease-in-out infinite` }} />
        ))}
    </>
  );
}

export function WalkScene({ id, tod }: { id: WalkId; tod: Tod }) {
  return (
    <svg viewBox="0 0 360 280" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
      <SkyArt id={`ws-${id}`} tod={tod} winter={id === 'winter'} />
      {id === 'park' && <ParkArt tod={tod} />}
      {id === 'beach' && <BeachArt tod={tod} />}
      {id === 'forest' && <ForestArt tod={tod} />}
      {id === 'city' && <CityArt tod={tod} />}
      {id === 'winter' && <WinterArt tod={tod} />}
      {id === 'fair' && <FairArt tod={tod} />}
      {tod === 'dusk' && <rect width="360" height="280" fill="#FF8A5B" opacity="0.08" />}
      {tod === 'night' && <rect width="360" height="280" fill="#050722" opacity="0.18" />}
    </svg>
  );
}
