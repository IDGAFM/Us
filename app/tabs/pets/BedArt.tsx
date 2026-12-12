/** Настоящая кроватка питомца: спинка, матрас, подушка, одеяло, изножье. Рисуется вокруг точки (0,0) — основание кровати у стены. */
export const BED_PAL = [
  { blanket: '#FF9FBE', band: '#FFD3E2', dot: '#FFFFFF' },
  { blanket: '#FFC46B', band: '#FFE2A8', dot: '#FFFFFF' },
  { blanket: '#7FB8FF', band: '#C2DDFF', dot: '#FFFFFF' },
];
const WOOD = '#A8724A';
const WOOD_L = '#C99362';
const WOOD_D = '#7E5232';

/** задняя часть: спинка, матрас, подушка */
export function BedBack({ i }: { i: number }) {
  return (
    <g>
      <ellipse cx="0" cy="38" rx="64" ry="8" fill="#000" opacity="0.25" />
      <rect x="-46" y="26" width="7" height="12" rx="2" fill={WOOD_D} />
      <rect x="39" y="26" width="7" height="12" rx="2" fill={WOOD_D} />
      <path d="M -52 -18 L -52 -74 Q -52 -90 -36 -90 L 36 -90 Q 52 -90 52 -74 L 52 -18 Z" fill={WOOD} stroke={WOOD_D} strokeWidth="2" />
      <path d="M -43 -24 L -43 -72 Q -43 -81 -34 -81 L 34 -81 Q 43 -81 43 -72 L 43 -24 Z" fill={WOOD_L} />
      <path d="M -30 -34 L -30 -66 M 0 -34 L 0 -66 M 30 -34 L 30 -66" stroke={WOOD} strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
      <circle cx="-52" cy="-90" r="5" fill={WOOD_D} />
      <circle cx="52" cy="-90" r="5" fill={WOOD_D} />
      <rect x="-47" y="-24" width="94" height="38" rx="11" fill="#FFF8EE" stroke="#E7D9C4" strokeWidth="1.6" />
      <rect x="-31" y="-44" width="62" height="26" rx="12" fill="#FFFFFF" stroke="#E4D8F2" strokeWidth="1.6" />
      <path d="M -22 -38 Q 0 -45 22 -38" fill="none" stroke={BED_PAL[i % 3].band} strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

/** передняя часть: одеяло и изножье. occupied — одеяло с «бугорком» спящего */
export function BedFront({ i, occupied }: { i: number; occupied: boolean }) {
  const c = BED_PAL[i % 3];
  return (
    <g>
      {occupied ? (
        <path d="M -48 -4 Q -34 -22 -14 -18 Q 0 -30 16 -18 Q 36 -22 48 -4 L 48 18 L -48 18 Z" fill={c.blanket} stroke="#00000018" strokeWidth="1.5" />
      ) : (
        <path d="M -48 -4 Q 0 -12 48 -4 L 48 18 L -48 18 Z" fill={c.blanket} stroke="#00000018" strokeWidth="1.5" />
      )}
      <path d={occupied ? 'M -48 -4 Q -34 -22 -14 -18 Q 0 -30 16 -18 Q 36 -22 48 -4 L 48 3 Q 36 -12 16 -11 Q 0 -22 -14 -11 Q -34 -14 -48 3 Z' : 'M -48 -4 Q 0 -12 48 -4 L 48 4 Q 0 -4 -48 4 Z'} fill={c.band} />
      {[-30, -10, 10, 30].map((x) => (
        <circle key={x} cx={x} cy="10" r="2.6" fill={c.dot} opacity="0.7" />
      ))}
      <rect x="-54" y="12" width="108" height="24" rx="7" fill={WOOD} stroke={WOOD_D} strokeWidth="2" />
      <rect x="-46" y="17" width="92" height="14" rx="4" fill={WOOD_L} />
    </g>
  );
}
