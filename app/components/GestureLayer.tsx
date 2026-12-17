'use client';
import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { Tab } from '../shared/types';

/* Жесты: свайп между вкладками нижней панели и «потяни вниз, чтобы обновить».
   Слушатели пассивные и ничего не блокируют; жест не стартует там, где элемент сам обрабатывает касания:
   холст, ползунки, горизонтальные прокрутки, открытые окна. */

const EDGE = 24; // у краёв экрана свои системные жесты (например, «Назад» в iOS)
const NO_SWIPE_TABS: Tab[] = ['draw', 'game'];
const PTR_TABS: Tab[] = ['home', 'album'];

function blocked(target: EventTarget | null, checkHScroll: boolean): boolean {
  let el = target instanceof Element ? target : null;
  if (!el) return true;
  if (el.closest('canvas,input,textarea,select,video,audio,[role=slider],[role=dialog],[aria-modal=true],[data-no-swipe]')) return true;
  for (; el && el !== document.body; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (cs.touchAction === 'none' || cs.touchAction === 'pan-y') return true;
    if (checkHScroll && (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
  }
  return false;
}

export function GestureLayer({
  tab,
  navTabs,
  disabled,
  onSwipeTo,
}: {
  tab: Tab;
  navTabs: Tab[];
  /** true, пока открыта шторка, сюрприз и т.п. */
  disabled: boolean;
  onSwipeTo: (t: Tab) => void;
}) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const live = useRef({ tab, navTabs, disabled, onSwipeTo });
  live.current = { tab, navTabs, disabled, onSwipeTo };
  const pullRef = useRef(0);

  useEffect(() => {
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let mode: 'idle' | 'swipe' | 'ptr' | 'cancel' = 'idle';
    let swipeOk = false;
    let ptrOk = false;

    const reset = () => {
      mode = 'idle';
      pullRef.current = 0;
      setPull(0);
    };

    const start = (e: TouchEvent) => {
      reset();
      const L = live.current;
      if (e.touches.length !== 1 || L.disabled || document.body.style.overflow === 'hidden') {
        mode = 'cancel';
        return;
      }
      const t = e.touches[0]!;
      x0 = t.clientX;
      y0 = t.clientY;
      t0 = Date.now();
      const idx = L.navTabs.indexOf(L.tab);
      swipeOk = idx >= 0 && !NO_SWIPE_TABS.includes(L.tab) && x0 > EDGE && x0 < window.innerWidth - EDGE && !blocked(e.target, true);
      ptrOk = PTR_TABS.includes(L.tab) && window.scrollY <= 0 && !blocked(e.target, false);
      if (!swipeOk && !ptrOk) mode = 'cancel';
    };

    const move = (e: TouchEvent) => {
      if (mode === 'cancel' || e.touches.length !== 1) return;
      const t = e.touches[0]!;
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (mode === 'idle') {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.2 && swipeOk) mode = 'swipe';
        else if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && ptrOk && window.scrollY <= 0) mode = 'ptr';
        else {
          mode = 'cancel';
          return;
        }
      }
      if (mode === 'ptr') {
        if (dy <= 0) return reset();
        const v = Math.min(dy * 0.5, 90);
        pullRef.current = v;
        setPull(v);
      }
    };

    const end = (e: TouchEvent) => {
      const m = mode;
      if (m === 'ptr') {
        if (pullRef.current >= 60) {
          setRefreshing(true);
          window.dispatchEvent(new Event('us:refresh'));
          window.setTimeout(() => setRefreshing(false), 1100);
        }
        reset();
        return;
      }
      if (m === 'swipe') {
        const t = e.changedTouches[0]!;
        const dx = t.clientX - x0;
        const dy = t.clientY - y0;
        if (Math.abs(dx) >= 72 && Math.abs(dy) < 56 && Date.now() - t0 < 650) {
          const L = live.current;
          const idx = L.navTabs.indexOf(L.tab);
          const next = L.navTabs[idx + (dx < 0 ? 1 : -1)];
          if (next) L.onSwipeTo(next);
        }
      }
      mode = 'idle';
    };

    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end, { passive: true });
    window.addEventListener('touchcancel', reset, { passive: true });
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', reset);
    };
  }, []);

  const show = pull > 4 || refreshing;
  return (
    <>
      <div aria-live="polite" className="sr-only">
        {refreshing ? 'Обновляем…' : ''}
      </div>
      {show && (
        <div
          aria-hidden
          className="pointer-events-none fixed left-1/2 z-[70] grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full bg-plum text-coral shadow-lg ring-1 ring-white/15"
          style={{
            top: 'calc(env(safe-area-inset-top) + 8px)',
            transform: `translate(-50%, ${refreshing ? 14 : pull - 24}px)`,
            opacity: refreshing ? 1 : Math.min(1, pull / 50),
          }}
        >
          {refreshing ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} style={{ transform: `rotate(${pull * 4}deg)` }} />}
        </div>
      )}
    </>
  );
}
