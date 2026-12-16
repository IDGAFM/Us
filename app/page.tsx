'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Flower2,
  Gamepad2,
  Home,
  Image as Img,
  LayoutGrid,
  Loader2,
  LogOut,
  Music,
  Paintbrush,
  PawPrint,
  Smile,
  X,
} from 'lucide-react';
import { type Session } from '@supabase/supabase-js';
import { sb } from '../lib/supabase';
import { MiniPlayer, Surprise, usePlayer, type ExtraTrack } from './extras';
import { ListenTogether } from './ListenTogether';
import { Login } from './components/Login';
import { signOutUs } from './shared/auth';
import { useLive } from './shared/hooks';
import { type Song, type Tab } from './shared/types';
import { sourceBadge, urlCache } from './shared/utils';
import { isStoredRef, resolveUrls, storedKey } from '../lib/mediaStorage';
import { HomeTab } from './tabs/HomeTab';

const tabLoading = () => (
  <div className="grid place-items-center py-16">
    <Loader2 className="animate-spin text-coral" />
  </div>
);

// Если чанк не загрузился (например, после нового деплоя) — один раз перезагружаем страницу.
// Флаг сбрасывается после успешной загрузки, чтобы защита работала и в следующий раз.
const chunk = <T,>(f: () => Promise<T>) =>
  f()
    .then((m) => {
      try {
        sessionStorage.removeItem('us_chunk_reload');
      } catch {}
      return m;
    })
    .catch((e) => {
      try {
        if (!sessionStorage.getItem('us_chunk_reload')) {
          sessionStorage.setItem('us_chunk_reload', '1');
          location.reload();
        }
      } catch {}
      throw e;
    });

const AlbumTab = dynamic(() => chunk(() => import('./tabs/AlbumTab')).then((m) => m.AlbumTab), { ssr: false, loading: tabLoading });
const DrawTab = dynamic(() => chunk(() => import('./tabs/DrawTab')).then((m) => m.DrawTab), { ssr: false, loading: tabLoading });
const MoodTab = dynamic(() => chunk(() => import('./tabs/MoodTab')).then((m) => m.MoodTab), { ssr: false, loading: tabLoading });
const CycleTab = dynamic(() => chunk(() => import('./tabs/CycleTab')).then((m) => m.CycleTab), { ssr: false, loading: tabLoading });
const MusicTab = dynamic(() => chunk(() => import('./tabs/MusicTab')).then((m) => m.MusicTab), { ssr: false, loading: tabLoading });
const PetsTab = dynamic(() => chunk(() => import('./tabs/PetsTab')).then((m) => m.PetsTab), { ssr: false, loading: tabLoading });
const GameTab = dynamic(() => chunk(() => import('./tabs/GameTab')).then((m) => m.GameTab), { ssr: false, loading: tabLoading });

const TABS: Tab[] = ['home', 'album', 'music', 'mood', 'cycle', 'draw', 'pet', 'game'];
const tabFromHash = (): Tab => {
  const h = typeof location === 'undefined' ? '' : location.hash.replace('#', '');
  return (TABS as string[]).includes(h) ? (h as Tab) : 'home';
};

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void) => number;
  cancelIdleCallback?: (id: number) => void;
  
};

