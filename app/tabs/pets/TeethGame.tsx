'use client';
import { useEffect, useState } from 'react';
import { CutePetAvatar } from './Avatar';
import { type AccessoryId, type CoatId, type Species } from './types';

/* ───────────────── ЧИСТКА ЗУБОВ — просто анимация ─────────────────
 * Без игры: питомец сам чистит зубки щёткой, вокруг пена. Через несколько секунд —
 * блеск и готово (onDone). Имя компонента сохранено, чтобы не трогать PetsTab.
 */
const BRUSH_MS = 4800;
const SHINE_MS = 1300;

const BUBBLES = Array.from({ length: 9 }, (_, i) => ({
  left: 38 + ((i * 17) % 26),
  size: 7 + ((i * 5) % 9),
  delay: (i * 0.37) % 2.2,
  dur: 1.6 + (i % 3) * 0.5,
}));

export function TeethGame({
  species = 'cat',
  coat = 'cream',
  accessory = 'bell',
  onDone,
}: {
  teeth?: number;
  species?: Species;
  coat?: CoatId;
  accessory?: AccessoryId;
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<'brush' | 'shine'>('brush');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('shine'), BRUSH_MS);
    const t2 = setTimeout(onDone, BRUSH_MS + SHINE_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shine = phase === 'shine';

  return (
    <div className="mx-auto w-full max-w-xs select-none overflow-hidden rounded-[28px] bg-gradient-to-b from-[#cfeef5] to-[#eaf8fb] p-5 text-center shadow-2xl ring-1 ring-white/60">
      <style>{`
        @keyframes tb-scrub { 0%,100% { transform: translateX(-9px) rotate(-6deg); } 50% { transform: translateX(9px) rotate(6deg); } }
        @keyframes tb-bub { 0% { transform: translateY(0) scale(.5); opacity: 0; } 20% { opacity: .95; } 100% { transform: translateY(-34px) scale(1.15); opacity: 0; } }
        @keyframes tb-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
        @keyframes tb-fill { from { width: 0%; } to { width: 100%; } }
        @keyframes tb-twinkle { 0%,100% { opacity: 0; transform: scale(.3) rotate(0); } 50% { opacity: 1; transform: scale(1) rotate(30deg); } }
      `}</style>

      <div className="relative mx-auto h-60 w-60">
        <div style={{ animation: shine ? undefined : 'tb-bob 1.1s ease-in-out infinite' }} className="h-full w-full">
          <CutePetAvatar species={species} coat={coat} accessory={accessory} mood={shine ? 'love' : 'happy'} squish={false} still className="h-full w-full" />
        </div>

        {/* щётка у рта */}
        {!shine && (
          <div className="pointer-events-none absolute left-1/2 top-[47%] -translate-x-1/2">
            <div style={{ animation: 'tb-scrub .42s ease-in-out infinite', transformOrigin: '50% 100%' }}>
              <svg width="92" height="46" viewBox="0 0 92 46" className="drop-shadow-md">
                <rect x="30" y="18" width="60" height="9" rx="4.5" fill="#4FB7E8" />
                <rect x="34" y="20" width="50" height="2.4" rx="1.2" fill="#CDEEFF" opacity="0.8" />
                <rect x="6" y="11" width="30" height="16" rx="5" fill="#2E8FC2" />
                <rect x="2" y="6" width="26" height="9" rx="3" fill="#fff" />
                {[6, 12, 18, 24].map((x) => (
                  <rect key={x} x={x} y="1" width="2" height="6" rx="1" fill="#9BDCFF" />
                ))}
              </svg>
            </div>
            {BUBBLES.map((b, i) => (
              <span
                key={i}
                className="absolute rounded-full bg-white ring-1 ring-[#bfe9f5]"
                style={{ left: `${b.left - 40}px`, top: '8px', width: b.size, height: b.size, animation: `tb-bub ${b.dur}s ease-out ${b.delay}s infinite` }}
              />
            ))}
          </div>
        )}

        {/* финальный блеск */}
        {shine &&
          [
            [24, 30, 0],
            [78, 22, 0.15],
            [86, 58, 0.3],
            [14, 62, 0.45],
            [52, 12, 0.6],
          ].map(([l, t, d], i) => (
            <svg key={i} className="pointer-events-none absolute" style={{ left: `${l}%`, top: `${t}%`, animation: `tb-twinkle 1s ease-in-out ${d}s infinite` }} width="22" height="22" viewBox="-10 -10 20 20">
              <path d="M 0 -9 L 2.4 -2.4 L 9 0 L 2.4 2.4 L 0 9 L -2.4 2.4 L -9 0 L -2.4 -2.4 Z" fill="#FFE98A" stroke="#fff" strokeWidth="1" />
            </svg>
          ))}
      </div>

      <div className="mt-1 text-sm font-semibold text-[#1d4a5c]">{shine ? 'Зубки блестят! ✨' : 'Чистим зубки…'}</div>
      <div className="mx-auto mt-3 h-2 w-40 overflow-hidden rounded-full bg-[#1d4a5c]/15">
        <div className="h-full rounded-full bg-gradient-to-r from-[#6FE3D0] to-[#4FB7E8]" style={{ animation: `tb-fill ${BRUSH_MS}ms linear forwards` }} />
      </div>
    </div>
  );
}
