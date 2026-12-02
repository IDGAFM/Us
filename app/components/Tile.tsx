import { AnimatePresence, motion } from 'framer-motion';
import { pad } from '../shared/ui';

export function Tile({ v, label, wide }: { v: number; label: string; wide?: boolean }) {
  const s = wide ? String(v) : pad(v);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`relative h-20 overflow-hidden rounded-2xl bg-gradient-to-b from-[#432B63] to-[#26183B] shadow-lg ring-1 ring-white/10 sm:h-24 ${wide ? 'min-w-[5rem] px-3' : 'w-16 sm:w-20'}`}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={s} initial={{ y: '-100%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '100%', opacity: 0 }} transition={{ duration: 0.35 }}
            className="absolute inset-0 grid place-items-center text-4xl font-extrabold tabular-nums text-gold sm:text-5xl">{s}</motion.span>
        </AnimatePresence>
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/50" />
      </div>
      <span className="text-xs text-lilac/60">{label}</span>
    </div>
  );
}
