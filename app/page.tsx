'use client';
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
import { AlbumTab } from './tabs/AlbumTab';
import { DrawTab } from './tabs/DrawTab';
import { HomeTab } from './tabs/HomeTab';
import { MoodTab } from './tabs/MoodTab';
import { MusicTab } from './tabs/MusicTab';

export default function App() {
  const [s, setS] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [surpriseKey, setSurpriseKey] = useState(0);

  const [songs, reloadSongs] = useLive<Song[]>('songs', async () => {
    const { data } = await sb.from('songs').select('*').order('created_at', { ascending: true });
    const rows = (data || []) as Song[];
    const paths = rows.filter((r) => r.url.startsWith('storage:')).map((r) => r.url.slice(8));
    const need = paths.filter((p) => !urlCache.has(p));
    if (need.length) {
      const { data: signed } = await sb.storage.from('album').createSignedUrls(need, 86400);
      (signed || []).forEach((x) => {
        if (x.path && x.signedUrl) urlCache.set(x.path, x.signedUrl);
      });
    }
    rows.forEach((r) => {
      r.resolvedUrl = r.url.startsWith('storage:') ? urlCache.get(r.url.slice(8)) : r.url;
    });
    return rows;
  }, []);

  const extraTracks = useMemo<ExtraTrack[]>(
    () =>
      songs.map((song) => ({
        id: `db:${song.id}`,
        title: song.title || song.url,
        src: song.resolvedUrl || song.url,
        note: song.note,
        badge: sourceBadge(song.url),
        removable: true,
      })),
    [songs]
  );

  const pl = usePlayer(extraTracks, tab === 'music');

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setS(data.session);
      setReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_e, x) => setS(x));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) {
    return (
      <main
        className="grid min-h-screen place-items-center"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <Loader2 className="animate-spin text-coral" />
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

  const bottomReserveClass = tab !== 'music' ? 'pb-44' : 'pb-28';

  return (
    <>
      <main
        className={`mx-auto min-w-0 overflow-x-clip px-3 sm:px-6 ${
          tab === 'album' ? 'max-w-[1440px]' : 'max-w-2xl'
        }`}
        style={{
          paddingTop: 'max(1.25rem, calc(env(safe-area-inset-top) + 0.5rem))',
          paddingBottom: `calc(${tab !== 'music' ? '11rem' : '7rem'} + env(safe-area-inset-bottom))`,
        }}
      >
        <header className="mb-6 flex items-center justify-between">
          <h1 className="font-hand text-6xl leading-none text-lilac">Мы</h1>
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
              className="relative shrink-0 rounded-full px-3.5 py-2.5 text-sm"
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