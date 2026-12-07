'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Settings2 } from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { SCENARIOS, SCENARIO_BY_ID, randomFreshScenario, rememberSurprise, setPendingSurprise, type FxKind } from '../../lib/surprise';
import { FX_LIST, FxLayer, fxNotify, pickFx } from '../fx';
import { Portal } from '../Portal';

export interface SurpriseDeckProps {
  me: string;
  tracks: { id: string; title: string; kind: string }[];
  /** вызывается после выбора сценария: родитель переключается на экран шоу */
  onSurprise: () => void;
}

type FxSel = FxKind | 'random';
const CHIPS: { id: FxSel; emoji: string; label: string }[] = [{ id: 'random', emoji: '🎲', label: 'Случайный' }, ...FX_LIST];

/** Главный экран в прежнем виде: две кнопки и ряд эффектов. Сюрприз выбирается в «Настройках». */
export function SurpriseDeck({ me, tracks, onSurprise }: SurpriseDeckProps) {
  const [fxSel, setFxSel] = useState<FxSel>('random');
  const [fx, setFx] = useState<{ kind: FxKind; key: number } | null>(null);
  const [sel, setSel] = useState('random'); // сценарий или 'random'
  const [music, setMusic] = useState(''); // '' по сценарию | 'none' | trackId
  const [photos, setPhotos] = useState(true);
  const [showOpts, setShowOpts] = useState(false);


  const play = (k: FxSel) => setFx({ kind: k === 'random' ? pickFx() : k, key: Date.now() });

  const sendHearts = () => {
    const kind = fxSel === 'random' ? pickFx() : fxSel;
    setFx({ kind, key: Date.now() });
    notifyPartner(me, `💗 <b>Тебе отправили ${fxNotify(kind)}!</b>`);
  };

  const launch = () => {
    const sc = sel === 'random' ? randomFreshScenario() : SCENARIO_BY_ID.get(sel) ?? SCENARIOS[0];
    rememberSurprise(sc.id);
    setPendingSurprise({ id: sc.id, me, trackId: music || undefined, photos });
    notifyPartner(me, `💌 <b>Открыли сюрприз:</b> ${esc(sc.label)}`);
    onSurprise();
  };

  const big = 'rounded-3xl bg-coral px-4 py-4 text-lg font-bold text-ink shadow-lg shadow-coral/20 transition active:scale-95';

  return (
    <section className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={sendHearts} className={big}>
          💗 Сердечки
        </button>
        <button type="button" onClick={launch} className={big}>
          💌 Сюрприз
        </button>
      </div>

      <div className="flex items-center gap-2">
        <span className="shrink-0 pl-1 text-xs text-lilac/60">эффект:</span>
        <div className="no-scrollbar flex gap-2 overflow-x-auto py-1 pr-1" style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
          {CHIPS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.label}
              aria-label={c.label}
              aria-pressed={fxSel === c.id}
              onClick={() => {
                setFxSel(c.id);
                play(c.id); // тап по эффекту сразу показывает его у тебя; партнёру уходит по «Сердечки»
              }}
              className={
                'grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg ring-1 transition active:scale-90 ' +
                (fxSel === c.id ? 'bg-gold/25 ring-gold' : 'bg-ink/55 ring-white/15')
              }
            >
              {c.emoji}
            </button>
          ))}
        </div>
      </div>

      <div className="text-center">
        <button type="button" onClick={() => setShowOpts((v) => !v)} className="inline-flex items-center gap-1.5 text-[11px] text-lilac/55 transition hover:text-lilac">
          <Settings2 size={12} /> Какой сюрприз: {sel === 'random' ? '🎲 любой' : `${SCENARIO_BY_ID.get(sel)?.emoji} ${SCENARIO_BY_ID.get(sel)?.label}`} {showOpts ? '▴' : '▾'}
        </button>
        <AnimatePresence initial={false}>
          {showOpts && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden text-left">
              <div className="grid gap-2.5 pt-2.5">
                <div className="flex flex-wrap justify-center gap-1.5">
                  {[{ id: 'random', emoji: '🎲', label: 'Любой' }, ...SCENARIOS].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSel(s.id)}
                      className={'rounded-full px-3 py-1.5 text-xs ring-1 transition active:scale-95 ' + (sel === s.id ? 'bg-gold/25 text-lilac ring-gold' : 'bg-ink/55 text-lilac/75 ring-white/15')}
                    >
                      {s.emoji} {s.label}
                    </button>
                  ))}
                </div>
                <label className="grid gap-1 text-xs text-lilac/70">
                  Музыка из плейлиста
                  <select value={music} onChange={(e) => setMusic(e.target.value)} className="w-full rounded-xl bg-black/30 px-3 py-2 text-base text-lilac outline-none ring-1 ring-white/15">
                    <option value="">По сценарию</option>
                    <option value="none">Без музыки</option>
                    {tracks
                      .filter((t) => t.kind !== 'external')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm text-lilac/85">
                  <input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} className="h-4 w-4 accent-[#FF7A93]" />
                  Фото из альбома всплывают в сюрпризе
                </label>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {fx && (
        <Portal>
          <FxLayer key={fx.key} kind={fx.kind} onDone={() => setFx(null)} />
        </Portal>
      )}
    </section>
  );
}