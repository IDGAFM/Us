import { DreamCloud, FridgeStickies, WindowWeather } from './ExtrasUI';
import { type DreamItem, type FridgeNote, type WeatherKind } from './petExtras';
import { ROOM_ITEMS } from './logic';
import { type RoomId } from './types';
import { SCENE_H } from './stageGeom';

/* ───────────────────── КОМНАТЫ ДОМА ───────────────────── */
export const Stars = ({ list, op = 0.9 }: { list: number[][]; op?: number }) => (
  <g fill="#FFF6C9" opacity={op}>
    {list.map(([x, y, r], i) => (
      <circle key={i} cx={x} cy={y} r={r} style={{ animation: `pet-twinkle ${2 + (i % 3)}s ease-in-out ${(i % 4) * 0.4}s infinite` }} />
    ))}
  </g>
);


/** Гирлянда с разноцветными лампочками */
export const FairyLights = ({ y = 10, sag = 22, n = 11 }: { y?: number; sag?: number; n?: number }) => {
  const cols = ['#FF8FA3', '#FFD58A', '#7FD6C2', '#A594FF', '#7FB8FF'];
  const pts = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    return [t * 360, y + 4 * Math.sin(t * Math.PI) * 0 + sag * 4 * t * (1 - t)] as const;
  });
  return (
    <g>
      <path d={`M 0 ${y} Q 180 ${y + sag * 2} 360 ${y}`} fill="none" stroke="#3A2A4A" strokeOpacity="0.6" strokeWidth="1.5" />
      {pts.map(([x, yy], i) => (
        <g key={i}>
          <circle cx={x} cy={yy + 5} r="9" fill={cols[i % 5]} opacity="0.18" style={{ animation: `pet-twinkle ${1.6 + (i % 4) * 0.5}s ease-in-out ${i * 0.17}s infinite` }} />
          <circle cx={x} cy={yy + 5} r="3.2" fill={cols[i % 5]} style={{ animation: `pet-twinkle ${1.6 + (i % 4) * 0.5}s ease-in-out ${i * 0.17}s infinite` }} />
        </g>
      ))}
    </g>
  );
};

/** Пылинки в луче света */
export const Motes = ({ list }: { list: number[][] }) => (
  <g fill="#FFF6D6">
    {list.map(([x, y, r], i) => (
      <circle key={i} cx={x} cy={y} r={r} style={{ animation: `room-mote ${6 + (i % 4) * 1.5}s ease-in-out ${i * 0.7}s infinite` }} />
    ))}
  </g>
);

export const WallClock = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="15" fill="#FFF8EA" stroke="#C9A06E" strokeWidth="3" />
    {Array.from({ length: 12 }, (_, i) => (
      <line key={i} x1="0" y1="-12" x2="0" y2={i % 3 ? -11 : -9.5} stroke="#8A6F4A" strokeWidth="1.2" transform={`rotate(${i * 30})`} />
    ))}
    <line x1="0" y1="0" x2="0" y2="-8" stroke="#5A424E" strokeWidth="2.4" strokeLinecap="round" style={{ animation: 'walk-spin 720s linear infinite', transformOrigin: '0 0' }} />
    <line x1="0" y1="0" x2="0" y2="-11.5" stroke="#E5629A" strokeWidth="1.6" strokeLinecap="round" style={{ animation: 'walk-spin 60s linear infinite', transformOrigin: '0 0' }} />
    <circle r="1.8" fill="#5A424E" />
  </g>
);

