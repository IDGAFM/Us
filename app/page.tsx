'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Home, Image as Img, Loader2, LogOut, Music, Paintbrush, Smile } from 'lucide-react';
import { type Session } from '@supabase/supabase-js';
import { sb } from '../lib/supabase';
import { MiniPlayer, Surprise, usePlayer, type ExtraTrack } from './extras';
import { Login } from './components/Login';
import { useLive } from './shared/hooks';
import { type Song, type Tab } from './shared/types';
import { sourceBadge, urlCache } from './shared/utils';
import { isStoredRef, resolveUrls, storedKey } from '../lib/mediaStorage';
import { HomeTab } from './tabs/HomeTab';

// Остальные вкладки грузятся отдельными кусками JS (DrawTab один — ~2300 строк),
// поэтому стартовый бандл на телефоне заметно меньше. После запуска докачиваем их в фоне.
const tabLoading = () => (
  <div className="grid place-items-center py-16">
    <Loader2 className="animate-spin text-coral" />
  </div>
);
// После нового деплоя старый кусок JS может исчезнуть с хостинга — тогда один раз перезагружаем страницу
const chunk = <T,>(f: () => Promise<T>) =>
  f().catch((e) => {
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
const MusicTab = dynamic(() => chunk(() => import('./tabs/MusicTab')).then((m) => m.MusicTab), { ssr: false, loading: tabLoading });

export default function App() {
  const [s, setS] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [surpriseKey, setSurpriseKey] = useState(0);

  const [songs, reloadSongs] = useLive<Song[]>('songs', async () => {
    const { data } = await sb.from('songs').select('*').order('created_at', { ascending: true });
    const rows = (data || []) as Song[];
    // `b2:<key>` (новые) и `storage:<path>` (старые, Supabase) подписываются одним вызовом
    const need = rows.filter((r) => isStoredRef(r.url)).map((r) => storedKey(r.url)).filter((k) => !urlCache.has(k));
    if (need.length) await resolveUrls(need).catch(() => {});
    rows.forEach((r) => {
      r.resolvedUrl = isStoredRef(r.url) ? urlCache.get(storedKey(r.url)) : r.url;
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
        badge: sourceBadge(song.url),
        removable: true,
      })),
    [songs]
  );

  const pl = usePlayer(extraTracks, tab === 'music');

  useEffect(() => {
    // Если сессия не ответила за 7 секунд — показываем кнопки «Перезагрузить / Сбросить вход»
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

  const resetLogin = () => {
    try {
      localStorage.removeItem('us-auth-session');
      sessionStorage.removeItem('us_auto_login_tried');
    } catch {}
    location.reload();
  };

  // Когда приложение открылось и браузер свободен — докачиваем остальные вкладки в фоне
  useEffect(() => {
    if (!ready) return undefined;
    const warm = () => {
      void import('./tabs/MusicTab');
      void import('./tabs/AlbumTab');
      void import('./tabs/MoodTab');
      void import('./tabs/DrawTab');
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm);
      return () => (window as any).cancelIdleCallback?.(id);
    }
    const t = setTimeout(warm, 2500);
    return () => clearTimeout(t);
  }, [ready]);

  if (!ready) {
    return (
      <main
        className="grid min-h-screen place-items-center"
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

  const tabs = [
    ['home', Home, 'Мы'],
    ['album', Img, 'Альбом'],
    ['mood', Smile, 'Чувства'],
    ['music', Music, 'Музыка'],
    ['draw', Paintbrush, 'Холст'],
  ] as const;

  return (
    <>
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
          <button
            type="button"
            onClick={() => sb.auth.signOut()}
            aria-label="Выйти"
            className="p-2 text-lilac/50 transition hover:text-lilac"
          >
            <LogOut size={18} />
          </button>
        </header>

        {tab === 'home' && (
          <HomeTab me={s.user.id} onSurprise={() => setSurpriseKey((k) => k + 1)} pl={pl} />
        )}
        {tab === 'album' && <AlbumTab me={s.user.id} />}
        {tab === 'mood' && <MoodTab me={s.user.id} />}
        {tab === 'music' && (
          <MusicTab me={s.user.id} pl={pl} songs={songs} reloadSongs={reloadSongs} />
        )}
        {tab === 'draw' && <DrawTab me={s.user.id} />}
      </main>

      {pl.audio}
      {tab !== 'music' && <MiniPlayer pl={pl} />}
      {surpriseKey > 0 && <Surprise key={surpriseKey} pl={pl} onClose={() => setSurpriseKey(0)} />}

      <nav
        className="fixed inset-x-0 z-50 flex justify-center px-3"
        style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        <div className="flex max-w-full gap-1 rounded-full bg-ink/85 p-1.5 ring-1 ring-white/10 backdrop-blur-xl">
          {tabs.map(([id, Ic, name]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-label={name}
              className="relative shrink-0 rounded-full px-2.5 py-2 text-xs sm:px-3.5 sm:py-2.5 sm:text-sm"
            >
              {tab === id && (
                <motion.span
                  layoutId="pill"
                  className="absolute inset-0 rounded-full bg-coral"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                />
              )}
              <span
                className={`relative z-10 flex items-center gap-1.5 ${
                  tab === id ? 'font-semibold text-ink' : 'text-lilac/70'
                }`}
              >
                <Ic size={18} />
                {tab === id && name}
              </span>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}