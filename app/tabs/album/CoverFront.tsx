import { motion, useReducedMotion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { type Photo } from '../../shared/types';

// Обложка альбома
export function CoverFront({ photos: _photos, onOpen }: { photos: Photo[]; onOpen: () => void }) {
  const rm = useReducedMotion();

  const stars = [
    { left: '14%', top: '16%', size: 14, delay: 0 },
    { left: '86%', top: '18%', size: 16, delay: 0.7 },
    { left: '12%', top: '52%', size: 11, delay: 1.2 },
    { left: '88%', top: '54%', size: 12, delay: 0.4 },
    { left: '20%', top: '82%', size: 15, delay: 0.9 },
    { left: '80%', top: '80%', size: 13, delay: 1.5 },
  ];

  return (
    <div
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen()}
      className="group relative grid h-full w-full cursor-pointer place-items-center overflow-hidden text-center select-none"
      style={{
        background:
          'radial-gradient(120% 90% at 50% 20%, rgba(255, 224, 158, 0.26) 0%, rgba(138, 36, 76, 0.95) 45%, rgba(56, 12, 34, 0.99) 82%, rgba(28, 5, 18, 1) 100%)',
      }}
      aria-label="Открыть книгу"
    >
      <motion.div
        aria-hidden
        animate={
          rm
            ? undefined
            : {
                scale: [1, 1.22, 1],
                opacity: [0.45, 0.8, 0.45],
                rotate: [0, 8, 0],
              }
        }
        transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute h-72 w-72 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(255,213,138,0.42) 0%, rgba(255,122,147,0.18) 55%, transparent 75%)',
        }}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-1/2 -top-1/2 h-[200%] w-[200%] -rotate-12 bg-gradient-to-r from-transparent via-gold/10 to-transparent opacity-0 transition-all duration-700 group-hover:translate-x-12 group-hover:opacity-100"
      />

      {!rm &&
        stars.map((st, i) => (
          <motion.span
            key={i}
            aria-hidden
            style={{ left: st.left, top: st.top }}
            className="pointer-events-none absolute text-gold"
            animate={{
              opacity: [0.2, 0.95, 0.2],
              scale: [0.75, 1.2, 0.75],
            }}
            transition={{
              duration: 2.8 + (i % 3) * 0.6,
              repeat: Infinity,
              delay: st.delay,
              ease: 'easeInOut',
            }}
          >
            <svg width={st.size} height={st.size} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
            </svg>
          </motion.span>
        ))}

      <div className="relative m-[4.5%] flex h-[91%] w-[91%] flex-col items-center justify-center rounded-2xl border border-gold/70 px-6 shadow-[inset_0_0_40px_rgba(255,213,138,0.16),0_0_25px_rgba(0,0,0,0.45)] transition-colors duration-300 group-hover:border-gold">
        <div className="pointer-events-none absolute inset-1.5 rounded-xl border border-gold/30" />

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute left-1.5 top-1.5 h-10 w-10 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute right-1.5 top-1.5 h-10 w-10 rotate-90 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute bottom-1.5 left-1.5 h-10 w-10 -rotate-90 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute bottom-1.5 right-1.5 h-10 w-10 rotate-180 text-gold/85 sm:h-12 sm:w-12" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 34V12C4 7.58 7.58 4 12 4H34" />
          <path d="M9 24V13C9 10.79 10.79 9 13 9H24" strokeOpacity="0.6" />
          <circle cx="13" cy="13" r="2" fill="currentColor" stroke="none" />
        </svg>

        <div className="mb-3 flex items-center gap-3 text-gold/75">
          <span className="h-px w-10 bg-gradient-to-r from-transparent to-gold/70 sm:w-16" />
          <motion.div
            animate={rm ? undefined : { scale: [1, 1.2, 1] }}
            transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
            className="relative grid place-items-center"
          >
            <span aria-hidden className="absolute h-9 w-9 rounded-full bg-gold/25 blur-md" />
            <Heart className="relative fill-gold text-gold drop-shadow-[0_0_14px_rgba(255,213,138,0.85)]" size={34} />
          </motion.div>
          <span className="h-px w-10 bg-gradient-to-l from-transparent to-gold/70 sm:w-16" />
        </div>

        <h2
          className="bg-gradient-to-b from-[#FFF3C4] via-[#FFD58A] to-[#E3A857] bg-clip-text font-hand text-5xl leading-[3.7rem] text-transparent drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-[1.04] sm:text-7xl sm:leading-[4.9rem]"
        >
          Наша книга
        </h2>

        <div className="mt-4 flex flex-col items-center gap-2">
          <div className="flex items-center gap-3 text-gold/80">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-gold/60 sm:w-14" />
            <span className="text-[11px] font-medium tracking-[0.22em] uppercase sm:text-xs">
              нажми, чтобы открыть
            </span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-gold/60 sm:w-14" />
          </div>
        </div>
      </div>
    </div>
  );
}