export function LivingArt({
  night,
  weather,
  frameSrc,
  onFrame,
}: {
  night: boolean;
  weather?: WeatherKind | null;
  frameSrc?: string | null;
  onFrame?: () => void;
}) {
  return (
    <>
      <defs>
        <linearGradient id="lv-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#2A2046' : '#6B4777'} />
          <stop offset="1" stopColor={night ? '#1E1636' : '#4A3159'} />
        </linearGradient>
        <linearGradient id="lv-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#4B3350' : '#A06E52'} />
          <stop offset="1" stopColor={night ? '#33223A' : '#6E4733'} />
        </linearGradient>
        <linearGradient id="lv-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={night ? '#10143A' : '#78C6F5'} />
          <stop offset="1" stopColor={night ? '#2B2F6B' : '#CFEBFF'} />
        </linearGradient>
        <radialGradient id="lv-lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFD58A" stopOpacity={night ? 0.6 : 0.3} />
          <stop offset="1" stopColor="#FFD58A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height={SCENE_H} fill="url(#lv-wall)" />
      {Array.from({ length: 15 }, (_, i) => (
        <rect key={i} x={i * 24 + 10} y="0" width="6" height="190" fill="#FFFFFF" opacity="0.04" />
      ))}
      <rect y="150" width="360" height="40" fill="#FFFFFF" opacity="0.06" />
      <line x1="0" y1="150" x2="360" y2="150" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="2" />

      {/* пол */}
      <rect y="190" width="360" height={SCENE_H - 190} fill="url(#lv-floor)" />
      {[204, 222, 243, 267, 296, 330, 368].map((y, i) => (
        <g key={y}>
          <line x1="0" y1={y} x2="360" y2={y} stroke="#000000" strokeOpacity="0.16" />
          {Array.from({ length: 6 }, (_, k) => (
            <line key={k} x1={k * 64 + (i % 2) * 32 + 10} y1={y - 16 - i * 3} x2={k * 64 + (i % 2) * 32 + 10} y2={y} stroke="#000000" strokeOpacity="0.1" />
          ))}
        </g>
      ))}
      <rect y="186" width="360" height="6" fill="#E8D3B8" opacity="0.55" />

      {/* окно */}
      <g transform="translate(250 28)">
        <rect width="84" height="106" rx="6" fill="#EAD9BF" />
        <rect x="6" y="6" width="72" height="94" rx="3" fill="url(#lv-sky)" />
        {night ? (
          <>
            <Stars list={[[20, 22, 1.4], [58, 18, 1.2], [44, 44, 1.5], [24, 70, 1.1], [64, 66, 1.3]]} />
            <path d="M 52 26 a 11 11 0 1 0 12 14 a 9 9 0 1 1 -12 -14 z" fill="#FFF3B8" />
          </>
        ) : (
          <>
            <circle cx="58" cy="26" r="10" fill="#FFE27A" />
            <g fill="#FFFFFF" opacity="0.95">
              <ellipse cx="26" cy="46" rx="14" ry="6" />
              <ellipse cx="36" cy="42" rx="10" ry="6" />
            </g>
          </>
        )}
        {weather && <WindowWeather kind={weather} x={6} y={6} w={72} h={94} id="ww-living" night={night} />}
        <path d="M 42 6 V 100 M 6 52 H 78" stroke="#EAD9BF" strokeWidth="4" />
        <path d="M 0 0 Q 22 44 8 112 L -10 112 L -10 0 Z" fill="#E86A8A" opacity="0.92" />
        <path d="M 84 0 Q 62 44 76 112 L 94 112 L 94 0 Z" fill="#E86A8A" opacity="0.92" />
        <rect x="-6" y="102" width="96" height="7" rx="3" fill="#C9B08A" />
      </g>

      {/* диван под окном */}
      <g>
        <rect x="236" y="146" width="118" height="46" rx="12" fill="#7C5BB5" />
        <rect x="230" y="170" width="130" height="26" rx="10" fill="#8F6FCC" />
        <rect x="224" y="158" width="16" height="40" rx="8" fill="#6A4AA3" />
        <rect x="348" y="158" width="16" height="40" rx="8" fill="#6A4AA3" />
        <rect x="248" y="152" width="30" height="26" rx="8" fill="#FF9EC0" />
        <rect x="316" y="154" width="28" height="24" rx="8" fill="#FFD58A" />
        <rect x="238" y="196" width="8" height="8" rx="2" fill="#4A3159" />
        <rect x="342" y="196" width="8" height="8" rx="2" fill="#4A3159" />
      </g>

      {/* полка с книгами и рамкой */}
      <g transform="translate(116 62)">
        <rect x="0" y="40" width="124" height="6" rx="2" fill="#C9A06E" />
        {[[6, 14, 8, '#FF8FA3'], [15, 8, 7, '#7FD6C2'], [23, 16, 8, '#FFD58A'], [32, 11, 7, '#A594FF']].map(([x, h, w, c], i) => (
          <rect key={i} x={x as number} y={40 - (h as number)} width={w as number} height={h as number} rx="1.5" fill={c as string} />
        ))}
        <g
          style={onFrame ? { pointerEvents: 'auto', cursor: 'pointer' } : undefined}
          onClick={
            onFrame
              ? (e) => {
                  e.stopPropagation();
                  onFrame();
                }
              : undefined
          }
        >
          <rect x="44" y="3" width="38" height="37" rx="3" fill="#FFF3D6" stroke="#C9A06E" strokeWidth="3" />
          {frameSrc ? (
            <>
              <defs>
                <clipPath id="lv-frame-clip">
                  <rect x="48.5" y="7.5" width="29" height="28" rx="1.5" />
                </clipPath>
              </defs>
              <rect x="48.5" y="7.5" width="29" height="28" rx="1.5" fill="#FFFFFF" />
              <image href={frameSrc} x="48.5" y="7.5" width="29" height="28" preserveAspectRatio="xMidYMid slice" clipPath="url(#lv-frame-clip)" />
              <rect x="48.5" y="7.5" width="29" height="28" rx="1.5" fill="none" stroke="#000000" strokeOpacity="0.18" />
            </>
          ) : (
            <>
              <path d="M 50 33 L 60 20 L 68 28 L 73 23 L 76 33 Z" fill="#7FD6C2" />
              <circle cx="68" cy="14" r="3.4" fill="#FFD58A" />
            </>
          )}
        </g>
        <rect x="92" y="28" width="16" height="12" rx="3" fill="#E58F6B" />
        <path d="M 100 28 Q 92 14 98 8 M 100 28 Q 108 14 104 6 M 100 28 Q 100 12 100 4" stroke="#6BBF6B" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>

      {/* торшер */}
      <circle cx="40" cy="118" r="56" fill="url(#lv-lamp)" />
      <g>
        <rect x="38.5" y="124" width="3" height="62" fill="#C9A06E" />
        <ellipse cx="40" cy="188" rx="13" ry="3.5" fill="#6E4733" />
        <path d="M 24 124 L 56 124 L 50 100 L 30 100 Z" fill="#FFE2A8" />
      </g>

      {/* большое растение */}
      <g transform="translate(206 206)">
        <path d="M -16 0 L -12 -26 L 12 -26 L 16 0 Z" fill="#E58F6B" />
        <rect x="-14" y="-30" width="28" height="6" rx="3" fill="#C96F4C" />
        {[[-18, -64, -30], [-6, -78, -10], [8, -72, 14], [20, -56, 34], [0, -52, 0]].map(([x, y, r], i) => (
          <path key={i} d={`M 0 -28 Q ${x} ${y + 24} ${x} ${y}`} stroke="#4FA86B" strokeWidth="9" strokeLinecap="round" fill="none" style={{ transformOrigin: '0 -28px', animation: `pet-ear-${i % 2 ? 'r' : 'l'} ${5 + i}s ease-in-out infinite` }} transform={`rotate(${r * 0.3})`} />
        ))}
      </g>
      <FairyLights y={6} sag={14} n={12} />
      <Motes list={[[60, 60, 1.6], [96, 110, 1.2], [150, 90, 1.4], [210, 140, 1.1], [300, 100, 1.5]]} />

      {/* ковёр */}
      <ellipse cx="180" cy="302" rx="150" ry="40" fill="#C94F6E" opacity="0.6" />
      <ellipse cx="180" cy="302" rx="128" ry="31" fill="none" stroke="#FFD58A" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="7 6" />
      <ellipse cx="180" cy="302" rx="70" ry="16" fill="#FFD58A" opacity="0.12" />
    </>
  );
}

export function KitchenArt({
  night,
  full,
  bowlFood,
  weather,
  notes = [],
  fresh = 0,
  onFridge,
}: {
  night: boolean;
  full: boolean;
  bowlFood?: string | null;
  weather?: WeatherKind | null;
  notes?: FridgeNote[];
  fresh?: number;
  onFridge?: () => void;
}) {
  return (
    <>
      <defs>
        <linearGradient id="kt-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7E8CE" />
          <stop offset="1" stopColor="#E8D2AA" />
        </linearGradient>
        <pattern id="kt-tile" width="30" height="30" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="28" height="28" rx="3" fill="#FFF8EA" stroke="#E4D0A8" />
        </pattern>
        <pattern id="kt-floor" width="40" height="28" patternUnits="userSpaceOnUse">
          <rect width="20" height="14" fill="#F8EBD2" />
          <rect x="20" y="14" width="20" height="14" fill="#F8EBD2" />
          <rect x="20" width="20" height="14" fill="#E2C9A0" />
          <rect y="14" width="20" height="14" fill="#E2C9A0" />
        </pattern>
        <radialGradient id="kt-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFE9A8" stopOpacity="0.7" />
          <stop offset="1" stopColor="#FFE9A8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height={SCENE_H} fill="url(#kt-wall)" />
      <rect y="98" width="360" height="62" fill="url(#kt-tile)" />
      <rect y="204" width="360" height={SCENE_H - 204} fill="url(#kt-floor)" />

      <g transform="translate(236 24)"><WallClock x={0} y={0} /></g>
      {/* верхние шкафчики */}
      {[14, 60, 106].map((x, i) => (
        <g key={x}>
          <rect x={x} y="22" width="42" height="62" rx="4" fill="#8CC7B0" stroke="#6BA692" strokeWidth="1.5" />
          <rect x={x + 4} y="26" width="34" height="54" rx="2" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" />
          <circle cx={x + (i === 1 ? 36 : 36)} cy="58" r="2.6" fill="#FFF8EA" />
        </g>
      ))}
      <rect x="10" y="84" width="142" height="5" rx="2" fill="#6BA692" />

      {/* окно */}
      <g transform="translate(168 30)">
        <rect width="62" height="68" rx="5" fill="#FFFFFF" stroke="#D9C7A2" strokeWidth="2" />
        <rect x="5" y="5" width="52" height="58" rx="2" fill={night ? '#20245A' : '#A9DEFA'} />
        {night ? <Stars list={[[16, 18, 1.3], [40, 14, 1.2], [30, 36, 1.4]]} /> : <circle cx="42" cy="20" r="7" fill="#FFE27A" />}
        {weather && <WindowWeather kind={weather} x={5} y={5} w={52} h={58} id="ww-kitchen" night={night} />}
        <path d="M 31 5 V 63 M 5 34 H 57" stroke="#FFFFFF" strokeWidth="3" />
        <rect x="-4" y="66" width="70" height="5" rx="2" fill="#C9A06E" />
        <rect x="6" y="56" width="12" height="10" rx="2" fill="#E58F6B" />
        <path d="M 12 56 Q 6 44 10 38 M 12 56 Q 18 44 16 36" stroke="#6BBF6B" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>

      {/* лампа */}
      <line x1="198" y1="0" x2="198" y2="14" stroke="#8A6F4A" strokeWidth="2" />
      <path d="M 184 28 Q 198 8 212 28 Z" fill="#E58F6B" />
      <circle cx="198" cy="40" r="46" fill="url(#kt-glow)" opacity={night ? 1 : 0.45} />

      {/* столешница, шкафы, плита */}
      <rect x="0" y="150" width="252" height="10" rx="2" fill="#C99B6B" />
      <rect x="0" y="160" width="252" height="46" fill="#8CC7B0" />
      {[0, 63, 126, 189].map((x) => (
        <g key={x}>
          <rect x={x + 4} y="165" width="55" height="36" rx="3" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" />
          <circle cx={x + 52} cy="183" r="2.4" fill="#FFF8EA" />
        </g>
      ))}
      <g>
        <rect x="150" y="120" width="40" height="30" rx="5" fill="#B7B7C7" stroke="#8E8EA3" strokeWidth="2" />
        <rect x="146" y="116" width="48" height="6" rx="3" fill="#8E8EA3" />
        <g fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.75">
          <path d="M 160 108 q 5 -6 0 -12" style={{ animation: 'pet-twinkle 1.8s ease-in-out infinite' }} />
          <path d="M 172 108 q 5 -6 0 -12" style={{ animation: 'pet-twinkle 1.8s ease-in-out .5s infinite' }} />
        </g>
      </g>
      <g>
        <rect x="20" y="132" width="26" height="18" rx="3" fill="#FFD58A" />
        <rect x="22" y="126" width="22" height="6" rx="2" fill="#E5A82A" />
        <rect x="54" y="128" width="22" height="22" rx="3" fill="#FF9EC0" />
        <rect x="56" y="122" width="18" height="6" rx="2" fill="#E5629A" />
      </g>

      {/* холодильник */}
      <g>
        <rect x="262" y="30" width="82" height="176" rx="9" fill="#D3ECF5" stroke="#A0C9D8" strokeWidth="2" />
        <line x1="262" y1="94" x2="344" y2="94" stroke="#A0C9D8" strokeWidth="2" />
        <rect x="270" y="48" width="5" height="30" rx="2.5" fill="#8EB6C6" />
        <rect x="270" y="108" width="5" height="40" rx="2.5" fill="#8EB6C6" />
        <rect x="288" y="44" width="16" height="16" rx="2" fill="#FFFFFF" />
        <path d="M 291 56 l 4 -6 l 4 4 l 3 -3 l 0 5 z" fill="#7FD6C2" />
        <circle cx="318" cy="52" r="5" fill="#FF8FA3" />
        <rect x="302" y="68" width="18" height="6" rx="2" fill="#FFD58A" />
        <circle cx="296" cy="72" r="4" fill="#A594FF" />
        {onFridge && <FridgeStickies notes={notes} fresh={fresh} onOpen={onFridge} />}
      </g>

      {/* мисочки */}
      <g transform="translate(112 330)">
        <ellipse cx="0" cy="4" rx="26" ry="7" fill="#000000" opacity="0.18" />
        <path d="M -24 -2 Q 0 18 24 -2 L 20 -10 L -20 -10 Z" fill="#FF8FA3" stroke="#E5629A" strokeWidth="2" />
        <ellipse cx="0" cy="-10" rx="20" ry="5" fill="#C9456E" />
        {full && !bowlFood && <path d="M -15 -10 Q -8 -22 0 -20 Q 8 -22 15 -10 Z" fill="#C98A52" />}
        {bowlFood && (
          <text key={bowlFood} x="0" y="-8" textAnchor="middle" fontSize="26" style={{ animation: 'bowl-drop 0.7s cubic-bezier(.3,1.6,.5,1) both' }}>
            {bowlFood}
          </text>
        )}
      </g>
      <g transform="translate(168 332)">
        <ellipse cx="0" cy="3" rx="20" ry="6" fill="#000000" opacity="0.18" />
        <path d="M -18 -2 Q 0 14 18 -2 L 15 -9 L -15 -9 Z" fill="#7FB8FF" stroke="#4F8BE0" strokeWidth="2" />
        <ellipse cx="0" cy="-9" rx="15" ry="4" fill="#AEE0FF" />
      </g>
      {night && <rect width="360" height={SCENE_H} fill="#0B0620" opacity="0.22" />}
    </>
  );
}

export function BathArt({ night, loo }: { night: boolean; loo: 'tray' | 'pad' | 'toilet' }) {
  return (
    <>
      <defs>
        <pattern id="bt-tile" width="26" height="26" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="24" height="24" rx="3" fill="#D9F1F5" stroke="#B3DCE4" />
        </pattern>
        <pattern id="bt-floor" width="40" height="28" patternUnits="userSpaceOnUse">
          <rect width="20" height="14" fill="#EAF6F8" />
          <rect x="20" y="14" width="20" height="14" fill="#EAF6F8" />
          <rect x="20" width="20" height="14" fill="#CFE6EC" />
          <rect y="14" width="20" height="14" fill="#CFE6EC" />
        </pattern>
        <linearGradient id="bt-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B7EBFA" />
          <stop offset="1" stopColor="#7BCDE6" />
        </linearGradient>
      </defs>
      <rect width="360" height={SCENE_H} fill="url(#bt-tile)" />
      <rect y="82" width="360" height="10" fill="#7CC8D6" />
      <rect y="206" width="360" height={SCENE_H - 206} fill="url(#bt-floor)" />
      <rect y="202" width="360" height="6" fill="#FFFFFF" opacity="0.7" />

      {/* матовое окошко */}
      <g transform="translate(150 22)">
        <rect width="62" height="52" rx="4" fill="#FFFFFF" stroke="#B3DCE4" strokeWidth="2" />
        <rect x="4" y="4" width="54" height="44" rx="2" fill={night ? '#6C86C9' : '#CBEFFF'} opacity="0.9" />
        <path d="M 31 4 V 48 M 4 26 H 58" stroke="#FFFFFF" strokeWidth="2.5" />
      </g>

      {/* полотенца */}
      <g>
        <line x1="14" y1="40" x2="104" y2="40" stroke="#B88A55" strokeWidth="3" strokeLinecap="round" />
        <rect x="24" y="40" width="28" height="40" rx="3" fill="#FF9EC0" />
        <rect x="24" y="68" width="28" height="4" fill="#FFFFFF" opacity="0.7" />
        <rect x="60" y="40" width="28" height="36" rx="3" fill="#FFD58A" />
        <rect x="60" y="64" width="28" height="4" fill="#FFFFFF" opacity="0.7" />
      </g>

      {/* зеркало и раковина */}
      <g>
        <ellipse cx="288" cy="72" rx="30" ry="38" fill="#EAFAFF" stroke="#C9A24E" strokeWidth="4" />
        <path d="M 274 58 L 286 44 M 278 70 L 296 50" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
        <rect x="244" y="132" width="84" height="74" rx="6" fill="#FFFFFF" stroke="#D2E5EA" strokeWidth="2" />
        <path d="M 286 138 V 204 M 244 168 H 328" stroke="#D2E5EA" strokeWidth="2" />
        <rect x="240" y="124" width="92" height="14" rx="7" fill="#F4FBFD" stroke="#D2E5EA" strokeWidth="2" />
        <path d="M 286 124 V 112 Q 286 104 296 104" fill="none" stroke="#9DB6C0" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* ванна */}
      <g>
        <path d="M 30 118 V 140 M 22 118 H 40" stroke="#9DB6C0" strokeWidth="4" strokeLinecap="round" fill="none" />
        <rect x="6" y="146" width="140" height="58" rx="16" fill="#FFFFFF" stroke="#CFE3E8" strokeWidth="2.5" />
        <rect x="14" y="152" width="124" height="18" rx="8" fill="url(#bt-water)" />
        {[[28, 156, 5], [44, 160, 3.5], [62, 156, 4.5], [88, 159, 3], [112, 156, 5], [126, 160, 3.5]].map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1" />
        ))}
        <circle cx="22" cy="206" r="5" fill="#CFE3E8" />
        <circle cx="130" cy="206" r="5" fill="#CFE3E8" />
        <text x="96" y="156" fontSize="22">🐥</text>
      </g>

      {/* пузырьки над ванной */}
      <g fill="#FFFFFF" stroke="#BFE6FF" strokeWidth="1" opacity="0.9">
        {[[30, 0], [60, 1], [90, 2], [118, 3], [46, 4], [104, 5]].map(([x, i]) => (
          <circle key={i} cx={x} cy="150" r={3 + (i % 3)} style={{ animation: `bath-bubble ${3 + (i % 3)}s ease-in ${i * 0.6}s infinite` }} />
        ))}
      </g>
      {/* свечка */}
      <g transform="translate(222 124)">
        <rect x="-5" y="0" width="10" height="14" rx="2" fill="#FFE9C2" />
        <path d="M 0 -9 Q 5 -3 0 0 Q -5 -3 0 -9 Z" fill="#FFB454" style={{ transformOrigin: '0 0', animation: 'pet-twinkle 0.9s ease-in-out infinite' }} />
        <circle cy="-4" r="12" fill="#FFD58A" opacity="0.22" />
      </g>
      {/* коврик */}
      <ellipse cx="150" cy="300" rx="104" ry="24" fill="#FFB5C8" opacity="0.88" />
      <ellipse cx="150" cy="300" rx="82" ry="17" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeDasharray="5 4" />

      {/* туалет питомца */}
      <g transform="translate(298 272)">
        {loo === 'tray' && (
          <g>
            <rect x="-34" y="-4" width="68" height="20" rx="7" fill="#6EC6C0" stroke="#4FA6A0" strokeWidth="2" />
            <rect x="-28" y="-9" width="56" height="10" rx="5" fill="#EAD9B0" />
            {[[-16, -5], [-4, -6], [10, -4], [20, -6]].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="#C9B07A" />
            ))}
          </g>
        )}
        {loo === 'pad' && (
          <g>
            <path d="M -36 8 L -26 -10 L 36 -10 L 28 8 Z" fill="#FFFFFF" stroke="#9FC7D6" strokeWidth="2" />
            <path d="M -24 4 L -17 -6 L 28 -6 L 22 4 Z" fill="none" stroke="#BFD9E4" strokeDasharray="4 3" />
            <circle cx="0" cy="-1" r="3" fill="#BFD9E4" />
            <circle cx="-6" cy="-5" r="1.6" fill="#BFD9E4" />
            <circle cx="6" cy="-5" r="1.6" fill="#BFD9E4" />
          </g>
        )}
        {loo === 'toilet' && (
          <g>
            <rect x="-16" y="-44" width="32" height="26" rx="5" fill="#FFFFFF" stroke="#CFE3E8" strokeWidth="2" />
            <rect x="-6" y="-48" width="12" height="5" rx="2" fill="#9DB6C0" />
            <ellipse cx="0" cy="-12" rx="25" ry="9" fill="#F4FBFD" stroke="#CFE3E8" strokeWidth="2" />
            <path d="M -22 -10 Q -20 12 0 14 Q 20 12 22 -10 Z" fill="#FFFFFF" stroke="#CFE3E8" strokeWidth="2" />
          </g>
        )}
      </g>
      {night && <rect width="360" height={SCENE_H} fill="#0B0620" opacity="0.18" />}
    </>
  );
}

