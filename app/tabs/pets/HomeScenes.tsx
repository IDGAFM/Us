import { type CSSProperties, type MouseEvent as _ME, type ReactNode } from 'react';
import { WindowWeather } from './ExtrasUI';
import { NOTE_COLORS, type FridgeNote, type WeatherKind } from './petExtras';

/**
 * Сцены дома в портретном формате 360×520: плоская графика с тёплым контуром.
 * Одна система координат на всё: SVG-арт, питомцы и подписи (SceneBox/At) используют
 * один и тот же «cover»-масштаб, поэтому питомец всегда стоит там, где нарисован пол.
 */
export const VB_W = 360;
export const VB_H = 520;
/** Линия пола, на которой стоят лапы питомцев */
export const FEET_Y = 412;

const cq = (n: number) => `calc(${n} * 100cqw / ${VB_W})`;

export function SceneBox({ children, className = 'z-[2]' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} style={{ containerType: 'size' }}>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: `max(100cqw, calc(100cqh * ${VB_W} / ${VB_H}))`,
          height: `max(100cqh, calc(100cqw * ${VB_H} / ${VB_W}))`,
          transform: 'translate(-50%, -50%)',
          containerType: 'size',
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function At({
  x, y, w, h, children, style, className, onClick,
}: { x: number; y: number; w: number; h: number; children?: ReactNode; style?: CSSProperties; className?: string; onClick?: (e: _ME) => void }) {
  return (
    <div className={className} onClick={onClick} style={{ position: 'absolute', left: cq(x), top: cq(y), width: cq(w), height: cq(h), ...style }}>
      {children}
    </div>
  );
}

/* ───────────── раскладка питомцев ───────────── */
/** Центры по X для 1..3 питомцев и размер «коробки» аватара (в единицах сцены) */
export const SLOT_X: Record<number, number[]> = { 1: [180], 2: [122, 238], 3: [76, 180, 284] };
export const PET_W: Record<number, number> = { 1: 176, 2: 146, 3: 118 };
export const petH = (w: number) => (w * 208) / 224;

/** Кровати в спальне: по одной на каждого питомца */
export function bedLayout(n: number): { x: number; w: number }[] {
  const count = Math.max(1, Math.min(3, n));
  const w = count === 1 ? 176 : count === 2 ? 152 : 100;
  const gap = count === 1 ? 0 : count === 2 ? 14 : 8;
  const total = count * w + (count - 1) * gap;
  const x0 = (VB_W - total) / 2;
  return Array.from({ length: count }, (_, i) => ({ x: x0 + i * (w + gap), w }));
}
export const BED_Y = { head: 196, pillow: 226, quiltTop: 268, quiltBottom: 322, breath: 330 };

/* ───────────── общее ───────────── */
const OL = '#7A4A32';
const ol = (c = OL, w = 2.4) => ({ stroke: c, strokeWidth: w, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const });

function Sky({ id, cx, cy, r, night }: { id: string; cx: number; cy: number; r: number; night: boolean }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill={night ? '#1F2A5A' : '#8FD3FF'} />
      {night && [[-10, -8, 1.4], [8, -12, 1.1], [12, 6, 1.3], [-6, 10, 1]].map(([dx, dy, rr], i) => (
        <circle key={i} cx={cx + dx} cy={cy + dy} r={rr} fill="#FFF6C9" style={{ animation: `pet-twinkle ${2 + i * 0.5}s ease-in-out infinite` }} />
      ))}
      <ellipse id={id} cx={cx - r * 0.3} cy={cy - r * 0.35} rx={r * 0.5} ry={r * 0.22} fill="#FFFFFF" opacity={night ? 0 : 0.55} />
    </>
  );
}

const Night = ({ a = 0.3 }: { a?: number }) => <rect width={VB_W} height={VB_H} fill="#1C1745" opacity={a} />;

const Plant = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -22 0 L 22 0 L 17 -34 L -17 -34 Z" fill="#F08A4B" {...ol('#9C4F25')} />
    <path d="M 0 -34 C -6 -62 -30 -70 -40 -64 C -34 -50 -16 -40 0 -34 Z" fill="#6DBE5A" {...ol('#3F7F36', 2)} />
    <path d="M 0 -34 C 4 -70 24 -88 36 -84 C 36 -62 18 -44 0 -34 Z" fill="#7FD06A" {...ol('#3F7F36', 2)} />
    <path d="M 0 -34 C 14 -52 40 -52 46 -44 C 36 -36 16 -30 0 -34 Z" fill="#5DAE4C" {...ol('#3F7F36', 2)} />
  </g>
);

