/** Кроватка питомца: мягкая стёганая спинка, плюшевая подушка, стёганое одеяло, мягкое изножье.
 *  Рисуется вокруг точки (0,0) — основание кровати у стены. Размер ≈ 108 × 130. */
export const BED_PAL = [
  { main: '#FF9FBE', light: '#FFD3E2', dark: '#E0709A', wood: '#FFF1E6', woodD: '#E9C9B0', accent: '#FFD58A' }, // розовая
  { main: '#FFC46B', light: '#FFE6B0', dark: '#E39A2E', wood: '#FFF4DC', woodD: '#EBCF96', accent: '#FF9FBE' }, // солнечная
  { main: '#7FB8FF', light: '#CFE3FF', dark: '#4F8BE0', wood: '#EEF5FF', woodD: '#C0D4EE', accent: '#FFD58A' }, // голубая
];

const star = (cx: number, cy: number, r: number) => {
  const pts = Array.from({ length: 10 }, (_, k) => {
    const a = (Math.PI / 5) * k - Math.PI / 2;
    const rr = k % 2 ? r * 0.45 : r;
    return `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`;
  });
  return pts.join(' ');
};

/** задняя часть: стойки, мягкая спинка, матрас, подушка */
export function BedBack({ i }: { i: number }) {
  const c = BED_PAL[i % 3];
  const id = `bb${i % 3}`;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={c.woodD} />
          <stop offset="0.35" stopColor={c.wood} />
          <stop offset="1" stopColor={c.woodD} />
        </linearGradient>
        <linearGradient id={`${id}-pad`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="1" stopColor={c.main} />
        </linearGradient>
        <linearGradient id={`${id}-pil`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EDE6F7" />
        </linearGradient>
      </defs>

      {/* тень под кроватью */}
      <ellipse cx="0" cy="40" rx="66" ry="8" fill="#000" opacity="0.28" />
      {/* ножки */}
      {[-45, 38].map((x) => (
        <g key={x}>
          <rect x={x} y="26" width="8" height="14" rx="3" fill={c.woodD} />
          <ellipse cx={x + 4} cy="40" rx="6" ry="2.4" fill={c.accent} />
        </g>
      ))}

      {/* стойки */}
      {[-52, 44].map((x) => (
        <g key={x}>
          <rect x={x} y="-82" width="8" height="112" rx="4" fill={`url(#${id}-wood)`} stroke={c.woodD} strokeWidth="1.2" />
          <circle cx={x + 4} cy="-86" r="6" fill={c.accent} stroke={c.woodD} strokeWidth="1.2" />
          <circle cx={x + 2.6} cy="-88" r="1.8" fill="#FFFFFF" opacity="0.85" />
        </g>
      ))}

      {/* мягкая спинка «облачком» */}
      <path
        d="M -46 -18 L -46 -64 Q -46 -74 -38 -76 Q -34 -88 -22 -84 Q -12 -94 0 -86 Q 12 -94 22 -84 Q 34 -88 38 -76 Q 46 -74 46 -64 L 46 -18 Z"
        fill={`url(#${id}-pad)`}
        stroke={c.dark}
        strokeWidth="1.6"
        strokeOpacity="0.55"
      />
      {/* стёжка-ромбики с пуговками */}
      <g stroke={c.dark} strokeOpacity="0.28" strokeWidth="1.3" fill="none">
        <path d="M -30 -76 L 0 -26 L 30 -76 M -46 -58 L -20 -18 M 46 -58 L 20 -18 M -38 -40 L 38 -40" />
      </g>
      {[[-22, -56], [0, -66], [22, -56], [-10, -42], [10, -42], [0, -30]].map(([x, y], k) => (
        <g key={k}>
          <circle cx={x} cy={y} r="3" fill={c.dark} opacity="0.55" />
          <circle cx={x - 0.8} cy={y - 0.8} r="1.1" fill="#FFFFFF" opacity="0.8" />
        </g>
      ))}
      {/* блик на спинке */}
      <path d="M -36 -72 Q -20 -82 -6 -80" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />

      {/* матрас */}
      <rect x="-47" y="-22" width="94" height="38" rx="12" fill="#FFFDF8" stroke="#E7DCCB" strokeWidth="1.6" />
      <path d="M -44 -14 Q 0 -8 44 -14" fill="none" stroke={c.light} strokeWidth="2" strokeLinecap="round" />

      {/* плюшевая подушка со звёздочкой */}
      <path d="M -33 -28 Q -36 -44 -18 -46 Q 0 -50 18 -46 Q 36 -44 33 -28 Q 36 -17 18 -16 Q 0 -13 -18 -16 Q -36 -17 -33 -28 Z" fill={`url(#${id}-pil)`} stroke="#DCD0EC" strokeWidth="1.6" />
      <path d="M -24 -40 Q -8 -46 8 -43" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.9" />
      <polygon points={star(24, -26, 4.4)} fill={c.accent} stroke="#E9B24A" strokeWidth="0.6" />
    </g>
  );
}

/** передняя часть: стёганое одеяло и мягкое изножье. occupied — одеяло с «бугорком» спящего */
export function BedFront({ i, occupied }: { i: number; occupied: boolean }) {
  const c = BED_PAL[i % 3];
  const id = `bf${i % 3}${occupied ? 'o' : 'e'}`;
  const top = occupied
    ? 'M -49 -2 Q -36 -22 -16 -18 Q 0 -32 16 -18 Q 36 -22 49 -2'
    : 'M -49 -3 Q 0 -13 49 -3';
  const body = `${top} L 49 20 L -49 20 Z`;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-bl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.main} />
          <stop offset="1" stopColor={c.dark} />
        </linearGradient>
        <linearGradient id={`${id}-fb`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="1" stopColor={c.main} />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path d={body} />
        </clipPath>
      </defs>

      {/* одеяло */}
      <path d={body} fill={`url(#${id}-bl)`} stroke={c.dark} strokeWidth="1.4" strokeOpacity="0.6" />
      {/* стёжка */}
      <g clipPath={`url(#${id}-clip)`} stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="1.3" fill="none">
        <path d="M -60 -6 L -20 26 M -40 -10 L 0 26 M -14 -10 L 26 26 M 12 -10 L 52 26 M 36 -10 L 70 22" />
        <path d="M 60 -6 L 20 26 M 40 -10 L 0 26 M 14 -10 L -26 26 M -12 -10 L -52 26 M -36 -10 L -70 22" />
        {occupied && <path d="M -30 -14 Q -10 -22 0 -26 Q 12 -22 30 -14" strokeOpacity="0.5" />}
      </g>
      {/* отвёрнутый край в горошек */}
      <path d={`${top} L 49 5 Q ${occupied ? '24 0 0 4 -24 0' : '24 -1 0 3 -24 -1'} -49 5 Z`} fill={c.light} stroke={c.dark} strokeOpacity="0.35" strokeWidth="1.2" />
      {[-36, -22, -8, 8, 22, 36].map((x, k) => (
        <circle key={x} cx={x} cy={occupied ? (k % 2 ? 0 : 1) : 1} r="1.9" fill="#FFFFFF" opacity="0.9" />
      ))}
      {/* складка-тень под краем */}
      <path d="M -47 7 Q 0 12 47 7" fill="none" stroke="#000" strokeOpacity="0.14" strokeWidth="2" strokeLinecap="round" />

      {/* мягкое изножье с кантом и звёздочкой */}
      <rect x="-55" y="13" width="110" height="25" rx="9" fill={`url(#${id}-fb)`} stroke={c.dark} strokeOpacity="0.6" strokeWidth="1.6" />
      <rect x="-50" y="17" width="100" height="6" rx="3" fill="#FFFFFF" opacity="0.4" />
      <polygon points={star(0, 28, 4.6)} fill={c.accent} stroke="#E9B24A" strokeWidth="0.6" />
      {[-38, -26, 26, 38].map((x) => (
        <circle key={x} cx={x} cy="28" r="2.2" fill={c.dark} opacity="0.5" />
      ))}
    </g>
  );
}