export function BedroomArt({ sleeping }: { sleeping: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="bd-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3B2C6E" />
          <stop offset="1" stopColor="#261B4D" />
        </linearGradient>
        <linearGradient id="bd-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4A3873" />
          <stop offset="1" stopColor="#2C2150" />
        </linearGradient>
        <radialGradient id="bd-lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFD58A" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFD58A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="bd-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#DCE6FF" stopOpacity="0.35" />
          <stop offset="1" stopColor="#DCE6FF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="360" height={SCENE_H} fill="url(#bd-wall)" />
      {/* звёздные обои */}
      <Stars
        list={[[20, 20, 1.3], [60, 54, 1.1], [100, 24, 1.4], [300, 20, 1.2], [330, 58, 1.1], [260, 34, 1.5], [20, 110, 1.1], [92, 120, 1.2], [236, 120, 1.1]]}
        op={0.45}
      />
      <rect y="190" width="360" height={SCENE_H - 190} fill="url(#bd-floor)" />
      <rect y="186" width="360" height="6" fill="#6B55A0" opacity="0.7" />

      {/* гирлянда со звёздами */}
      <path d="M 0 14 Q 90 38 180 14 T 360 14" fill="none" stroke="#FFD58A" strokeOpacity="0.5" strokeWidth="1.5" />
      {[30, 90, 150, 210, 270, 330].map((x, i) => (
        <path
          key={x}
          transform={`translate(${x} ${i % 2 ? 24 : 30})`}
          d="M 0 -6 l 2 4 l 4.5 .6 l -3.2 3 l .8 4.4 l -4.1 -2.2 l -4.1 2.2 l .8 -4.4 l -3.2 -3 l 4.5 -.6 z"
          fill="#FFD58A"
          style={{ animation: `pet-twinkle ${2 + (i % 3)}s ease-in-out ${i * 0.3}s infinite` }}
        />
      ))}

      {/* окно с луной */}
      <g transform="translate(74 44)">
        <rect width="84" height="92" rx="40" ry="14" fill="#E6D9FF" />
        <rect x="6" y="6" width="72" height="80" rx="36" ry="10" fill="#141848" />
        <Stars list={[[20, 26, 1.4], [58, 20, 1.2], [30, 56, 1.1], [62, 52, 1.5], [44, 34, 1]]} />
        <path d="M 46 22 a 14 14 0 1 0 16 18 a 11 11 0 1 1 -16 -18 z" fill="#FFF3B8" />
        <path d="M 42 6 V 86 M 6 48 H 78" stroke="#E6D9FF" strokeWidth="3.5" />
        <path d="M -4 0 Q 14 40 4 100 L -14 100 L -14 0 Z" fill="#8F7BD6" opacity="0.9" />
        <path d="M 88 0 Q 70 40 80 100 L 98 100 L 98 0 Z" fill="#8F7BD6" opacity="0.9" />
      </g>

      {/* тумбочка с ночником */}
      <circle cx="44" cy="136" r="48" fill="url(#bd-lamp)" opacity={sleeping ? 0.75 : 0.45} />
      <g>
        <rect x="18" y="156" width="52" height="48" rx="5" fill="#8C6BC4" stroke="#6E50A8" strokeWidth="2" />
        <line x1="18" y1="180" x2="70" y2="180" stroke="#6E50A8" strokeWidth="2" />
        <circle cx="44" cy="168" r="2.4" fill="#FFD58A" />
        <circle cx="44" cy="192" r="2.4" fill="#FFD58A" />
        <rect x="42" y="140" width="4" height="16" fill="#C9A06E" />
        <path d="M 28 140 L 60 140 L 54 120 L 34 120 Z" fill="#FFE2A8" />
      </g>

      {/* кровать: большая, с пышным матрасом и подушкой */}
      <g transform="translate(-34 0)">
        <rect x="200" y="98" width="152" height="106" rx="16" fill="#7A5AA8" />
        <rect x="208" y="106" width="136" height="60" rx="10" fill="#8D6DBE" />
        {[222, 252, 282, 312].map((x) => (
          <circle key={x} cx={x} cy="122" r="3" fill="#FFD58A" opacity="0.8" />
        ))}
        <rect x="190" y="176" width="166" height="30" rx="10" fill="#A78BE0" />
        <rect x="194" y="158" width="158" height="26" rx="12" fill="#F6F0FF" />
        <rect x="194" y="176" width="158" height="6" rx="3" fill="#D9CBF5" />
        <rect x="196" y="204" width="9" height="14" rx="2" fill="#5A4090" />
        <rect x="342" y="204" width="9" height="14" rx="2" fill="#5A4090" />
        <ellipse cx="296" cy="157" rx="30" ry="13" fill="#FFFFFF" stroke="#E2D8F8" strokeWidth="2" />
        <ellipse cx="296" cy="154" rx="18" ry="5" fill="#F1EAFF" />
        {!sleeping && (
          <g>
            <rect x="204" y="150" width="84" height="26" rx="10" fill="#FF9EC0" />
            {[222, 244, 266].map((x) => (
              <line key={x} x1={x} y1="152" x2={x} y2="174" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="4" />
            ))}
            <circle cx="250" cy="140" r="9" fill="#FFD58A" />
            <circle cx="247" cy="137" r="1.5" fill="#8C5811" />
            <circle cx="253" cy="137" r="1.5" fill="#8C5811" />
          </g>
        )}
      </g>

      {/* мобиль со звёздами над кроватью */}
      <g transform="translate(246 0)"><g style={{ transformOrigin: '0 0', animation: 'pet-tail 5s ease-in-out infinite' }}>
        <line x1="0" y1="0" x2="0" y2="40" stroke="#C9A06E" strokeWidth="1.5" />
        <line x1="-26" y1="40" x2="26" y2="40" stroke="#C9A06E" strokeWidth="2" strokeLinecap="round" />
        {[[-24, 14, '#FFD58A'], [0, 26, '#FF9EC0'], [24, 12, '#7FD6C2']].map(([dx, h, c]) => (
          <g key={dx as number}>
            <line x1={dx as number} y1="40" x2={dx as number} y2={40 + (h as number)} stroke="#C9A06E" strokeWidth="1" />
            <path transform={`translate(${dx} ${46 + (h as number)})`} d="M 0 -7 l 2.2 4.6 l 5 .7 l -3.6 3.4 l .9 5 l -4.5 -2.4 l -4.5 2.4 l .9 -5 l -3.6 -3.4 l 5 -.7 z" fill={c as string} />
          </g>
        ))}
      </g></g>

      {/* падающая звезда */}
      <g style={{ animation: 'star-shoot 7s ease-in 2s infinite' }}>
        <line x1="0" y1="0" x2="-26" y2="-9" stroke="#FFF6C9" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        <circle r="2.4" fill="#FFFFFF" />
      </g>
      <Motes list={[[100, 80, 1.4], [170, 150, 1.2], [230, 60, 1.5]]} />

      {/* ящик с игрушками */}
      <g transform="translate(84 168)">
        <rect width="46" height="34" rx="5" fill="#FFB86B" stroke="#E5953A" strokeWidth="2" />
        <rect y="8" width="46" height="5" fill="#E5953A" opacity="0.7" />
        <circle cx="12" cy="-4" r="8" fill="#FF8FA3" />
        <circle cx="30" cy="-6" r="7" fill="#7FD6C2" />
        <path d="M 38 -2 l 3 -8 l 3 8 z" fill="#FFD58A" />
      </g>

      {/* мягкий коврик */}
      <ellipse cx="170" cy="304" rx="140" ry="36" fill="#6E50A8" />
      <ellipse cx="170" cy="301" rx="118" ry="28" fill="#A68FE0" />
      <ellipse cx="170" cy="299" rx="84" ry="19" fill="#C6B6F0" />
      {sleeping && (
        <>
          <path d="M 150 44 L 160 330 L 340 330 L 222 44 Z" fill="url(#bd-beam)" />
          <rect width="360" height={SCENE_H} fill="#080420" opacity="0.3" />
        </>
      )}
    </>
  );
}

/** Комната: фон-иллюстрация + предметы + «сюрпризы» */
export function RoomScene({
  room,
  level,
  night,
  sleeping,
  full,
  loo,
  mess,
  puddle,
  onClean,
  onPuddle,
  weather,
  frameSrc,
  onFrame,
  notes,
  freshNotes,
  onFridge,
  dreams,
  bowlFood,
}: {
  room: RoomId;
  level: number;
  night: boolean;
  sleeping: boolean;
  full: boolean;
  loo: 'tray' | 'pad' | 'toilet';
  mess: number;
  puddle: boolean;
  onClean: () => void;
  onPuddle: () => void;
  weather?: WeatherKind | null;
  frameSrc?: string | null;
  onFrame?: () => void;
  notes?: FridgeNote[];
  freshNotes?: number;
  onFridge?: () => void;
  dreams?: DreamItem[];
  bowlFood?: string | null;
}) {
  return (
    <>
      <div key={room} className="pointer-events-none absolute inset-0" style={{ animation: 'pet-fade 0.45s ease-out' }}>
        <svg viewBox={`0 0 360 ${SCENE_H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
          {room === 'living' && <LivingArt night={night} weather={weather} frameSrc={frameSrc} onFrame={onFrame} />}
          {room === 'kitchen' && <KitchenArt night={night} full={full} bowlFood={bowlFood} weather={weather} notes={notes} fresh={freshNotes} onFridge={onFridge} />}
          {room === 'bath' && <BathArt night={night} loo={loo} />}
          {room === 'bedroom' && <BedroomArt sleeping={sleeping} />}
        </svg>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/30 to-transparent" />

      {room === 'living' &&
        ROOM_ITEMS.filter((it) => level >= it.level).map((it) => (
          <span
            key={it.level}
            style={it.anim ? { animation: it.anim } : undefined}
            className={`pointer-events-none absolute opacity-90 drop-shadow ${it.cls}`}
          >
            {it.text ?? it.emoji}
          </span>
        ))}

      {room === 'bedroom' && sleeping && (
        <svg viewBox={`0 0 360 ${SCENE_H}`} preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 z-[3] h-full w-full" style={{ animation: 'pet-fade 1.2s ease-out 1.5s both' }}>
          <defs>
            <linearGradient id="bd-quilt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFB3CE" />
              <stop offset="1" stopColor="#FF8FB5" />
            </linearGradient>
          </defs>
          <g style={{ transformOrigin: '206px 210px', animation: 'bed-breathe 4.6s cubic-bezier(.37,0,.63,1) infinite' }}>
            <path d="M 160 208 C 156 164, 166 124, 196 116 C 212 112, 226 116, 236 124 C 244 134, 246 162, 244 176 C 254 184, 256 200, 250 206 C 246 210, 238 210, 230 210 L 170 210 C 163 210, 160 210, 160 208 Z" fill="url(#bd-quilt)" />
            {[178, 196, 214].map((x) => (
              <path key={x} d={`M ${x} 122 Q ${x + 6} 168 ${x} 206`} fill="none" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="3.5" strokeLinecap="round" />
            ))}
            <path d="M 236 124 C 244 134, 246 162, 244 176" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="5" strokeLinecap="round" />
          </g>
        </svg>
      )}

      {room === 'bedroom' && sleeping && dreams && dreams.length > 0 && <DreamCloud items={dreams} />}

      {room === 'bath' && mess > 0 && (
        <div className="absolute z-[5] flex gap-0.5" style={{ left: '72%', top: '79%' }}>
          {Array.from({ length: mess }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClean();
              }}
              style={{ animation: 'walk-float 1.8s ease-in-out infinite', animationDelay: `${i * 0.25}s` }}
              className="pointer-events-auto text-2xl drop-shadow active:scale-75"
              title="Убрать"
            >
              💩
            </button>
          ))}
        </div>
      )}
      {room === 'bath' && mess > 0 && (
        <span className="pointer-events-none absolute right-2 bottom-1 z-[5] rounded-full bg-black/45 px-2 py-0.5 text-[10px] text-lilac/90">
          🧹 нажми на кучку, чтобы убрать
        </span>
      )}

      {puddle && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPuddle();
          }}
          className="absolute bottom-3 left-[14%] z-[5] flex items-center gap-1 rounded-full bg-sky-300/25 px-2.5 py-1 text-[11px] font-medium text-sky-100 ring-1 ring-sky-200/50 active:scale-90"
        >
          <span className="text-lg">💦</span>
          <span>Лужица! Убрать</span>
        </button>
      )}
    </>
  );
}
