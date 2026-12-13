import { SCENE_H } from './stageGeom';

/** Улица: детская площадка. Обычный сезон — бассейн и трава, новогодний — снег, ёлка и каток. */
export const POOL = { x: 262, y: 364, rx: 92, ry: 32 };
export const RINK = { x: 196, y: 356, rx: 150, ry: 40 };
export const SWING_SEAT: [number, number] = [50, 224];
export const SLIDE_TOP: [number, number] = [296, 196];
export const SLIDE_END: [number, number] = [334, 292];

const flakes = Array.from({ length: 26 }, (_, i) => ({ x: (i * 53) % 360, d: 4 + (i % 6) * 0.9, s: 1.2 + (i % 3) * 0.7, o: (i * 0.37) % 4 }));

export function OutdoorArt({ ny, night }: { ny: boolean; night: boolean }) {
  const dusk = ny || night;
  return (
    <g>
      <defs>
        <linearGradient id="od-sky" x1="0" y1="0" x2="0" y2="1">
          {dusk ? (
            <>
              <stop offset="0" stopColor="#2B2A63" />
              <stop offset="0.6" stopColor="#7C6BC4" />
              <stop offset="1" stopColor="#F2B8CF" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#7CCBFF" />
              <stop offset="1" stopColor="#E4F6FF" />
            </>
          )}
        </linearGradient>
        <linearGradient id="od-ground" x1="0" y1="0" x2="0" y2="1">
          {ny ? (
            <>
              <stop offset="0" stopColor="#F4F8FF" />
              <stop offset="1" stopColor="#CFE0F5" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#92D86E" />
              <stop offset="1" stopColor="#5FB85A" />
            </>
          )}
        </linearGradient>
        <linearGradient id="od-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9BE3FF" />
          <stop offset="1" stopColor="#3FA9E6" />
        </linearGradient>
        <linearGradient id="od-ice" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#EAF8FF" />
          <stop offset="0.5" stopColor="#BFE6FA" />
          <stop offset="1" stopColor="#E3F5FF" />
        </linearGradient>
        <pattern id="od-rubber" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill={ny ? '#E4ECF7' : '#D98B7A'} />
          <circle cx="5" cy="5" r="1.4" fill="#fff" opacity={ny ? 0.8 : 0.22} />
          <circle cx="15" cy="15" r="1.4" fill="#fff" opacity={ny ? 0.8 : 0.22} />
        </pattern>
      </defs>

      {/* небо */}
      <rect width="360" height="210" fill="url(#od-sky)" />
      {dusk ? (
        <g>
          {Array.from({ length: 22 }, (_, i) => (
            <circle key={i} cx={(i * 67) % 350 + 6} cy={(i * 29) % 110 + 6} r={i % 4 === 0 ? 1.6 : 1} fill="#fff" opacity="0.8">
              <animate attributeName="opacity" values="0.9;0.3;0.9" dur={`${2 + (i % 4)}s`} repeatCount="indefinite" />
            </circle>
          ))}
          <circle cx="290" cy="52" r="24" fill="#FFF6D0" />
          <circle cx="298" cy="46" r="21" fill="#E7DDF8" opacity="0" />
          <circle cx="290" cy="52" r="34" fill="#FFF6D0" opacity="0.16" />
        </g>
      ) : (
        <g>
          <circle cx="300" cy="50" r="28" fill="#FFE98A" />
          <circle cx="300" cy="50" r="42" fill="#FFF3B8" opacity="0.35" />
          {[[50, 54, 1], [150, 34, 0.8], [220, 78, 0.9]].map(([x, y, s], k) => (
            <g key={k} transform={`translate(${x} ${y}) scale(${s})`} opacity="0.95">
              <ellipse cx="0" cy="0" rx="30" ry="11" fill="#fff" />
              <ellipse cx="-14" cy="-6" rx="16" ry="11" fill="#fff" />
              <ellipse cx="12" cy="-8" rx="18" ry="12" fill="#fff" />
              <animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;14 0;0 0" dur={`${18 + k * 6}s`} repeatCount="indefinite" />
            </g>
          ))}
        </g>
      )}

      {/* дальние холмы и домики */}
      <path d="M 0 168 Q 60 132 120 160 Q 190 124 250 156 Q 310 130 360 160 L 360 200 L 0 200 Z" fill={ny ? '#B9C9E8' : '#9ADB84'} />
      <path d="M 0 182 Q 80 156 160 178 Q 250 150 360 180 L 360 204 L 0 204 Z" fill={ny ? '#DCE7F8' : '#7ACB6A'} />
      {[[24, 150], [88, 146], [236, 144], [312, 148]].map(([x, y], k) => (
        <g key={k} transform={`translate(${x} ${y})`}>
          <rect x="0" y="8" width="28" height="24" fill={k % 2 ? '#F2A98A' : '#F7D9A0'} />
          <path d="M -3 10 L 14 -4 L 31 10 Z" fill={ny ? '#FFFFFF' : '#C94F6E'} stroke={ny ? '#CFE0F5' : 'none'} />
          <rect x="9" y="16" width="9" height="9" fill={dusk ? '#FFE9A8' : '#A9DEFA'} />
        </g>
      ))}
      {/* деревья на фоне */}
      {[[8, 160], [128, 158], [200, 156], [346, 160]].map(([x, y], k) =>
        ny ? (
          <g key={k} transform={`translate(${x} ${y})`}>
            <rect x="-2" y="16" width="4" height="12" fill="#6F4A2E" />
            <path d="M 0 -18 L 14 10 L -14 10 Z" fill="#2F7A55" />
            <path d="M 0 -8 L 18 20 L -18 20 Z" fill="#3A9168" />
            <path d="M 0 -18 L 6 -6 L -6 -6 Z" fill="#fff" />
            <path d="M 0 -8 L 9 6 L -9 6 Z" fill="#fff" opacity="0.9" />
          </g>
        ) : (
          <g key={k} transform={`translate(${x} ${y})`}>
            <rect x="-2" y="10" width="4" height="18" fill="#8A5A3C" />
            <circle cx="0" cy="2" r="18" fill="#4FB56A" />
            <circle cx="-8" cy="8" r="11" fill="#5FC77A" />
            <circle cx="9" cy="6" r="12" fill="#45A860" />
          </g>
        ),
      )}

      {/* земля */}
      <rect y="190" width="360" height={SCENE_H - 190} fill="url(#od-ground)" />
      {/* забор */}
      <g>
        <rect x="0" y="196" width="360" height="4" fill={ny ? '#E6EEF9' : '#E9C48A'} />
        <rect x="0" y="206" width="360" height="4" fill={ny ? '#E6EEF9' : '#E9C48A'} />
        {Array.from({ length: 31 }, (_, i) => (
          <g key={i}>
            <path d={`M ${i * 12 + 1} 214 L ${i * 12 + 1} 192 L ${i * 12 + 6} 186 L ${i * 12 + 11} 192 L ${i * 12 + 11} 214 Z`} fill={ny ? '#FFFFFF' : '#F4D9A6'} stroke={ny ? '#C8D8EE' : '#C99A58'} strokeWidth="1" />
            {ny && <path d={`M ${i * 12} 193 Q ${i * 12 + 6} 182 ${i * 12 + 12} 193 Z`} fill="#fff" />}
          </g>
        ))}
      </g>
      {/* гирлянда на заборе */}
      {ny && (
        <g>
          <path d="M 0 200 Q 30 218 60 200 Q 90 218 120 200 Q 150 218 180 200 Q 210 218 240 200 Q 270 218 300 200 Q 330 218 360 200" fill="none" stroke="#2F7A55" strokeWidth="2" />
          {Array.from({ length: 12 }, (_, i) => (
            <circle key={i} cx={i * 30 + 15} cy="212" r="3.4" fill={['#FF6B6B', '#FFE066', '#7FD0FF', '#FF9FDF'][i % 4]}>
              <animate attributeName="opacity" values="1;0.3;1" dur={`${1 + (i % 4) * 0.4}s`} repeatCount="indefinite" />
            </circle>
          ))}
        </g>
      )}
      {/* площадка: резиновое покрытие */}
      <path d="M 10 262 Q 10 252 24 252 L 336 252 Q 350 252 350 262 L 358 410 L 2 410 Z" fill="url(#od-rubber)" opacity={ny ? 0.55 : 0.8} />
      {!ny && (
        <g opacity="0.5">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d={`M ${i * 30 + 6} 262 q 3 -5 6 0 M ${i * 30 + 12} 262 q 3 -7 6 0`} stroke="#4C9E42" strokeWidth="2" fill="none" />
          ))}
        </g>
      )}

      {/* ─── качели ─── */}
      <g transform="translate(14 262)">
        <ellipse cx="46" cy="4" rx="54" ry="6" fill="#000" opacity="0.18" />
        <path d="M 4 4 L 24 -116 L 44 4 M 88 4 L 68 -116 L 48 4" fill="none" stroke="#E5629A" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="14" y="-122" width="68" height="9" rx="4.5" fill="#FF8FB5" stroke="#C94F7E" strokeWidth="1.4" />
        {[34, 62].map((x, k) => (
          <g key={x} style={{ transformOrigin: `${x}px -118px`, animation: `od-sway ${2.6 + k * 0.5}s ease-in-out infinite` }}>
            <line x1={x - 6} y1="-116" x2={x - 6} y2="-44" stroke="#8A8AA0" strokeWidth="1.6" />
            <line x1={x + 6} y1="-116" x2={x + 6} y2="-44" stroke="#8A8AA0" strokeWidth="1.6" />
            <rect x={x - 12} y="-46" width="24" height="6" rx="3" fill="#FFD84A" stroke="#C99A1A" strokeWidth="1.2" />
          </g>
        ))}
      </g>

      {/* ─── горка ─── */}
      <g transform="translate(268 262)">
        <ellipse cx="34" cy="4" rx="56" ry="6" fill="#000" opacity="0.18" />
        <rect x="6" y="-78" width="8" height="82" rx="3" fill="#7B63C9" />
        <rect x="26" y="-78" width="8" height="82" rx="3" fill="#7B63C9" />
        <rect x="0" y="-84" width="44" height="9" rx="4" fill="#B49CFF" stroke="#7B63C9" strokeWidth="1.4" />
        {[-60, -44, -28, -12].map((y) => <rect key={y} x="8" y={y} width="24" height="3.4" rx="1.7" fill="#FFD84A" />)}
        <path d="M 42 -76 Q 78 -66 90 4 L 76 6 Q 66 -50 40 -64 Z" fill="#FF8FB5" stroke="#C94F7E" strokeWidth="1.6" />
        <path d="M 42 -76 Q 72 -64 82 -20" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
        <path d="M 4 -84 L 4 -102 L 40 -102 L 40 -84" fill="none" stroke="#7B63C9" strokeWidth="4" strokeLinejoin="round" />
        <path d="M 2 -104 L 22 -118 L 42 -104 Z" fill="#FF6B6B" stroke="#C94F4F" strokeWidth="1.4" />
      </g>

      {/* ─── песочница ─── */}
      <g transform="translate(112 304)">
        <ellipse cx="38" cy="22" rx="48" ry="7" fill="#000" opacity="0.16" />
        <path d="M 0 0 L 76 0 L 84 22 L -8 22 Z" fill="#E9C48A" stroke="#B8905A" strokeWidth="2" />
        <path d="M -8 22 L 84 22 L 84 28 L -8 28 Z" fill="#B8905A" />
        <path d="M 6 6 L 70 6 L 76 18 L 0 18 Z" fill={ny ? '#F1F5FB' : '#F4DFA6'} />
        {ny ? (
          <g>
            <circle cx="30" cy="8" r="2" fill="#fff" />
            <rect x="42" y="2" width="10" height="9" rx="2" fill="#FF6B6B" />
          </g>
        ) : (
          <g>
            <path d="M 26 14 L 40 4 L 54 14 Z" fill="#E8B766" stroke="#C99A58" />
            <rect x="52" y="4" width="9" height="9" rx="2" fill="#FF6B6B" />
            <path d="M 53 4 l 3 -4 l 3 4" fill="#7FB8FF" />
          </g>
        )}
      </g>

      {/* ─── скамейка ─── */}
      <g transform="translate(150 250)">
        <ellipse cx="0" cy="4" rx="30" ry="4" fill="#000" opacity="0.15" />
        <rect x="-26" y="-22" width="52" height="5" rx="2" fill="#C99362" />
        <rect x="-26" y="-14" width="52" height="5" rx="2" fill="#C99362" />
        <rect x="-26" y="-6" width="52" height="6" rx="2" fill="#B07A4A" />
        <rect x="-24" y="0" width="4" height="7" fill="#5A3A22" />
        <rect x="20" y="0" width="4" height="7" fill="#5A3A22" />
        {ny && <path d="M -26 -23 Q 0 -32 26 -23 Z" fill="#fff" />}
      </g>

      {/* ─── бассейн / каток ─── */}
      {ny ? (
        <g>
          <ellipse cx={RINK.x} cy={RINK.y + 6} rx={RINK.rx + 8} ry={RINK.ry + 8} fill="#000" opacity="0.16" />
          <ellipse cx={RINK.x} cy={RINK.y} rx={RINK.rx + 6} ry={RINK.ry + 6} fill="none" stroke="#FFFFFF" strokeWidth="8" />
          <ellipse cx={RINK.x} cy={RINK.y} rx={RINK.rx + 6} ry={RINK.ry + 6} fill="none" stroke="#E5453A" strokeWidth="8" strokeDasharray="14 14" />
          <ellipse cx={RINK.x} cy={RINK.y} rx={RINK.rx} ry={RINK.ry} fill="url(#od-ice)" />
          <g fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85">
            <path d="M 80 352 Q 150 336 230 350" />
            <path d="M 120 368 Q 190 380 270 362" />
            <path d="M 170 346 Q 220 340 290 356" />
            <path d="M 90 360 Q 140 372 200 366" />
          </g>
          <path d="M 70 346 Q 120 326 190 330" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.5" />
        </g>
      ) : (
        <g>
          <ellipse cx={POOL.x} cy={POOL.y + 8} rx={POOL.rx + 8} ry={POOL.ry + 8} fill="#000" opacity="0.16" />
          <ellipse cx={POOL.x} cy={POOL.y} rx={POOL.rx + 8} ry={POOL.ry + 8} fill="#FF8FB5" stroke="#C94F7E" strokeWidth="2" />
          <ellipse cx={POOL.x} cy={POOL.y - 2} rx={POOL.rx + 3} ry={POOL.ry + 3} fill="#FFB5CF" />
          <ellipse cx={POOL.x} cy={POOL.y} rx={POOL.rx - 4} ry={POOL.ry - 3} fill="url(#od-water)" />
          <g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.7">
            <path d="M 200 360 q 8 -5 16 0 t 16 0">
              <animate attributeName="d" values="M 200 360 q 8 -5 16 0 t 16 0;M 200 360 q 8 5 16 0 t 16 0;M 200 360 q 8 -5 16 0 t 16 0" dur="3s" repeatCount="indefinite" />
            </path>
            <path d="M 250 372 q 8 -5 16 0 t 16 0">
              <animate attributeName="d" values="M 250 372 q 8 5 16 0 t 16 0;M 250 372 q 8 -5 16 0 t 16 0;M 250 372 q 8 5 16 0 t 16 0" dur="3.4s" repeatCount="indefinite" />
            </path>
          </g>
          {/* надувной круг-уточка */}
          <g transform="translate(300 360)">
            <ellipse cx="0" cy="3" rx="14" ry="5" fill="#000" opacity="0.2" />
            <ellipse cx="0" cy="-2" rx="13" ry="8" fill="#FFE066" />
            <circle cx="9" cy="-11" r="6" fill="#FFE066" />
            <path d="M 14 -11 l 6 2 l -6 2 z" fill="#FF9F43" />
            <circle cx="10" cy="-12" r="1.2" fill="#2A1B24" />
          </g>
          {/* лесенка */}
          <path d="M 336 338 L 340 322 M 348 342 L 352 326 M 337 332 L 349 336 M 339 326 L 351 330" stroke="#B8C4D4" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {/* ─── снеговик и ёлка (НГ) ─── */}
      {ny && (
        <g>
          <g transform="translate(330 296)">
            <ellipse cx="0" cy="4" rx="20" ry="4" fill="#000" opacity="0.15" />
            <circle cx="0" cy="-8" r="15" fill="#FFFFFF" stroke="#D5E3F5" strokeWidth="1.4" />
            <circle cx="0" cy="-30" r="11" fill="#FFFFFF" stroke="#D5E3F5" strokeWidth="1.4" />
            <circle cx="0" cy="-48" r="8" fill="#FFFFFF" stroke="#D5E3F5" strokeWidth="1.4" />
            <path d="M -9 -54 L 9 -54 L 7 -64 L -7 -64 Z" fill="#2A2438" />
            <rect x="-11" y="-56" width="22" height="3" rx="1.5" fill="#E5453A" />
            <path d="M 0 -48 L 9 -45 L 0 -44 Z" fill="#FF9F43" />
            <circle cx="-3" cy="-51" r="1" fill="#2A1B24" />
            <circle cx="3" cy="-51" r="1" fill="#2A1B24" />
            <circle cx="0" cy="-32" r="1.4" fill="#2A1B24" />
            <circle cx="0" cy="-26" r="1.4" fill="#2A1B24" />
            <path d="M -9 -38 Q 0 -32 9 -38" stroke="#E5453A" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M -12 -30 L -26 -40 M 12 -30 L 26 -38" stroke="#6F4A2E" strokeWidth="2" strokeLinecap="round" />
          </g>
        </g>
      )}

      {/* снегопад */}
      {ny && (
        <g>
          {flakes.map((f, i) => (
            <circle key={i} cx={f.x} cy="0" r={f.s} fill="#fff" opacity="0.85">
              <animate attributeName="cy" values={`-8;${SCENE_H}`} dur={`${f.d + 5}s`} begin={`-${f.o * 2}s`} repeatCount="indefinite" />
              <animate attributeName="cx" values={`${f.x};${f.x + 16};${f.x - 6};${f.x + 10}`} dur={`${f.d + 5}s`} begin={`-${f.o * 2}s`} repeatCount="indefinite" />
            </circle>
          ))}
        </g>
      )}
      {night && !ny && <rect width="360" height={SCENE_H} fill="#0B0620" opacity="0.3" />}
    </g>
  );
}