/* ═════════════════════════ ГОСТИНАЯ ═════════════════════════ */
export function LivingArt({
  night, weather, frameSrc, onFrame, level = 1,
}: { night: boolean; weather?: WeatherKind | null; frameSrc?: string | null; onFrame?: () => void; level?: number }) {
  const o = ol();
  return (
    <>
      <defs>
        <pattern id="lv-plank" width="360" height="46" patternUnits="userSpaceOnUse">
          <rect width="360" height="46" fill="#FFE8B6" />
          <path d="M0 45H360" stroke="#F8D893" strokeWidth="2" />
        </pattern>
        <radialGradient id="lv-fire" cx=".5" cy=".9" r=".85">
          <stop offset="0" stopColor="#FFB04A" />
          <stop offset=".55" stopColor="#D2502E" />
          <stop offset="1" stopColor="#8E2A1E" />
        </radialGradient>
        <clipPath id="lv-win"><circle cx="270" cy="198" r="26" /></clipPath>
        <pattern id="lv-diamond" width="26" height="26" patternUnits="userSpaceOnUse">
          <rect width="26" height="26" fill="#FFF8DF" /><path d="M13 0L26 13L13 26L0 13Z" fill="#FFE9A8" />
        </pattern>
        <clipPath id="lv-frame-clip"><rect x="124" y="70" width="112" height="44" rx="4" /></clipPath>
        <radialGradient id="lv-glow"><stop offset="0" stopColor="#FFE9A0" stopOpacity=".7" /><stop offset="1" stopColor="#FFE9A0" stopOpacity="0" /></radialGradient>
      </defs>

      <rect width="360" height="305" fill="url(#lv-plank)" />
      <rect y="300" width="360" height="220" fill="#F7B26B" />
      <rect y="294" width="360" height="12" fill="#FFD9A0" />
      <path d="M0 306H360" stroke="#E99A52" strokeWidth="3" />

      {/* коврик с лапкой */}
      <g>
        <path d="M34 414 C 22 360, 120 338, 180 344 C 250 338, 338 362, 326 414 C 336 472, 244 492, 180 488 C 110 492, 24 472, 34 414Z" fill="#FFEFBE" />
        <ellipse cx="180" cy="428" rx="66" ry="40" fill="#FBE0A0" />
        {[[112, 376], [152, 360], [208, 360], [248, 376]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="17" ry="21" fill="#FBE0A0" />)}
      </g>

      {/* подвесная табличка / рамка для фото */}
      <path d="M140 0 L140 40 M220 0 L220 40" {...ol('#B87A4B', 2)} />
      <g onClick={onFrame ? (e) => { e.stopPropagation(); onFrame(); } : undefined} style={onFrame ? { pointerEvents: 'auto', cursor: 'pointer' } : undefined}>
        <rect x="108" y="38" width="144" height="84" rx="9" fill="#FFC27A" {...o} />
        <text x="180" y="62" textAnchor="middle" fontSize="15" fontWeight="800" fill="#8A4B24" fontFamily="inherit">Наш дом</text>
        <rect x="122" y="68" width="116" height="48" rx="6" fill="url(#lv-diamond)" {...ol('#E9A55A', 2)} />
        {frameSrc && <image href={frameSrc} x="124" y="70" width="112" height="44" preserveAspectRatio="xMidYMid slice" clipPath="url(#lv-frame-clip)" />}
        <path d="M232 36 l8 -8 l8 8 l-8 10Z" fill="#FF7A59" {...ol('#B84B30', 1.6)} />
      </g>

      {/* камин */}
      <g>
        <rect x="-6" y="198" width="136" height="26" rx="5" fill="#E2A672" {...o} />
        <rect x="0" y="224" width="120" height="106" fill="#EFD7B8" stroke="#D2B28C" strokeWidth="2" />
        {[[10, 236], [46, 236], [84, 236], [26, 262], [96, 262], [8, 296], [100, 300]].map(([x, y], i) => (
          <rect key={i} x={x} y={y} width="24" height="14" rx="4" fill="#E4C9A4" />
        ))}
        <path d="M18 330 V 284 Q 18 246 60 246 Q 102 246 102 284 V 330 Z" fill="#F4DDBF" stroke="#D2B28C" strokeWidth="2" />
        <path d="M28 330 V 286 Q 28 256 60 256 Q 92 256 92 286 V 330 Z" fill="url(#lv-fire)" />
        <g style={{ transformOrigin: '60px 330px', animation: 'pet-tail 1.4s ease-in-out infinite' }}>
          <path d="M60 326 C 42 316, 48 296, 60 282 C 64 296, 78 304, 74 320 C 72 326, 66 328, 60 326Z" fill="#FFC857" />
          <path d="M60 326 C 54 320, 56 308, 60 300 C 64 308, 68 316, 64 324Z" fill="#FFE9A0" />
        </g>
        <path d="M28 314 H92 M28 304 H92" stroke="#F4DDBF" strokeWidth="3" />
        {/* цветы на полке */}
        <g>
          <path d="M26 198 l-4 -26 M30 198 l10 -30" stroke="#9A6A45" strokeWidth="2" />
          {[[22, 170], [42, 166], [18, 182]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="#FFD24A" />)}
          <path d="M16 198 H 42 L 38 210 H 20 Z" fill="#C9AD93" {...ol('#8E7058', 1.6)} />
          <path d="M78 198 C 74 184, 80 176, 86 176 C 92 176, 96 184, 94 198Z" fill="#6AA7F0" {...ol('#3F70B5', 1.8)} />
          <path d="M84 176 l-6 -20 M88 176 l2 -24" stroke="#5DAE4C" strokeWidth="2" />
          <ellipse cx="76" cy="150" rx="7" ry="10" fill="#FF8FA8" /><ellipse cx="92" cy="146" rx="7" ry="10" fill="#FFB3C4" />
        </g>
      </g>

      {/* комод с аквариумом */}
      <g>
        <ellipse cx="176" cy="216" rx="28" ry="12" fill="#FFFFFF" opacity=".9" {...ol('#B9D5E6', 1.8)} />
        <ellipse cx="176" cy="219" rx="22" ry="7" fill="#BFE6FF" />
        <rect x="136" y="232" width="82" height="86" rx="6" fill="#FFE0B0" {...o} />
        <rect x="132" y="228" width="90" height="12" rx="5" fill="#FFC987" {...o} />
        <rect x="146" y="248" width="62" height="28" rx="4" fill="#FFEFD2" stroke="#E7B97F" strokeWidth="2" />
        <rect x="146" y="282" width="62" height="28" rx="4" fill="#FFEFD2" stroke="#E7B97F" strokeWidth="2" />
        <circle cx="177" cy="262" r="3" fill="#E4965A" /><circle cx="177" cy="296" r="3" fill="#E4965A" />
      </g>

      {/* дверь с круглым окошком = окно в погоду */}
      <g>
        <path d="M222 330 V 186 Q 222 126 270 126 Q 318 126 318 186 V 330 Z" fill="#FFF7E4" {...o} />
        <path d="M232 330 V 190 Q 232 138 270 138 Q 308 138 308 190 V 330 Z" fill="#FFC24F" {...ol('#D9922F', 2)} />
        <g clipPath="url(#lv-win)">
          <Sky id="lv-sky" cx={270} cy={198} r={26} night={night} />
          {weather && <WindowWeather kind={weather} x={244} y={172} w={52} h={52} id="ww-living" night={night} />}
        </g>
        <circle cx="270" cy="198" r="26" fill="none" stroke="#FFF7E4" strokeWidth="6" />
        <circle cx="270" cy="198" r="29" fill="none" stroke="#D9922F" strokeWidth="2" />
        <path d="M270 172 V 224 M244 198 H 296" stroke="#FFF7E4" strokeWidth="3" />
        <rect x="240" y="262" width="12" height="26" rx="6" fill="#FFF3D6" stroke="#D9922F" strokeWidth="2" />
      </g>

      {/* диван */}
      <g>
        <ellipse cx="180" cy="347" rx="138" ry="9" fill="#000" opacity=".1" />
        <rect x="76" y="212" width="208" height="92" rx="38" fill="#89CA55" {...ol('#5B9531')} />
        <rect x="52" y="248" width="52" height="100" rx="26" fill="#78BA46" {...ol('#5B9531')} />
        <rect x="256" y="248" width="52" height="100" rx="26" fill="#78BA46" {...ol('#5B9531')} />
        <rect x="92" y="262" width="176" height="76" rx="26" fill="#93D25E" {...ol('#5B9531')} />
        <path d="M152 266 V 336 M208 266 V 336" stroke="#6FAF3F" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M100 232 Q 130 222 150 232 M210 232 Q 232 222 262 232" fill="none" stroke="#6FAF3F" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M64 270 Q 78 262 92 272 M268 272 Q 282 262 296 270" fill="none" stroke="#6FAF3F" strokeWidth="2.4" strokeLinecap="round" />
      </g>

      {/* торшер */}
      <g>
        {night && <circle cx="330" cy="262" r="64" fill="url(#lv-glow)" />}
        <rect x="328" y="262" width="4" height="76" fill="#E9A23B" />
        <ellipse cx="330" cy="340" rx="13" ry="5" fill="#E9A23B" {...ol('#B87A24', 1.6)} />
        <path d="M314 262 H 346 L 340 228 H 320 Z" fill="#FFFDF6" {...ol('#E7C9A0', 2)} />
        <path d="M314 262 q 4 8 8 0 q 4 8 8 0 q 4 8 8 0 q 4 8 8 0" fill="#FFFDF6" stroke="#E7C9A0" strokeWidth="2" />
      </g>

      {/* предметы, которые открываются с уровнем */}
      {level >= 2 && <Plant x={30} y={436} s={0.9} />}
      {level >= 4 && <text x="326" y="432" fontSize="42" textAnchor="middle">🧸</text>}
      {level >= 5 && <text x="176" y="224" fontSize="22" textAnchor="middle">🕯️</text>}
      {level >= 6 && <text x="40" y="132" fontSize="34" textAnchor="middle" style={{ animation: 'pet-tail 3s ease-in-out infinite', transformOrigin: '40px 132px' }}>🎈</text>}
      {level >= 7 && (
        <g fill="#FFD24A">
          {[24, 72, 120, 240, 288, 336].map((x, i) => <path key={x} d={`M${x} ${8 + (i % 2) * 6} l3 6 l7 1 l-5 5 l1 7 l-6 -3 l-6 3 l1 -7 l-5 -5 l7 -1Z`} style={{ animation: `pet-twinkle ${2 + (i % 3) * 0.4}s ease-in-out infinite` }} />)}
        </g>
      )}
      {night && <Night a={0.28} />}
      {night && <circle cx="330" cy="250" r="46" fill="url(#lv-glow)" />}
    </>
  );
}

