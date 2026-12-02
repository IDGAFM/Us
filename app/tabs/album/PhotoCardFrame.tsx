import { type ReactNode } from 'react';
import { type FrameStyle, type LP } from './helpers';

export function PhotoCardFrame({ p, style, on, children }: { p: LP; style: FrameStyle; on: boolean; children: ReactNode }) {
  const ring = on ? 'ring-2 ring-coral' : '';

  if (style === 'clean') {
    return (
      <div className={`flex h-full w-full flex-col overflow-hidden rounded-xl shadow-[0_12px_24px_rgba(0,0,0,0.28)] ${ring}`}>
        <span className="relative min-h-0 flex-1 overflow-hidden">{children}</span>
      </div>
    );
  }

  if (style === 'film') {
    return (
      <div className={`relative flex h-full w-full flex-col rounded-sm bg-[#16131D] p-[3%] shadow-[0_14px_26px_rgba(0,0,0,0.42)] ring-1 ring-white/15 ${ring}`}>
        <div className="flex min-h-0 flex-1 items-stretch gap-[2.5%]">
          {/* Левая перфорация плёнки */}
          <div className="flex w-[6%] flex-col justify-between py-[4%]">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="block h-[9%] w-full rounded-[1px] bg-[#F6EEE2]/80" />
            ))}
          </div>
          <span className="relative min-h-0 flex-1 overflow-hidden rounded-[2px] bg-black">{children}</span>
          {/* Правая перфорация плёнки */}
          <div className="flex w-[6%] flex-col justify-between py-[4%]">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="block h-[9%] w-full rounded-[1px] bg-[#F6EEE2]/80" />
            ))}
          </div>
        </div>
        <span className="pointer-events-none mt-[1.5%] block h-4 truncate text-center font-hand text-xs leading-4 text-[#FFD58A] sm:h-5 sm:text-base sm:leading-5">
          {p.caption || '35mm • мы'}
        </span>
      </div>
    );
  }

  if (style === 'vintage') {
    return (
      <>
        <div className={`flex h-full w-full flex-col rounded-[2px] border border-[#C8AE82] bg-[#F4E6C8] p-[3.8%] pb-[2.2%] shadow-[0_12px_24px_rgba(68,46,20,0.28)] ${ring}`}>
          <span className="relative min-h-0 flex-1 overflow-hidden border border-[#B99B6B]/70 sepia-[0.14]">
            {children}
          </span>
          <span className="pointer-events-none block h-4 truncate text-center font-hand text-xs leading-4 text-[#5A3E24] sm:h-6 sm:text-lg sm:leading-6">
            {p.caption || ''}
          </span>
        </div>
        <span className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 rotate-2 bg-[#D8B26E]/65" />
      </>
    );
  }

  if (style === 'dark') {
    return (
      <div className={`flex h-full w-full flex-col rounded-lg border border-gold/45 bg-gradient-to-b from-[#331F4E] to-[#1D122C] p-[3.5%] pb-[2%] shadow-[0_14px_28px_rgba(14,8,24,0.45)] ${ring}`}>
        <span className="relative min-h-0 flex-1 overflow-hidden rounded-[4px] ring-1 ring-gold/25">
          {children}
        </span>
        <span className="pointer-events-none block h-4 truncate text-center font-hand text-xs leading-4 text-gold sm:h-6 sm:text-lg sm:leading-6">
          {p.caption || ''}
        </span>
      </div>
    );
  }

  // Классический Полароид (polaroid)
  return (
    <>
      <div className={`flex h-full w-full flex-col bg-white p-[3.5%] pb-[2%] shadow-lg ${ring}`}>
        <span className="relative min-h-0 flex-1 overflow-hidden">{children}</span>
        <span className="pointer-events-none block h-4 truncate text-center font-hand text-xs leading-4 text-ink sm:h-6 sm:text-lg sm:leading-6">
          {p.caption || ''}
        </span>
      </div>
      <span className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-3 bg-coral/45" />
    </>
  );
}
