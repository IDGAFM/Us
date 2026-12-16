'use client';
import { useEffect, useRef } from 'react';
import { LOOKS, drawPortrait } from './sprites';
import type { ActorId } from './types';

export function Portrait({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g || !(id in LOOKS)) return;
    g.imageSmoothingEnabled = false;
    drawPortrait(g, id as ActorId);
  }, [id]);
  if (!(id in LOOKS)) return null;
  return (
    <canvas
      ref={ref}
      width={48}
      height={48}
      className="h-14 w-14 shrink-0 rounded-xl bg-[#1b1430] ring-2 ring-[#6d5aa8]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}
