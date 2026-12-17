'use client';
import { useEffect, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { Chip } from '../ui/Chip';
import { Button } from '../ui/Button';
import { ACCENTS, ALL_TAB_IDS, DEFAULT_PREFS, NAV_SLOTS, setPrefs, usePrefs, type Accent } from '../shared/prefs';
import { TAB_META } from '../shared/navMeta';
import type { Tab } from '../shared/types';
import { FX_LABEL, seasonKind, type FxKind } from './SeasonFx';

const H = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-2 mt-5 px-1 text-xs font-semibold uppercase tracking-wider text-lilac/70 first:mt-0">{children}</h3>
);

export function AppearanceSheet({ open, onClose, special }: { open: boolean; onClose: () => void; special: boolean }) {
  const prefs = usePrefs();
  // черновик панели: пока выбрано не ровно 4 раздела, он живёт тут и ещё не применён
  const [draft, setDraft] = useState<Tab[]>(prefs.tabs);
  useEffect(() => {
    if (open) setDraft(prefs.tabs);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: Tab) => {
    const next = draft.includes(id) ? draft.filter((t) => t !== id) : draft.length < NAV_SLOTS ? [...draft, id] : draft;
    if (next === draft) return;
    setDraft(next);
    // применяем сразу, как только выбрано ровно нужное число разделов
    if (next.length === NAV_SLOTS) setPrefs({ tabs: next });
  };

  const kind: FxKind = special ? 'hearts' : seasonKind();
  const missing = NAV_SLOTS - draft.length;

  return (
    <Sheet open={open} onClose={onClose} title="Оформление">
      <div className="px-1">
        <H>Акцентный цвет</H>
        <div role="radiogroup" aria-label="Акцентный цвет" className="flex flex-wrap gap-2.5">
          {ACCENTS.map((a) => {
            const on = prefs.accent === a.id;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={a.label}
                onClick={() => setPrefs({ accent: a.id as Accent })}
                className={`grid h-12 w-12 place-items-center rounded-full ring-2 transition active:scale-90 ${on ? 'ring-lilac' : 'ring-white/10'}`}
                style={{ backgroundColor: `rgb(${a.rgb})` }}
              >
                {on && <Check size={20} className="text-ink" aria-hidden />}
              </button>
            );
          })}
        </div>

        <H>Сезонный эффект</H>
        <div role="radiogroup" aria-label="Сезонный эффект" className="flex flex-wrap gap-2">
          <Chip selected={prefs.fx === 'auto'} onClick={() => setPrefs({ fx: 'auto' })} role="radio" aria-checked={prefs.fx === 'auto'}>
            Включён
          </Chip>
          <Chip selected={prefs.fx === 'off'} onClick={() => setPrefs({ fx: 'off' })} role="radio" aria-checked={prefs.fx === 'off'}>
            Выключен
          </Chip>
        </div>
        <p className="mt-2 px-1 text-xs text-lilac/70">
          Сейчас: {FX_LABEL[kind]}. Эффект меняется по времени года, а в особые дни (годовщина, встреча) летят сердечки.
        </p>

        <H>Нижняя панель</H>
        <p className="mb-2 px-1 text-xs text-lilac/70">Выберите {NAV_SLOTS} раздела для панели, остальные будут в меню «Ещё».</p>
        <div className="flex flex-wrap gap-2">
          {ALL_TAB_IDS.map((id) => {
            const { Icon, nav } = TAB_META[id];
            const on = draft.includes(id);
            return (
              <Chip key={id} selected={on} onClick={() => toggle(id)} disabled={!on && draft.length >= NAV_SLOTS}>
                <Icon size={15} aria-hidden />
                {nav}
              </Chip>
            );
          })}
        </div>
        <p className="mt-2 px-1 text-xs text-lilac/70" role="status">
          {missing > 0 ? `Выберите ещё ${missing}` : `Выбрано ${NAV_SLOTS} из ${NAV_SLOTS}`}
        </p>

        <Button
          variant="soft"
          size="sm"
          className="mt-5"
          onClick={() => {
            setPrefs(DEFAULT_PREFS);
            setDraft(DEFAULT_PREFS.tabs);
          }}
        >
          <RotateCcw size={14} aria-hidden />
          Сбросить оформление
        </Button>
      </div>
    </Sheet>
  );
}
