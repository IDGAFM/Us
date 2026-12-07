'use client';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { THEMES, currentSurprise, type ThemeDef } from '../../lib/surprise';
import { FxLayer } from '../fx';
import type { Player } from '../extras';
import { AskAct } from './acts';
import { CouponsAct, EnvelopesAct, HeartAct, TapsAct } from './variants';
import { shuffled, useAlbumPhotos } from './usePhotos';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

function Stars() {
  const rm = useReducedMotion();
  const items = useMemo(() => Array.from({ length: 46 }, (_, i) => ({ x: (i * 53) % 100, y: (i * 37) % 100, s: 1 + (i % 3), d: 2 + (i % 5), w: (i % 7) * 0.5 })), []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((s, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-white"
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s }}
          animate={rm ? undefined : { opacity: [0.15, 1, 0.15] }}
          transition={{ duration: s.d, delay: s.w, repeat: Infinity }}
        />
      ))}
    </div>
  );
}

export function SurpriseShow({ pl, onClose }: { pl: Player; onClose: () => void }) {
  const cfg = useMemo(() => currentSurprise(), []);
  const sc = cfg.scenario;
  const theme = THEMES[sc.theme];
  const { photos: pool } = useAlbumPhotos(cfg.photos);
  const photoUrls = useMemo(() => shuffled(pool).slice(0, 40).map((p) => p.url), [pool]);
  const [act, setAct] = useState(0);
  const [fx, setFx] = useState<number | null>(null);

  // музыка: из приложения (выбрана вручную или указана в сценарии)
  useEffect(() => {
    if (cfg.trackId === 'none') return;
    if (cfg.trackId) {
      if (pl.track?.id !== cfg.trackId) pl.playById(cfg.trackId);
      else if (!pl.playing) pl.toggle();
      return;
    }
    if (sc.song) {
      const i = pl.find(sc.song);
      if (i >= 0 && pl.idx !== i) pl.play(i);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => {
    if (act >= sc.acts.length - 1) onClose();
    else setAct((v) => v + 1);
  };
  const a = sc.acts[act];

  return (
    <motion.div className="fixed inset-0 z-[60] overflow-hidden" style={{ background: theme.bg }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      {theme.video && (
        <video
          src={`${BASE}/assets/vid.mp4`}
          poster={`${BASE}/assets/vid-poster.jpg`}
          preload="auto"
          autoPlay
          loop
          muted
          playsInline
          onError={(e) => (e.currentTarget.style.display = 'none')}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60" />
      {theme.stars && <Stars />}
      <FxLayer kind={sc.ambient} loop />

      <button
        type="button"
        onClick={onClose}
        aria-label="Закрыть"
        className="absolute right-4 top-[max(1.25rem,env(safe-area-inset-top))] z-[65] grid h-11 w-11 touch-manipulation place-items-center rounded-full border border-white/25 bg-white/10 text-white active:scale-90"
      >
        <X size={20} />
      </button>
      {sc.acts.length > 1 && (
        <div className="absolute left-4 top-[max(1.6rem,env(safe-area-inset-top))] z-[65] flex gap-1.5">
          {sc.acts.map((_, i) => (
            <span key={i} className="h-1.5 rounded-full transition-all" style={{ width: i === act ? 22 : 7, background: i <= act ? theme.accent : 'rgba(255,255,255,.25)' }} />
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        {a.type === 'taps' && <TapsAct key={act} act={a} theme={theme} onNext={next} />}
        {a.type === 'heart' && <HeartAct key={act} act={a} theme={theme} photos={photoUrls} onNext={next} />}
        {a.type === 'envelopes' && <EnvelopesAct key={act} act={a} theme={theme} photos={photoUrls} onNext={next} />}
        {a.type === 'coupons' && <CouponsAct key={act} act={a} theme={theme} me={cfg.me} onNext={next} onRedeem={() => setFx(Date.now())} />}
        {a.type === 'ask' && <AskAct key={act} act={a} theme={theme} photos={photoUrls} onYes={() => setFx(Date.now())} onFinish={onClose} />}
      </AnimatePresence>

      {fx && <FxLayer key={fx} kind={sc.fx} onDone={() => setFx(null)} />}
    </motion.div>
  );
}