/* ═════════════════════════ КУХНЯ ═════════════════════════ */
const STICKY_SPOTS: [number, number, number][] = [[14, 180, -5], [46, 176, 4], [16, 252, 3], [48, 250, -4]];
const MAGNETS = ['#FF5C7A', '#5CA8FF', '#FFC94D', '#7C5BB5'];

export function KitchenArt({
  night, full, bowlFood, weather, notes = [], fresh = 0, onFridge,
}: { night: boolean; full: boolean; bowlFood?: string | null; weather?: WeatherKind | null; notes?: FridgeNote[]; fresh?: number; onFridge?: () => void }) {
  const o = ol();
  const bl = ol('#5C9BD6');
  return (
    <>
      <defs>
        <pattern id="kt-wall" width="40" height="10" patternUnits="userSpaceOnUse"><rect width="40" height="10" fill="#FFF3C9" /><rect width="20" height="10" fill="#FFE9A8" /></pattern>
        <pattern id="kt-floor" width="80" height="80" patternUnits="userSpaceOnUse"><rect width="80" height="80" fill="#FFD581" /><path d="M40 0L80 40L40 80L0 40Z" fill="#FFC96B" /></pattern>
        <pattern id="kt-check" width="28" height="28" patternUnits="userSpaceOnUse">
          <rect width="28" height="28" fill="#DCEAFF" /><rect width="14" height="28" fill="#A9C8F7" opacity=".75" /><rect width="28" height="14" fill="#A9C8F7" opacity=".75" />
        </pattern>
        <clipPath id="kt-win"><rect x="116" y="100" width="80" height="70" rx="6" /></clipPath>
      </defs>
      <rect width="360" height="305" fill="url(#kt-wall)" />
      <rect y="300" width="360" height="220" fill="url(#kt-floor)" />
      <rect y="296" width="360" height="9" fill="#FFF3D6" /><path d="M0 306H360" stroke="#E9B461" strokeWidth="3" />

      {/* окно */}
      <g>
        <rect x="112" y="96" width="88" height="78" rx="9" fill="#FFF7E4" {...o} />
        <g clipPath="url(#kt-win)">
          <rect x="116" y="100" width="80" height="70" fill={night ? '#1F2A5A' : '#8FD3FF'} />
          {!night && <ellipse cx="146" cy="120" rx="18" ry="7" fill="#fff" opacity=".7" />}
          {weather && <WindowWeather kind={weather} x={116} y={100} w={80} h={70} id="ww-kitchen" night={night} />}
        </g>
        <path d="M156 100 V 170 M116 135 H 196" stroke="#FFF7E4" strokeWidth="4" />
      </g>

      {/* подвес с утварью */}
      <g>
        <rect x="218" y="108" width="92" height="10" rx="4" fill="#8C6A5E" {...ol('#5E4339', 2)} />
        <path d="M232 118 V 132 M264 118 V 128 M296 118 V 132" stroke="#5E4339" strokeWidth="2.4" />
        <ellipse cx="232" cy="150" rx="11" ry="16" fill="#FFF1D8" {...ol('#D9B27A', 2)} /><rect x="229" y="132" width="6" height="8" fill="#F4A261" />
        <path d="M258 128 h12 v22 h-12Z" fill="#D5D7DE" {...ol('#8E94A3', 2)} /><rect x="262" y="150" width="4" height="30" rx="2" fill="#8C5A44" />
        <ellipse cx="296" cy="150" rx="11" ry="16" fill="#FFF1D8" {...ol('#D9B27A', 2)} /><rect x="293" y="132" width="6" height="8" fill="#F4A261" />
      </g>

      {/* холодильник со стикерами */}
      <g>
        <rect x="-8" y="166" width="104" height="168" rx="20" fill="#CBEBFF" {...bl} />
        <path d="M-8 238 H 96" stroke="#5C9BD6" strokeWidth="2.4" />
        <rect x="76" y="194" width="8" height="30" rx="4" fill="#5C9BD6" /><rect x="76" y="252" width="8" height="40" rx="4" fill="#5C9BD6" />
        {notes.length === 0 && onFridge && (
          <g transform="translate(24 188) rotate(-4)">
            <rect width="34" height="38" rx="2" fill="#FFFDF2" stroke="#E6D9A8" strokeDasharray="3 2" /><text x="17" y="27" textAnchor="middle" fontSize="20" fill="#C9B77A">+</text>
          </g>
        )}
        {notes.slice(0, 4).map((n, i) => {
          const [sx, sy, r] = STICKY_SPOTS[i];
          return (
            <g key={n.id} transform={`translate(${sx} ${sy}) rotate(${r})`}>
              <rect width="26" height="28" rx="1.5" fill={NOTE_COLORS[n.color]} stroke="#00000022" strokeWidth=".8" />
              {[8, 13, 18].map((ly, k) => <line key={ly} x1="4" y1={ly} x2={k === 2 ? 14 : 22} y2={ly} stroke="#3B2A4A" strokeOpacity=".45" strokeWidth="1.2" strokeLinecap="round" />)}
              <circle cx="13" cy="2.5" r="3" fill={MAGNETS[i % 4]} />
            </g>
          );
        })}
        {fresh > 0 && <g><circle cx="86" cy="170" r="8" fill="#FF4D6D" stroke="#fff" strokeWidth="1.5" /><text x="86" y="173" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">{fresh}</text></g>}
        {onFridge && <rect x="-8" y="166" width="104" height="168" rx="20" fill="transparent" style={{ pointerEvents: 'auto', cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); onFridge(); }} />}
      </g>

      {/* плита */}
      <g>
        <rect x="106" y="236" width="122" height="96" rx="6" fill="#FFF6E4" {...o} />
        <rect x="102" y="230" width="130" height="20" rx="6" fill="#FFB064" {...o} />
        <ellipse cx="138" cy="226" rx="22" ry="6" fill="#C9C9CF" /><ellipse cx="196" cy="226" rx="22" ry="6" fill="#C9C9CF" />
        <path d="M122 226 v-22 h32 v22" fill="#DADBE0" {...ol('#8E94A3', 2)} /><ellipse cx="138" cy="204" rx="17" ry="5" fill="#EDEEF2" {...ol('#8E94A3', 2)} /><circle cx="138" cy="197" r="4" fill="#8E94A3" />
        <path d="M180 226 v-20 h32 v20" fill="#8C8790" {...ol('#5C5762', 2)} /><ellipse cx="196" cy="206" rx="17" ry="5" fill="#4A4650" />
        <rect x="116" y="262" width="92" height="52" rx="4" fill="#7E3A3A" {...ol('#5C5762', 2.4)} />
        <path d="M128 304 q8 -24 22 -2 q8 -22 22 0 q6 -10 14 2Z" fill="#F4A44E" style={{ animation: 'pet-twinkle 2.6s ease-in-out infinite' }} />
        <rect x="112" y="256" width="100" height="8" rx="3" fill="#B0AAB4" />
        <rect x="208" y="262" width="20" height="56" rx="4" fill="#FFE063" {...ol('#D9B531', 2)} />
      </g>

      {/* тумба с раковиной и тостером */}
      <g>
        <rect x="230" y="236" width="130" height="96" rx="6" fill="#F6EBD6" {...o} />
        <rect x="226" y="230" width="140" height="20" rx="6" fill="#FFB064" {...o} />
        <rect x="244" y="262" width="52" height="56" rx="5" fill="#EADBC0" stroke="#D2BC98" strokeWidth="2" /><rect x="302" y="262" width="52" height="24" rx="5" fill="#EADBC0" stroke="#D2BC98" strokeWidth="2" /><rect x="302" y="292" width="52" height="26" rx="5" fill="#EADBC0" stroke="#D2BC98" strokeWidth="2" />
        <rect x="248" y="206" width="38" height="26" rx="9" fill="#74C45E" {...ol('#4A8F3A', 2)} />
        <rect x="256" y="194" width="22" height="16" rx="3" fill="#F6C97A" {...ol('#C58F3F', 1.8)} />
        <ellipse cx="258" cy="219" rx="4" ry="2.6" fill="#2E4A2A" /><ellipse cx="276" cy="219" rx="4" ry="2.6" fill="#2E4A2A" />
        <rect x="306" y="226" width="46" height="8" rx="3" fill="#BFE6FF" {...ol('#7FB5DB', 1.8)} />
        <path d="M320 226 v-16 q0 -8 10 -8 h8" fill="none" stroke="#B7BDC9" strokeWidth="5" strokeLinecap="round" />
      </g>

      {/* стол с клетчатой скатертью и стулья */}
      <g transform="translate(0 -30)">
        <g>
          <path d="M40 392 Q 36 340 64 332 Q 82 334 84 352 L 84 424 Q 56 432 40 418Z" fill="#E7A957" {...ol('#A56A2A')} />
          <path d="M320 392 Q 324 340 296 332 Q 278 334 276 352 L 276 424 Q 304 432 320 418Z" fill="#E7A957" {...ol('#A56A2A')} />
          <path d="M52 372 l6 -22 M66 366 l4 -24 M308 372 l-6 -22 M294 366 l-4 -24" stroke="#F8CE8B" strokeWidth="3" />
          <ellipse cx="84" cy="410" rx="30" ry="9" fill="#FFE063" {...ol('#C9A22A', 2)} /><ellipse cx="276" cy="410" rx="30" ry="9" fill="#FFE063" {...ol('#C9A22A', 2)} />
        </g>
        <ellipse cx="180" cy="466" rx="112" ry="12" fill="#000" opacity=".1" />
        <path d="M74 392 C 70 442, 98 460, 130 454 C 148 468, 212 468, 230 454 C 262 460, 290 442, 286 392 Z" fill="url(#kt-check)" {...ol('#6E86B8')} />
        <ellipse cx="180" cy="392" rx="106" ry="40" fill="url(#kt-check)" {...ol('#6E86B8')} />
        <ellipse cx="180" cy="388" rx="24" ry="10" fill="#FFF6E8" {...ol('#CDB89A', 2)} /><ellipse cx="180" cy="387" rx="15" ry="6" fill="#F4EBDD" />
        <path d="M144 380 v14 M140 380 v6 M148 380 v6" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /><path d="M216 378 v18" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* миска питомцев */}
      <g transform="translate(0 -44)">
        <ellipse cx="62" cy="482" rx="30" ry="9" fill="#000" opacity=".12" />
        <path d="M34 466 H 90 L 84 484 Q 62 492 40 484Z" fill="#FF9F7A" {...ol('#C25F3E')} />
        <ellipse cx="62" cy="466" rx="28" ry="8" fill="#FFD9C4" {...ol('#C25F3E', 2)} />
        {full && !bowlFood && <g fill="#B8743A">{[[50, 465], [60, 463], [70, 466], [56, 468], [66, 468]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.6" />)}</g>}
        <path d="M54 474 h16" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".8" />
      </g>

      <Plant x={330} y={436} s={0.8} />
      {night && <Night a={0.22} />}
    </>
  );
}

/* ═════════════════════════ ВАННАЯ ═════════════════════════ */
export function BathArt({ night, loo }: { night: boolean; loo: 'tray' | 'pad' | 'toilet' }) {
  const b = ol('#2F6FA3');
  return (
    <>
      <defs>
        <pattern id="bt-wall" width="180" height="180" patternUnits="userSpaceOnUse"><rect width="180" height="180" fill="#A6DCFF" /><rect width="90" height="90" fill="#5DB2FA" /><rect x="90" y="90" width="90" height="90" fill="#5DB2FA" /></pattern>
        <pattern id="bt-floor" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#C2EDFF" /><path d="M0 0H60V60" fill="none" stroke="#A4DDF7" strokeWidth="3" /></pattern>
      </defs>
      <rect width="360" height="305" fill="url(#bt-wall)" />
      <rect y="300" width="360" height="220" fill="url(#bt-floor)" />
      <path d="M0 302H360" stroke="#8CCBEA" strokeWidth="4" />

      {/* шторка */}
      <path d="M0 176 H 60 Q 70 176 70 166" fill="none" stroke="#9AA3B5" strokeWidth="7" strokeLinecap="round" />
      <path d="M0 184 H 24 V 336 H 0 Z" fill="#B7DF73" {...ol('#7BA83A', 2)} /><path d="M0 214 H 24 M0 244 H 24 M0 274 H 24 M0 304 H 24 M10 184 V 336" stroke="#9BC85A" strokeWidth="2" />

      {/* туалет / лоток / пелёнка */}
      {loo === 'toilet' && (
        <g>
          <rect x="40" y="226" width="62" height="42" rx="10" fill="#FFFFFF" {...b} />
          <path d="M38 252 H 112 Q 118 252 118 262 V 270 Q 118 300 84 302 Q 40 302 40 272 Z" fill="#FFFFFF" {...b} />
          <ellipse cx="78" cy="268" rx="34" ry="12" fill="#58B8F0" {...ol('#2F6FA3', 2)} />
          <path d="M52 316 Q 80 326 108 316 L 104 332 H 56 Z" fill="#fff" {...b} />
          <rect x="44" y="232" width="50" height="8" rx="4" fill="#DCEFFF" />
        </g>
      )}
      {loo === 'tray' && (
        <g>
          <path d="M30 304 H 122 L 114 338 H 38 Z" fill="#FFB6C9" {...ol('#C25A78')} />
          <path d="M38 304 H 114 L 110 316 H 42 Z" fill="#F2DDB0" />
          <g fill="#D8BE86">{[[52, 311], [68, 309], [84, 312], [98, 310]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" />)}</g>
          <path d="M44 330 h64" stroke="#fff" strokeWidth="2.4" opacity=".8" strokeLinecap="round" />
        </g>
      )}
      {loo === 'pad' && (
        <g>
          <path d="M34 336 L 52 302 H 124 L 110 336 Z" fill="#FFF8E1" {...ol('#C9B77A')} />
          <g fill="#F1C96E"><ellipse cx="82" cy="322" rx="10" ry="7" />{[[66, 313], [78, 308], [90, 308], [100, 313]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.4" />)}</g>
        </g>
      )}

      {/* полка с флаконами и полотенцами */}
      <g>
        <rect x="122" y="104" width="52" height="8" rx="3" fill="#B98A5A" {...ol('#7A5430', 1.8)} />
        <rect x="128" y="74" width="20" height="30" rx="6" fill="#D7EFA0" {...ol('#8DB24A', 1.8)} /><rect x="152" y="62" width="16" height="42" rx="7" fill="#BFEAFF" {...ol('#5C9BD6', 1.8)} /><circle cx="160" cy="84" r="3" fill="#fff" />
        <path d="M134 112 v14 M160 112 v14" stroke="#8A5A3C" strokeWidth="2.4" />
        <path d="M126 126 h16 l-2 44 h-12Z" fill="#FFF3C0" {...ol('#D9B531', 1.8)} /><path d="M152 126 h16 l-2 44 h-12Z" fill="#D7F1FF" {...ol('#6FB0D5', 1.8)} />
      </g>

      {/* зеркало и тумба-раковина */}
      <g>
        <rect x="178" y="108" width="100" height="72" rx="5" fill="#E2F9FF" {...ol('#E4C85A', 5)} />
        <path d="M190 160 l26 -40 M212 168 l30 -46" stroke="#fff" strokeWidth="6" opacity=".7" strokeLinecap="round" />
        <path d="M228 196 V 214 h22" fill="none" stroke="#9AA3B5" strokeWidth="7" strokeLinecap="round" />
        <rect x="168" y="244" width="130" height="92" rx="6" fill="#FFC089" {...ol('#B86F36')} />
        <rect x="164" y="236" width="138" height="16" rx="6" fill="#FFB074" {...ol('#B86F36')} />
        <rect x="178" y="262" width="52" height="60" rx="4" fill="#FFE0BC" stroke="#E7A56A" strokeWidth="2" /><rect x="236" y="262" width="52" height="60" rx="4" fill="#FFE0BC" stroke="#E7A56A" strokeWidth="2" />
        <circle cx="204" cy="294" r="3" fill="#E4965A" /><circle cx="262" cy="294" r="3" fill="#E4965A" />
        <ellipse cx="232" cy="236" rx="42" ry="12" fill="#FFFFFF" {...b} /><ellipse cx="232" cy="237" rx="32" ry="7" fill="#7AD3FF" />
      </g>

      {/* стиралка */}
      <g>
        <rect x="284" y="214" width="68" height="120" rx="12" fill="#FFE7A8" {...ol('#C99A33')} />
        <rect x="292" y="224" width="20" height="9" rx="3" fill="#FFC870" /><circle cx="336" cy="229" r="5" fill="#FFC870" />
        <circle cx="318" cy="280" r="26" fill="#FFFFFF" {...ol('#C99A33', 3)} /><circle cx="318" cy="280" r="19" fill="#BFE6FF" /><path d="M306 282 q6 -7 12 0 q6 7 12 0" fill="none" stroke="#fff" strokeWidth="3" />
      </g>

      {/* ванна */}
      <g>
        <ellipse cx="252" cy="446" rx="104" ry="9" fill="#000" opacity=".1" />
        <path d="M148 372 C 146 352, 168 346, 190 346 H 320 C 342 346, 362 354, 360 372 L 350 420 C 346 438, 332 444, 318 444 H 192 C 178 444, 164 438, 160 420 Z" fill="#FFFFFF" {...b} />
        <ellipse cx="254" cy="366" rx="96" ry="19" fill="#58B8F0" {...ol('#2F6FA3', 2.4)} />
        <path d="M190 366 q10 -7 22 0 M260 368 q12 -8 26 0" fill="none" stroke="#fff" strokeWidth="2.6" opacity=".7" strokeLinecap="round" />
        <circle cx="312" cy="356" r="6" fill="#fff" opacity=".85" /><circle cx="324" cy="364" r="4" fill="#fff" opacity=".85" /><circle cx="300" cy="350" r="3" fill="#fff" opacity=".85" />
        <path d="M170 410 q40 10 90 8" fill="none" stroke="#DCEFFF" strokeWidth="4" strokeLinecap="round" />
      </g>
      {/* уточка и мыло */}
      <g>
        <rect x="116" y="418" width="22" height="30" rx="6" fill="#BFE6FF" {...ol('#5C9BD6', 1.8)} /><rect x="122" y="410" width="10" height="9" rx="2" fill="#5C9BD6" />
        <ellipse cx="156" cy="446" rx="17" ry="12" fill="#FFD84A" {...ol('#C9A022', 2)} /><circle cx="168" cy="432" r="10" fill="#FFD84A" {...ol('#C9A022', 2)} /><path d="M176 434 l9 2 l-9 3Z" fill="#FF9F4A" /><circle cx="171" cy="430" r="1.6" fill="#333" />
      </g>
      <Plant x={30} y={436} s={0.85} />
      {night && <Night a={0.18} />}
    </>
  );
}

/* ═════════════════════════ СПАЛЬНЯ ═════════════════════════ */
const QUILT_ID = 'bd-quilt';

export function BedroomBack({ beds, night }: { beds: number; night: boolean }) {
  const o = ol();
  return (
    <>
      <defs>
        <pattern id="bd-lat" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#E1ECFF" /><path d="M0 0L40 40M40 0L0 40" stroke="#F7FBFF" strokeWidth="2" /></pattern>
        <pattern id="bd-floor" width="120" height="120" patternUnits="userSpaceOnUse"><rect width="120" height="120" fill="#DEDFFB" /><rect width="60" height="60" fill="#C6CAFA" /><rect x="60" y="60" width="60" height="60" fill="#C6CAFA" /></pattern>
        <clipPath id="bd-pic"><rect x="32" y="96" width="70" height="60" /></clipPath>
      </defs>
      <rect width="360" height="236" fill="url(#bd-lat)" />
      <rect y="206" width="360" height="56" fill="#A9CCFA" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={6 + i * 92} y="214" width="84" height="40" rx="8" fill="none" stroke="#C6DEFF" strokeWidth="3" />)}
      <rect y="262" width="360" height="258" fill="url(#bd-floor)" />
      <path d="M0 262H360" stroke="#8FB4EC" strokeWidth="4" />

      {/* лампа */}
      <rect x="178" y="0" width="5" height="64" fill="#8C6A5E" />
      <path d="M146 100 Q 146 62 180 62 Q 214 62 214 100 Z" fill="#FFE066" {...ol('#B88A1C')} /><ellipse cx="180" cy="102" rx="14" ry="6" fill="#FFF6C9" />
      {night && <circle cx="180" cy="112" r="76" fill="#FFE9A0" opacity=".18" />}

      {/* ночная картина */}
      <g>
        <rect x="28" y="92" width="78" height="68" fill="#F0B36A" {...o} />
        <g clipPath="url(#bd-pic)">
          <rect x="32" y="96" width="70" height="60" fill="#143B6B" />
          <path d="M50 96 L 80 156 H 34Z M88 96 L 100 156 H 70Z" fill="#2A5B93" opacity=".7" />
          <circle cx="60" cy="108" r="1.6" fill="#FFF6C9" /><circle cx="90" cy="118" r="1.6" fill="#FFF6C9" /><circle cx="74" cy="104" r="1.2" fill="#FFF6C9" />
          <path d="M32 146 Q 52 130 72 144 Q 90 134 102 146 V 156 H 32Z" fill="#3F8A5A" />
        </g>
      </g>

      {/* пингвин-часы */}
      <g>
        <circle cx="304" cy="96" r="25" fill="#63ADF0" {...ol('#2F6FA3')} />
        <path d="M290 84 a14 14 0 0 1 28 0 v8 h-28Z" fill="#FFF4E0" />
        <circle cx="298" cy="92" r="2.4" fill="#333" /><circle cx="310" cy="92" r="2.4" fill="#333" /><path d="M300 98 h8 l-4 5Z" fill="#FF9F4A" />
        <path d="M284 78 Q 304 56 324 78 Z" fill="#FFD18A" {...ol('#C58F3F', 2)} /><circle cx="304" cy="60" r="5" fill="#FF5C5C" />
        <rect x="278" y="112" width="52" height="46" rx="12" fill="#CBE5FF" {...ol('#2F6FA3')} />
        <circle cx="304" cy="135" r="15" fill="#fff" /><path d="M304 135 V 124 M304 135 L 312 139" stroke="#2F6FA3" strokeWidth="2.6" strokeLinecap="round" />
      </g>

      {/* кровати: спинка, подушка, простыня */}
      {bedLayout(beds).map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={BED_Y.head} width={b.w} height="92" rx="16" fill="#FFE3A0" {...ol('#8A5A3C', 2.6)} />
          <path d={`M${b.x + 8} ${BED_Y.head + 12} Q ${b.x + b.w / 2} ${BED_Y.head - 4} ${b.x + b.w - 8} ${BED_Y.head + 12}`} fill="none" stroke="#F2C878" strokeWidth="4" strokeLinecap="round" />
          <rect x={b.x + b.w * 0.17} y={BED_Y.pillow} width={b.w * 0.66} height="42" rx="15" fill="#FFFFFF" {...ol('#8A5A3C', 2.2)} />
          <path d={`M${b.x + b.w * 0.3} ${BED_Y.pillow + 12} l5 5 M${b.x + b.w * 0.5} ${BED_Y.pillow + 10} l0 7 M${b.x + b.w * 0.7} ${BED_Y.pillow + 12} l-5 5`} stroke="#C9CDD8" strokeWidth="2" strokeLinecap="round" />
          <rect x={b.x + 6} y={BED_Y.quiltTop - 12} width={b.w - 12} height="24" rx="6" fill="#FFFFFF" {...ol('#8A5A3C', 2)} />
        </g>
      ))}
      {night && <Night a={0.24} />}
    </>
  );
}

/** Передний план спальни: одеяла и изножья — рисуются поверх спящих питомцев */
export function BedroomFront({ beds, sleeping }: { beds: number; sleeping: boolean[] }) {
  return (
    <>
      <defs>
        <pattern id={QUILT_ID} width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="#BFE0FF" /><rect width="18" height="18" fill="#7FBDF2" /><rect x="18" y="18" width="18" height="18" fill="#7FBDF2" /></pattern>
      </defs>
      {bedLayout(beds).map((b, i) => (
        <g key={i}>
          <g style={sleeping[i] ? { transformOrigin: `${b.x + b.w / 2}px ${BED_Y.breath}px`, animation: 'bed-breathe 4.6s cubic-bezier(.37,0,.63,1) infinite' } : undefined}>
            <path
              d={`M${b.x + 2} ${BED_Y.quiltTop + 10} Q ${b.x + 2} ${BED_Y.quiltTop - 6} ${b.x + 22} ${BED_Y.quiltTop - 4} Q ${b.x + b.w / 2} ${BED_Y.quiltTop - 12} ${b.x + b.w - 22} ${BED_Y.quiltTop - 4} Q ${b.x + b.w - 2} ${BED_Y.quiltTop - 6} ${b.x + b.w - 2} ${BED_Y.quiltTop + 10} V ${BED_Y.quiltBottom + 4} H ${b.x + 2} Z`}
              fill={`url(#${QUILT_ID})`}
              {...ol('#3E7CC4', 2.6)}
            />
            <path d={`M${b.x + 4} ${BED_Y.quiltTop + 4} Q ${b.x + b.w / 2} ${BED_Y.quiltTop - 6} ${b.x + b.w - 4} ${BED_Y.quiltTop + 4}`} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" />
          </g>
          <rect x={b.x} y="302" width={b.w} height="44" rx="12" fill="#FFE3A0" {...ol('#8A5A3C', 2.6)} />
          <path d={`M${b.x + 10} 316 H ${b.x + b.w - 10}`} stroke="#F2C878" strokeWidth="4" strokeLinecap="round" />
          <rect x={b.x} y="336" width="14" height="14" rx="4" fill="#E7B25F" {...ol('#8A5A3C', 2.2)} /><rect x={b.x + b.w - 14} y="336" width="14" height="14" rx="4" fill="#E7B25F" {...ol('#8A5A3C', 2.2)} />
        </g>
      ))}
    </>
  );
}

/* ───────────── иконки комнат для нижней панели ───────────── */
export function RoomIcon({ id }: { id: 'living' | 'kitchen' | 'bath' | 'bedroom' }) {
  const s = { stroke: '#7A4A32', strokeWidth: 2, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 40 40" className="h-8 w-8" aria-hidden>
      {id === 'living' && (<g><rect x="6" y="12" width="28" height="14" rx="7" fill="#8BCB57" {...s} /><rect x="3" y="18" width="9" height="16" rx="4.5" fill="#78BA46" {...s} /><rect x="28" y="18" width="9" height="16" rx="4.5" fill="#78BA46" {...s} /><rect x="9" y="20" width="22" height="12" rx="5" fill="#93D25E" {...s} /></g>)}
      {id === 'kitchen' && (<g><ellipse cx="20" cy="22" rx="15" ry="8" fill="#FFE27A" {...s} /><ellipse cx="20" cy="20" rx="8" ry="3.6" fill="#FFF6E4" {...s} /><path d="M8 24 q12 12 24 0" fill="#FFD04A" {...s} /></g>)}
      {id === 'bath' && (<g><path d="M5 18 H35 L32 30 Q31 33 28 33 H12 Q9 33 8 30Z" fill="#fff" stroke="#2F6FA3" strokeWidth="2" strokeLinejoin="round" /><ellipse cx="20" cy="18" rx="15" ry="3.4" fill="#58B8F0" stroke="#2F6FA3" strokeWidth="2" /><circle cx="26" cy="11" r="3" fill="#fff" stroke="#2F6FA3" strokeWidth="1.6" /><circle cx="14" cy="9" r="2" fill="#fff" stroke="#2F6FA3" strokeWidth="1.6" /></g>)}
      {id === 'bedroom' && (<g><rect x="4" y="10" width="32" height="22" rx="5" fill="#FFE3A0" {...s} /><rect x="9" y="12" width="22" height="9" rx="4" fill="#fff" {...s} /><rect x="5" y="20" width="30" height="11" rx="4" fill="#7FBDF2" stroke="#3E7CC4" strokeWidth="2" strokeLinejoin="round" /></g>)}
    </svg>
  );
}