export default function App() {
  const [s, setS] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [surpriseKey, setSurpriseKey] = useState(0);

  const surpriseOpen = surpriseKey > 0;

  const [cfg, reloadCfg] = useLive<Record<string, string>>('settings', async () => {
    const { data } = await sb.from('settings').select('key, value');
    const out: Record<string, string> = {};
    (data || []).forEach((row: { key: string; value: string }) => {
      out[row.key] = row.value;
    });
    return out;
  }, {});

  const [songs, reloadSongs] = useLive<Song[]>('songs', async () => {
    const { data } = await sb.from('songs').select('*').order('created_at', { ascending: true });
    const rows = (data || []) as Song[];
    const need = rows
      .flatMap((r) => [r.url, r.cover || ''])
      .filter((u) => u && isStoredRef(u))
      .map((u) => storedKey(u))
      .filter((k) => !urlCache.has(k));
    if (need.length) await resolveUrls(need).catch(() => {});
    rows.forEach((r) => {
      r.resolvedUrl = isStoredRef(r.url) ? urlCache.get(storedKey(r.url)) : r.url;
      r.resolvedCover = r.cover ? (isStoredRef(r.cover) ? urlCache.get(storedKey(r.cover)) : r.cover) : undefined;
    });
    return rows;
  }, []);

  const extraTracks = useMemo<ExtraTrack[]>(
    () =>
      songs.map((song) => ({
        id: `db:${song.id}`,
        title: song.title || song.url,
        src: song.resolvedUrl || song.url,
        raw: song.url,
        note: song.note,
        cover: song.resolvedCover || undefined,
        badge: sourceBadge(song.url),
        removable: true,
      })),
    [songs]
  );

  const pl = usePlayer(extraTracks, tab === 'music');

  // Авторизация
  useEffect(() => {
    const watchdog = setTimeout(() => setStuck(true), 7000);
    sb.auth
      .getSession()
      .then(({ data }) => setS(data.session))
      .catch(() => setS(null))
      .finally(() => {
        clearTimeout(watchdog);
        setStuck(false);
        setReady(true);
      });
    const { data } = sb.auth.onAuthStateChange((_e, x) => setS(x));
    return () => {
      clearTimeout(watchdog);
      data.subscription.unsubscribe();
    };
  }, []);

  // Прогрев вкладок в фоне
  useEffect(() => {
    if (!ready) return undefined;
    const warm = () => {
      void import('./tabs/MusicTab');
      void import('./tabs/AlbumTab');
      void import('./tabs/MoodTab');
      void import('./tabs/DrawTab');
      void import('./tabs/CycleTab');
      void import('./tabs/PetsTab');
      void import('./tabs/GameTab');
    };
    const w = window as IdleWindow;
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm);
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(warm, 2500);
    return () => clearTimeout(t);
  }, [ready]);

  // Вкладка живёт в адресе (#album, #mood…): работает кнопка/жест «Назад», обновление не сбрасывает раздел
  useEffect(() => {
    const sync = () => {
      setTab(tabFromHash());
      setDrawerOpen(false);
    };
    sync();
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  // Закрытие шторки по Escape
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  // Пока открыт сюрприз — страница под ним не скроллится
  useEffect(() => {
    if (!surpriseOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [surpriseOpen]);

  const resetLogin = () => {
    try {
      localStorage.removeItem('us-auth-session');
      sessionStorage.removeItem('us_auto_login_tried');
    } catch {}
    location.reload();
  };

  if (!ready) {
    return (
      <main
        className="grid min-h-dvh place-items-center"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <div className="grid justify-items-center gap-4 px-6 text-center">
          <Loader2 className="animate-spin text-coral" />
          {stuck && (
            <>
              <p className="text-sm text-lilac/70">Долго подключаемся…</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => location.reload()} className="rounded-2xl bg-coral px-4 py-2 text-sm font-semibold text-ink">
                  Перезагрузить
                </button>
                <button type="button" onClick={resetLogin} className="rounded-2xl px-4 py-2 text-sm text-lilac ring-1 ring-white/25">
                  Сбросить вход
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    );
  }

  if (!s) return <Login />;

  const primaryTabs = [
    ['home', Home, 'Мы'],
    ['album', Img, 'Альбом'],
    ['music', Music, 'Музыка'],
    ['mood', Smile, 'Чувства'],
  ] as const;

  const moreTabs = [
    { id: 'cycle' as Tab, Icon: Flower2, title: 'Цикл', desc: 'Календарь, фазы и забота', accent: 'text-coral bg-coral/15' },
    { id: 'draw' as Tab, Icon: Paintbrush, title: 'Холст', desc: 'Рисуем вдвоём и пиксель-арт', accent: 'text-gold bg-gold/15' },
    { id: 'pet' as Tab, Icon: PawPrint, title: 'Питомец', desc: 'Наш общий малыш', accent: 'text-emerald-300 bg-emerald-400/15' },
    { id: 'game' as Tab, Icon: Gamepad2, title: 'История', desc: 'Наша игра в пикселях', accent: 'text-sky-300 bg-sky-400/15' },
  ];

  const isMoreActive = moreTabs.some((t) => t.id === tab);

  const activeMore = moreTabs.find((t) => t.id === tab);
  const MoreIcon = activeMore?.Icon ?? LayoutGrid;

  const selectTab = (next: Tab) => {
    setDrawerOpen(false);
    if (next === tab) return;
    try {
      history.pushState(null, '', next === 'home' ? location.pathname + location.search : `#${next}`);
    } catch {}
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <MotionConfig reducedMotion="user">
      <main
        className={`mx-auto w-full min-w-0 overflow-x-clip px-3 sm:px-6 ${
          tab === 'album' ? 'max-w-[1440px]' : 'max-w-2xl'
        }`}
        style={{
          paddingTop: 'max(1rem, calc(env(safe-area-inset-top) + 0.35rem))',
          paddingBottom: `calc(${tab !== 'music' ? '11.5rem' : '7.5rem'} + env(safe-area-inset-bottom))`,
        }}
      >
        <header className="mb-3 flex items-center justify-between sm:mb-6">
          <h1 className="font-hand text-5xl leading-none text-lilac sm:text-6xl">Мы</h1>
        </header>

        {tab === 'home' && (
          <HomeTab
            me={s.user.id}
            onSurprise={() => {
              setDrawerOpen(false);
              setSurpriseKey((k) => k + 1);
            }}
            pl={pl}
            onOpenPets={() => selectTab('pet')}
            onOpenDraw={() => selectTab('draw')}
          />
        )}
        {tab === 'album' && <AlbumTab me={s.user.id} />}
        {tab === 'mood' && <MoodTab me={s.user.id} />}
        {tab === 'cycle' && <CycleTab me={s.user.id} />}
        {tab === 'music' && (
          <MusicTab me={s.user.id} pl={pl} songs={songs} reloadSongs={reloadSongs} />
        )}
        {tab === 'draw' && <DrawTab me={s.user.id} />}
        {tab === 'pet' && <PetsTab me={s.user.id} cfg={cfg} reload={reloadCfg} />}
        {tab === 'game' && <GameTab me={s.user.id} />}
      </main>

      <ListenTogether me={s.user.id} pl={pl} />
      {pl.audio}
      {tab !== 'music' && !surpriseOpen && <MiniPlayer pl={pl} />}
      {surpriseOpen && <Surprise key={surpriseKey} pl={pl} onClose={() => setSurpriseKey(0)} />}

      {/* Шторка «Ещё» */}
      <AnimatePresence>
        {drawerOpen && !surpriseOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 36 }}
              role="dialog"
              aria-modal="true"
              aria-label="Наше пространство"
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.5 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 80 || info.velocity.y > 500) setDrawerOpen(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[2rem] bg-[#1E1430] px-4 pt-4 ring-1 ring-white/15"
              style={{ paddingBottom: 'calc(5.75rem + env(safe-area-inset-bottom))' }}
            >
              <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="font-hand text-3xl leading-none text-lilac">Наше пространство</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Закрыть меню"
                  className="rounded-full p-2 text-lilac/60 hover:text-lilac"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {moreTabs.map(({ id, Icon, title, desc, accent }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectTab(id)}
                      className={`flex flex-col items-start gap-2 rounded-3xl p-3.5 text-left ring-1 transition active:scale-[0.98] ${
                        active
                          ? 'bg-coral/15 ring-coral'
                          : 'bg-white/5 ring-white/10 hover:bg-white/10'
                      }`}
                    >
                      <span className={`grid h-10 w-10 place-items-center rounded-2xl ${accent}`}>
                        <Icon size={20} />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-lilac">{title}</p>
                        <p className="mt-0.5 text-xs leading-snug text-lilac/55">{desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void signOutUs()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-white/5 py-3 text-sm text-lilac/55 ring-1 ring-white/10 transition hover:text-coral"
              >
                <LogOut size={14} />
                <span>Выйти из аккаунта</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Градиент под навигацией (прячется вместе с ней, пока открыт сюрприз) */}
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-ink via-ink/80 to-transparent transition-opacity duration-200 ${
          surpriseOpen ? 'opacity-0' : 'opacity-100'
        }`}
        style={{ height: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
      />

      {/* Нижняя панель навигации: 4 вкладки + «Ещё» */}
      <nav
        aria-hidden={surpriseOpen}
        className={`fixed inset-x-0 z-[65] flex justify-center px-3 transition-all duration-200 ${
          surpriseOpen ? 'pointer-events-none translate-y-6 opacity-0' : 'translate-y-0 opacity-100'
        }`}
        style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        <div className="grid w-full max-w-md grid-cols-5 rounded-[1.75rem] bg-ink/80 p-1.5 ring-1 ring-white/10 backdrop-blur-xl">
          {primaryTabs.map(([id, Ic, name]) => {
            const on = tab === id && !drawerOpen;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                aria-current={on ? 'page' : undefined}
                className="relative flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 transition active:scale-90"
              >
                {on && (
                  <motion.span
                    layoutId="pill"
                    className="absolute inset-0 rounded-[1.4rem] bg-coral/15"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}
                <Ic
                  size={20}
                  strokeWidth={on ? 2.25 : 1.7}
                  className={`relative transition-colors ${on ? 'text-coral' : 'text-lilac/60'}`}
                />
                <span className={`relative text-xs font-medium ${on ? 'text-coral' : 'text-lilac/60'}`}>
                  {name}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label={activeMore ? `${activeMore.title}. Другие разделы` : 'Ещё'}
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            className="relative flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 transition active:scale-90"
          >
            {(drawerOpen || isMoreActive) && (
              <motion.span
                layoutId="pill"
                className="absolute inset-0 rounded-[1.4rem] bg-coral/15"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <MoreIcon
              size={20}
              strokeWidth={drawerOpen || isMoreActive ? 2.25 : 1.7}
              className={`relative transition-colors ${
                drawerOpen || isMoreActive ? 'text-coral' : 'text-lilac/60'
              }`}
            />
            <span
              className={`relative text-xs font-medium ${
                drawerOpen || isMoreActive ? 'text-coral' : 'text-lilac/60'
              }`}
            >
              {activeMore ? activeMore.title : 'Ещё'}
            </span>
          </button>
        </div>
      </nav>
    </MotionConfig>
  );
}