import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  Disc3,
  Headphones,
  Heart,
  ListMusic,
  Loader2,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { fetchSettingsLight } from '../shared/settings';
import { coverSrc, PlayerCard, type TrackHeartInfo, usePlayer } from '../extras';
import { PageGuide } from './PageGuide';
import { roomSocket, useLive } from '../shared/hooks';
import { type Playlist, type Song, type SongRatingsMap } from '../shared/types';
import { btn, card, inp, plural } from '../shared/ui';
import { urlCache } from '../shared/utils';
import { compressAudio, extractId3Cover, shrinkImage } from '../shared/audioPrep';
import { isStoredRef, removeMedia, resolveUrls, storedKey, uploadMedia } from '../../lib/mediaStorage';

const SONG_TAGS = ['🔥 В топ', '😭 До мурашек', '💃 На повтор', '🌙 Вайб', '💔 Скучаю'] as const;

const SOD_QUICK_NOTES = [
  'Думаю о тебе ♥',
  'Наш вайб ✨',
  'Послушай прямо сейчас 🎧',
  'На репите 🔁',
] as const;

type NowPlayingPayload = {
  trackId: string;
  by: string;
  updatedAt: string;
};

// Читаем свежее значение из БД прямо перед записью, чтобы не затереть данные партнёра
const readSetting = async (key: string): Promise<string | undefined> => {
  const { data } = await sb.from('settings').select('value').eq('key', key).maybeSingle();
  return data?.value as string | undefined;
};

export function MusicTab({
  me,
  pl,
  songs,
  reloadSongs,
}: {
  me: string;
  pl: ReturnType<typeof usePlayer>;
  songs: Song[];
  reloadSongs: () => void;
}) {
  const [cfg, reloadCfg] = useLive('settings', fetchSettingsLight, {} as Record<string, string>);
  const rm = useReducedMotion();

  const [sub, setSub] = useState<'all' | 'playlists' | 'top'>('all');
  const [adding, setAdding] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [upBusy, setUpBusy] = useState(false);
  const [upMsg, setUpMsg] = useState('');
  const [coverLink, setCoverLink] = useState('');

  const [openPlId, setOpenPlId] = useState<string | null>(null);
  const [editingPl, setEditingPl] = useState<Playlist | null>(null);
  const [plName, setPlName] = useState('');
  const [plCover, setPlCover] = useState('');
  const [plTracks, setPlTracks] = useState<string[]>([]);
  const [trackQuery, setTrackQuery] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});

  const [sodDraft, setSodDraft] = useState<{ trackId: string; title: string } | null>(null);
  const [sodNote, setSodNote] = useState('');
  const [sodBusy, setSodBusy] = useState(false);
  const [npBusy, setNpBusy] = useState(false);

  const [confirmDelPl, setConfirmDelPl] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openedRef = useRef<HTMLDivElement>(null);
  const sodRef = useRef<HTMLDivElement>(null);
  const sodInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  };

  const ratings = useMemo<SongRatingsMap>(() => {
    try {
      const o = JSON.parse(cfg.song_ratings || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch {
      return {};
    }
  }, [cfg.song_ratings]);

  const heartsMap = useMemo<Record<string, TrackHeartInfo>>(() => {
    const out: Record<string, TrackHeartInfo> = {};
    for (const t of pl.tracks) {
      const r = ratings[t.id] || {};
      const mine = (r[me]?.hearts || 0) > 0;
      const partnerEntry = Object.entries(r).find(([uid]) => uid !== me);
      const partner = (partnerEntry?.[1]?.hearts || 0) > 0;
      const total = Object.values(r).reduce((acc, x) => acc + (x.hearts || 0), 0);
      out[t.id] = { mine, partner, total };
    }
    return out;
  }, [pl.tracks, ratings, me]);

  const rateTrack = async (trackId: string, patch: { hearts?: number; tag?: string }) => {
    let fresh: SongRatingsMap = ratings;
    try {
      const raw = await readSetting('song_ratings');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') fresh = parsed;
      }
    } catch {
      /* используем локальное значение */
    }
    const curTrack = fresh[trackId] || {};
    const curMine = curTrack[me] || { hearts: 0 };
    const nextMine = {
      hearts: patch.hearts ?? curMine.hearts,
      tag: patch.tag !== undefined ? (curMine.tag === patch.tag ? undefined : patch.tag) : curMine.tag,
    };
    const next: SongRatingsMap = {
      ...fresh,
      [trackId]: { ...curTrack, [me]: nextMine },
    };
    const { error } = await sb.from('settings').upsert({ key: 'song_ratings', value: JSON.stringify(next) });
    if (error) showToast('Не сохранилось: ' + error.message);
    else {
      await reloadCfg();
      roomSocket.broadcastSync('settings');

      const tr = pl.tracks.find((x) => x.id === trackId);
      const trackTitle = esc(tr?.title || 'трек');
      if (patch.hearts !== undefined && patch.hearts > 0) {
        notifyPartner(me, `💗 <b>Оценил(а) трек:</b> ${trackTitle} (${patch.hearts}/5)`);
      } else if (patch.tag && nextMine.tag) {
        notifyPartner(me, `🏷️ <b>Тег к треку «${trackTitle}»:</b> ${esc(nextMine.tag)}`);
      }
    }
  };

  const toggleQuickHeart = (trackId: string) => {
    const curHearts = ratings[trackId]?.[me]?.hearts || 0;
    rateTrack(trackId, { hearts: curHearts > 0 ? 0 : 5 });
  };

  const nowPlaying = useMemo<NowPlayingPayload | null>(() => {
    try {
      const o = JSON.parse(cfg.now_playing || '');
      if (!o || typeof o.trackId !== 'string' || typeof o.by !== 'string') return null;
      if (o.updatedAt && Date.now() - new Date(o.updatedAt).getTime() > 6 * 3600 * 1000) return null;
      return o;
    } catch {
      return null;
    }
  }, [cfg.now_playing]);

  const partnerLiveTrack = useMemo(() => {
    if (!nowPlaying || nowPlaying.by === me) return null;
    return pl.tracks.find((t) => t.id === nowPlaying.trackId) ?? null;
  }, [nowPlaying, me, pl.tracks]);

  const toggleNowPlaying = async (trackId: string) => {
    if (npBusy) return;
    setNpBusy(true);
    const isAlreadyMine = nowPlaying?.trackId === trackId && nowPlaying?.by === me;
    if (isAlreadyMine) {
      const { error } = await sb.from('settings').delete().eq('key', 'now_playing');
      setNpBusy(false);
      if (error) showToast('Не сохранилось: ' + error.message);
      else {
        await reloadCfg();
        roomSocket.broadcastSync('settings');
        showToast('Статус «Сейчас играет» снят');
      }
      return;
    }
    const payload: NowPlayingPayload = {
      trackId,
      by: me,
      updatedAt: new Date().toISOString(),
    };
    const { error } = await sb.from('settings').upsert({ key: 'now_playing', value: JSON.stringify(payload) });
    setNpBusy(false);
    if (error) showToast('Не сохранилось: ' + error.message);
    else {
      await reloadCfg();
      roomSocket.broadcastSync('settings');
      const tr = pl.tracks.find((x) => x.id === trackId);
      notifyPartner(me, `🎧 <b>Сейчас играет:</b> ${esc(tr?.title || 'трек')}`);
      showToast('Показано на пластинке: «Сейчас играет у меня» 🎧');
    }
  };

  const songOfDay = useMemo<{ trackId: string; note?: string } | null>(() => {
    try {
      const o = JSON.parse(cfg.song_of_day || '');
      return o && typeof o.trackId === 'string' ? o : null;
    } catch {
      return null;
    }
  }, [cfg.song_of_day]);

  const sodTrack = useMemo(
    () => (songOfDay ? pl.tracks.find((t) => t.id === songOfDay.trackId) : undefined),
    [songOfDay, pl.tracks]
  );

  // Трек на виниловой деке: выбранный в плеере -> песня дня -> первый из списка
  const deckTrack = pl.track ?? sodTrack ?? pl.tracks[0];
  const isDeckPlaying = !!(deckTrack && pl.track?.id === deckTrack.id && pl.playing);
  const deckCover = deckTrack ? coverSrc(deckTrack.cover) : undefined;

  const deckCount = pl.queue?.tracks.length ?? pl.tracks.length;

  const toggleDeckPlay = () => {
    if (!deckTrack) return;
    try {
      navigator.vibrate?.(18);
    } catch {}
    if (pl.track?.id === deckTrack.id) {
      pl.toggle();
    } else {
      pl.playById(deckTrack.id);
    }
  };

  const stepDeckTrack = (dir: -1 | 1) => {
    if (!pl.tracks.length) return;
    try {
      navigator.vibrate?.(12);
    } catch {}
    // Если что-то уже играет — переключаем через плеер: он сам учитывает очередь плейлиста
    if (pl.track) {
      if (dir === 1) pl.next();
      else pl.prev();
      return;
    }
    const curId = deckTrack?.id;
    const idx = curId ? pl.tracks.findIndex((t) => t.id === curId) : -1;
    const nextIdx = idx === -1 ? 0 : (idx + dir + pl.tracks.length) % pl.tracks.length;
    pl.playById(pl.tracks[nextIdx].id);
  };

  const playRandomTrack = () => {
    // Внутри плейлиста случайный трек берём из плейлиста и не сбрасываем очередь
    const source = pl.queue?.tracks ?? pl.tracks;
    if (source.length === 0) return;
    const pool = deckTrack && source.length > 1 ? source.filter((t) => t.id !== deckTrack.id) : source;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (!picked) return;
    if (pl.queue) pl.playById(picked.id, pl.queue.tracks.map((t) => t.id), pl.queue.name);
    else pl.playById(picked.id);
    showToast(`🎲 Включили: ${picked.title}`);
  };

  const topTracks = useMemo(() => {
    return pl.tracks
      .map((t) => {
        const rMap = ratings[t.id] || {};
        const entries = Object.values(rMap);
        const totalHearts = entries.reduce((acc, x) => acc + (x.hearts || 0), 0);
        const myHearts = rMap[me]?.hearts || 0;
        const partnerHearts = Object.entries(rMap).find(([uid]) => uid !== me)?.[1]?.hearts || 0;
        return { track: t, totalHearts, myHearts, partnerHearts };
      })
      .filter((x) => x.totalHearts > 0)
      .sort((a, b) => b.totalHearts - a.totalHearts);
  }, [pl.tracks, ratings, me]);

  const openSodPicker = (trackId: string, trackTitle: string) => {
    setSodDraft({ trackId, title: trackTitle });
    setSodNote(songOfDay?.trackId === trackId ? songOfDay.note || '' : '');
    setTimeout(() => {
      sodRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      sodInputRef.current?.focus({ preventScroll: true });
    }, 60);
  };

  const saveSongOfDay = async () => {
    if (!sodDraft || sodBusy) return;
    setSodBusy(true);
    const cleanNote = sodNote.trim();
    const payload = JSON.stringify({ trackId: sodDraft.trackId, note: cleanNote });
    const { error } = await sb.from('settings').upsert({ key: 'song_of_day', value: payload });
    setSodBusy(false);
    if (error) {
      showToast('Не сохранилось: ' + error.message);
      return;
    }
    notifyPartner(
      me,
      cleanNote
        ? `✨ <b>Песня дня:</b> ${esc(sodDraft.title)}\n«${esc(cleanNote)}»`
        : `✨ <b>Новая песня дня:</b> ${esc(sodDraft.title)}`
    );
    setSodDraft(null);
    setSodNote('');
    await reloadCfg();
    roomSocket.broadcastSync('settings');
    showToast('Закреплено на пластинке как песня дня ✨');
  };

  const clearSongOfDay = async () => {
    if (sodBusy) return;
    setSodBusy(true);
    const { error } = await sb.from('settings').delete().eq('key', 'song_of_day');
    setSodBusy(false);
    if (error) {
      showToast('Не сохранилось: ' + error.message);
      return;
    }
    setSodDraft(null);
    setSodNote('');
    await reloadCfg();
    roomSocket.broadcastSync('settings');
    showToast('Песня дня откреплена');
  };

  const playlists = useMemo<Playlist[]>(() => {
    try {
      const arr = JSON.parse(cfg.playlists || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }, [cfg.playlists]);

  const trackIds = useMemo(() => new Set(pl.tracks.map((t) => t.id)), [pl.tracks]);
  const validCount = (p: Playlist) => p.tracks.filter((id) => trackIds.has(id)).length;

  useEffect(() => {
    let cancelled = false;

    const refs = playlists.map((p) => p.cover).concat(plCover).filter((c): c is string => !!c && isStoredRef(c));
    const unique = Array.from(new Set(refs));

    const syncMap = () => {
      const next: Record<string, string> = {};
      unique.forEach((raw) => {
        const u = urlCache.get(storedKey(raw));
        if (u) next[raw] = u;
      });
      setCoverUrls(next);
    };

    const need = unique.map(storedKey).filter((k) => !urlCache.has(k));
    if (!need.length) {
      syncMap();
      return undefined;
    }

    resolveUrls(need)
      .catch(() => {})
      .then(() => {
        if (!cancelled) syncMap();
      });

    return () => {
      cancelled = true;
    };
  }, [playlists, plCover]);

  const resolveCover = (raw?: string) => {
    if (!raw) return undefined;
    if (isStoredRef(raw)) return coverUrls[raw];
    return coverSrc(raw);
  };

  const toggleOpenPlaylist = (id: string) => {
    setConfirmDelPl(null);
    setOpenPlId((prev) => {
      const next = prev === id ? null : id;
      if (next) {
        requestAnimationFrame(() => {
          openedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      return next;
    });
  };

  // Принимает функцию-апдейтер: применяет её к свежему значению из БД
  const savePlaylists = async (update: (cur: Playlist[]) => Playlist[]): Promise<boolean> => {
    let cur = playlists;
    try {
      const raw = await readSetting('playlists');
      if (raw) {
        const a = JSON.parse(raw);
        if (Array.isArray(a)) cur = a;
      }
    } catch {
      /* используем локальное значение */
    }
    const { error } = await sb.from('settings').upsert({ key: 'playlists', value: JSON.stringify(update(cur)) });
    if (error) {
      showToast('Не сохранилось: ' + error.message);
      return false;
    }
    await reloadCfg();
    roomSocket.broadcastSync('settings');
    return true;
  };

  const add = async () => {
    const cleanUrl = url.trim();
    if (!cleanUrl || addBusy) return;
    setAddBusy(true);
    const cleanTitle = title.trim();
    const { error } = await insertSong({
      url: cleanUrl,
      title: cleanTitle || null,
      note: note.trim() || null,
      cover: coverLink.trim() || null,
    });
    setAddBusy(false);
    if (error) {
      showToast('Не добавилось: ' + error.message);
      return;
    }
    notifyPartner(me, `🎵 <b>Новый трек в списке:</b> ${esc(cleanTitle || cleanUrl)}`);
    setUrl('');
    setTitle('');
    setNote('');
    setCoverLink('');
    setAdding(false);
    reloadSongs();
    roomSocket.broadcastSync('songs');
  };

  // Если в таблице songs ещё нет колонки cover — добавляем трек без обложки, а не падаем
  const insertSong = async (row: Record<string, unknown>) => {
    let res = await sb.from('songs').insert(row);
    let droppedCover = false;
    if (res.error && 'cover' in row && /cover/i.test(res.error.message)) {
      const { cover: _drop, ...rest } = row;
      res = await sb.from('songs').insert(rest);
      droppedCover = !res.error;
      if (droppedCover) showToast('Добавил без обложки: в таблице songs нет колонки cover');
    }
    return { error: res.error, droppedCover };
  };

  const uploadAudio = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (f.size > 80 * 1024 * 1024) {
      showToast('Файл больше 80 МБ — лучше добавить ссылкой');
      return;
    }
    setUpBusy(true);

    // 1) Обложка из тегов файла (если есть) → маленький JPEG ~20 КБ
    let coverBlob: Blob | null = null;
    try {
      setUpMsg('Ищу обложку…');
      const raw = await extractId3Cover(f);
      if (raw) coverBlob = await shrinkImage(raw);
    } catch {
      coverBlob = null;
    }

    // 2) Сжимаем звук до ~96 кбит/с (≈ в 2–3 раза легче). Не получилось — грузим как есть
    setUpMsg('Сжимаю…');
    const prepared = await compressAudio(f, (p) => setUpMsg(`Сжимаю ${Math.round(p * 100)}%`));

    // 3) Загружаем
    setUpMsg('Загружаю…');
    const id = crypto.randomUUID();
    let path: string;
    let coverPath = '';
    try {
      path = await uploadMedia(`${me}/audio/${id}.${prepared.ext}`, prepared.blob, prepared.compressed ? 'audio/mpeg' : f.type || 'audio/mpeg');
      if (coverBlob) {
        try {
          coverPath = await uploadMedia(`${me}/covers/${id}.jpg`, coverBlob, 'image/jpeg');
        } catch {
          coverPath = '';
        }
      } else if (coverLink.trim()) {
        coverPath = coverLink.trim();
      }
    } catch (e: any) {
      showToast('Не загрузилось: ' + (e?.message || e));
      setUpBusy(false);
      setUpMsg('');
      return;
    }
    const cleanName = f.name.replace(/\.[^.]+$/, '');
    const trackLabel = title.trim() || cleanName;
    const ins = await insertSong({
      url: path,
      title: trackLabel,
      note: note.trim() || null,
      cover: coverPath || null,
    });
    if (ins.error || ins.droppedCover) {
      if (isStoredRef(coverPath)) void removeMedia([storedKey(coverPath)]);
    }
    if (ins.error) {
      await removeMedia([path]);
      showToast('Не добавилось: ' + ins.error.message);
      setUpBusy(false);
      setUpMsg('');
      return;
    }
    notifyPartner(me, `🎧 <b>Загружен новый аудиофайл:</b> ${esc(trackLabel)}`);
    setUrl('');
    setTitle('');
    setNote('');
    setCoverLink('');
    setUpBusy(false);
    setUpMsg('');
    setAdding(false);
    reloadSongs();
    roomSocket.broadcastSync('songs');
  };

  const uploadPlaylistCover = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setCoverBusy(true);
    try {
      const blob = await shrinkImage(f, 400, 0.72);
      const stored = await uploadMedia(`${me}/covers/${crypto.randomUUID()}.jpg`, blob, 'image/jpeg');
      const savedElsewhere = playlists.some((x) => x.cover === plCover);
      if (isStoredRef(plCover) && !savedElsewhere) {
        void removeMedia([storedKey(plCover)]);
      }
      await resolveUrls([stored]).catch(() => {});
      setPlCover(stored);
    } catch {
      showToast('Не удалось обработать обложку');
    }
    setCoverBusy(false);
  };

  const removeById = async (trackId: string) => {
    if (!trackId.startsWith('db:')) return;
    const dbId = trackId.slice(3);
    const s = songs.find((x) => x.id === dbId);
    if (!s) return;
    if (pl.track?.id === trackId) pl.clear();

    const { error } = await sb.from('songs').delete().eq('id', dbId);
    if (error) {
      showToast('Не удалилось: ' + error.message);
      return;
    }
    if (isStoredRef(s.url)) void removeMedia([storedKey(s.url)]);
    if (isStoredRef(s.cover)) void removeMedia([storedKey(s.cover as string)]);

    if (playlists.some((p) => p.tracks.includes(trackId))) {
      await savePlaylists((cur) => cur.map((p) => ({ ...p, tracks: p.tracks.filter((x) => x !== trackId) })));
    }
    if (songOfDay?.trackId === trackId) await sb.from('settings').delete().eq('key', 'song_of_day');
    if (nowPlaying?.trackId === trackId) await sb.from('settings').delete().eq('key', 'now_playing');

    reloadSongs();
    reloadCfg();
    roomSocket.broadcastSync('songs');
    roomSocket.broadcastSync('settings');
  };

  const startNewPlaylist = () => {
    setEditingPl({ id: crypto.randomUUID(), name: '', tracks: [], cover: '' });
    setPlName('');
    setPlCover('');
    setPlTracks([]);
    setTrackQuery('');
    setConfirmDelPl(null);
  };

  const startEditPlaylist = (p: Playlist) => {
    setEditingPl(p);
    setPlName(p.name);
    setPlCover(p.cover || '');
    setPlTracks(p.tracks);
    setTrackQuery('');
    setConfirmDelPl(null);
  };

  const toggleTrack = (uid: string) => {
    setPlTracks((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const commitPlaylist = async () => {
    if (!editingPl) return;
    const name = plName.trim() || 'Наш плейлист';
    const tracks = plTracks.filter((id) => trackIds.has(id));
    const nextItem: Playlist = {
      id: editingPl.id,
      name,
      tracks,
      cover: plCover.trim() || undefined,
    };
    const ok = await savePlaylists((cur) =>
      cur.some((x) => x.id === nextItem.id) ? cur.map((x) => (x.id === nextItem.id ? nextItem : x)) : [nextItem, ...cur]
    );
    if (!ok) return;

    const oldCover = playlists.find((x) => x.id === editingPl.id)?.cover;
    if (isStoredRef(oldCover) && oldCover !== nextItem.cover) void removeMedia([storedKey(oldCover)]);
    notifyPartner(me, `🎶 <b>Плейлист «${esc(name)}»</b> обновлён (${tracks.length} треков)`);
    setOpenPlId(nextItem.id);
    setEditingPl(null);
  };

  const deletePlaylist = async (p: Playlist) => {
    const ok = await savePlaylists((cur) => cur.filter((x) => x.id !== p.id));
    if (!ok) return;
    if (isStoredRef(p.cover)) void removeMedia([storedKey(p.cover)]);
    if (openPlId === p.id) setOpenPlId(null);
    setConfirmDelPl(null);
  };

  const playPlaylist = (p: Playlist) => {
    const firstValid = p.tracks.find((uid) => trackIds.has(uid));
    if (!firstValid) {
      showToast('В плейлисте пока нет доступных треков');
      return;
    }
    pl.playById(
      firstValid,
      p.tracks.filter((uid) => trackIds.has(uid)),
      p.name
    );
  };

  const openedPlaylist = playlists.find((x) => x.id === openPlId);

  const filteredTracks = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    if (!q) return pl.tracks;
    return pl.tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.note && t.note.toLowerCase().includes(q)) ||
        (t.badge && t.badge.toLowerCase().includes(q))
    );
  }, [pl.tracks, trackQuery]);

  const deckRatings = deckTrack ? ratings[deckTrack.id] || {} : {};
  const myDeckRating = deckRatings[me];
  const partnerDeckRating = Object.entries(deckRatings).find(([uid]) => uid !== me)?.[1];
  const isDeckNowPlaying = !!(deckTrack && nowPlaying?.trackId === deckTrack.id && nowPlaying?.by === me);
  const isDeckSod = !!(deckTrack && songOfDay?.trackId === deckTrack.id);

  /* ───── Компактный виниловый проигрыватель ───── */
  const vinylTurntableHero = (
    <section
      className="relative overflow-hidden rounded-3xl p-3.5 shadow-xl shadow-black/40 ring-1 ring-gold/30 sm:p-4"
      style={{
        background:
          'radial-gradient(125% 110% at 15% 0%, rgba(132, 52, 124, 0.45) 0%, rgba(28, 17, 42, 0.96) 55%, #120B1D 100%)',
      }}
    >
      {/* Амбиент-подсветка под пластинкой */}
      <div
        aria-hidden
        className={`pointer-events-none absolute -left-6 top-2 h-36 w-36 rounded-full blur-2xl transition-opacity duration-700 ${
          isDeckPlaying ? 'opacity-85' : 'opacity-25'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(255,115,150,0.5) 0%, rgba(255,209,102,0.28) 45%, transparent 72%)',
        }}
      />

      {/* Верхняя шильда деки */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 rounded-full transition ${
              isDeckPlaying
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : 'bg-gold/55 shadow-[0_0_5px_rgba(255,209,102,0.5)]'
            }`}
          />
          <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-gold/80">
            33⅓ RPM · OUR VINYL
          </span>
        </div>

        <div className="flex items-center gap-1">
          {isDeckSod && (
            <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-semibold text-gold ring-1 ring-gold/35">
              ✨ Песня дня
            </span>
          )}
          {isDeckNowPlaying && (
            <span className="rounded-full bg-coral/20 px-2 py-0.5 text-[10px] font-semibold text-coral ring-1 ring-coral/35">
              🎧 В эфире
            </span>
          )}
        </div>
      </div>

      {/* Горизонтальная сцена: слева конверт + пластинка + тонарм, справа инфо + транспорт */}
      <div className="relative z-10 mt-2.5 flex items-center gap-3.5 sm:gap-5">
        <div className="relative flex h-24 w-[9.6rem] shrink-0 select-none items-center sm:h-28 sm:w-[11rem]">
          {/* Квадратный конверт */}
          <div
            onClick={toggleDeckPlay}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggleDeckPlay()}
            aria-label={isDeckPlaying ? 'Пауза' : 'Включить пластинку'}
            className="relative z-20 h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-plum shadow-[6px_8px_18px_rgba(0,0,0,0.7)] ring-1 ring-white/20 outline-none transition-transform active:scale-95 sm:h-28 sm:w-28"
          >
            {deckCover ? (
              <img src={deckCover} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center bg-gradient-to-br from-[#5B2A63] via-[#2F1B44] to-[#1A1028] p-2 text-center">
                <Disc3 size={24} className="text-gold/80" />
                <span className="font-hand text-sm leading-none text-lilac/85">Пластинка</span>
              </div>
            )}

            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/55 via-white/10 to-transparent"
            />
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1 py-0.2 text-[8px] font-bold tracking-wider text-gold/90">
              SIDE A
            </span>
          </div>

          {/* Выезжающая виниловая пластинка */}
          <motion.div
            animate={{ x: isDeckPlaying ? 10 : 0 }}
            transition={{ type: 'spring', stiffness: 180, damping: 20 }}
            className="relative z-10 -ml-12 h-24 w-24 shrink-0 sm:-ml-14 sm:h-28 sm:w-28"
          >
            <div
              aria-hidden
              className="absolute -inset-1 rounded-full border border-dashed border-gold/25 bg-black/55"
            />

            <button
              type="button"
              onClick={toggleDeckPlay}
              disabled={!deckTrack}
              aria-label={isDeckPlaying ? 'Поставить на паузу' : 'Крутить пластинку'}
              style={{
                animationPlayState: isDeckPlaying && !rm ? 'running' : 'paused',
                background: `
                  conic-gradient(
                    from 25deg,
                    transparent 0deg,
                    rgba(255, 255, 255, 0.22) 18deg,
                    rgba(255, 115, 150, 0.16) 32deg,
                    transparent 52deg,
                    transparent 180deg,
                    rgba(255, 209, 102, 0.18) 198deg,
                    rgba(255, 255, 255, 0.2) 212deg,
                    transparent 234deg
                  ),
                  repeating-radial-gradient(
                    circle at center,
                    #0C0B10 0px,
                    #0C0B10 1.5px,
                    #242030 2.5px,
                    #121019 3.5px
                  )
                `,
              }}
              className="relative grid h-full w-full animate-[spin_6.5s_linear_infinite] place-items-center rounded-full shadow-[0_8px_20px_rgba(0,0,0,0.75)] ring-1 ring-white/20 outline-none transition-transform active:scale-95 disabled:cursor-default"
            >
              {/* Центральная этикетка */}
              <div className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-plum ring-1 ring-gold/85 sm:h-11 sm:w-11">
                {deckCover ? (
                  <img src={deckCover} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center bg-gradient-to-br from-coral/45 to-plum">
                    <Disc3 size={16} className="text-gold" />
                  </div>
                )}
                <span className="absolute h-2 w-2 rounded-full bg-[#120B1D] ring-1 ring-gold" />
              </div>
            </button>
          </motion.div>

          {/* Компактный S-тонарм со светящейся иглой на дорожке */}
          <div aria-hidden className="pointer-events-none absolute -top-1 right-0 z-30">
            <div className="relative grid h-5 w-5 place-items-center rounded-full bg-gradient-to-br from-amber-200 via-gold to-amber-800 shadow-md ring-1 ring-black/70">
              <div className="h-2 w-2 rounded-full bg-[#160E23]" />
            </div>

            <motion.div
              animate={{ rotate: isDeckPlaying ? 18 : 2 }}
              transition={{ type: 'spring', stiffness: 170, damping: 19 }}
              style={{ transformOrigin: '50% 2px' }}
              className="mx-auto -mt-1 flex flex-col items-center"
            >
              <div className="-mt-2 h-1.5 w-2.5 rounded-xs bg-zinc-400 ring-1 ring-black/50" />
              <div className="mt-0.5 h-11 w-1 rounded-full bg-gradient-to-b from-zinc-100 via-zinc-300 to-zinc-500 shadow" />
              <div className="-mt-0.5 flex rotate-12 flex-col items-center">
                <div className="h-2.5 w-2 rounded-xs bg-zinc-800 ring-1 ring-gold/70" />
                <div
                  className={`h-1 w-1 rounded-full transition ${
                    isDeckPlaying
                      ? 'bg-coral shadow-[0_0_8px_#ff7396,0_0_14px_#ff7396]'
                      : 'bg-zinc-500'
                  }`}
                />
              </div>
            </motion.div>
          </div>
        </div>

        {/* Правая колонка: название и транспортные кнопки */}
        <div className="min-w-0 flex-1">
          {deckTrack ? (
            <>
              <p className="line-clamp-2 text-sm font-extrabold leading-tight text-lilac sm:text-base">
                {deckTrack.title}
              </p>

              <p className="mt-0.5 truncate text-[11px] text-lilac/60">
                {isDeckSod && songOfDay?.note
                  ? `«${songOfDay.note}»`
                  : deckTrack.note || deckTrack.badge || 'В нашей фонотеке'}
              </p>

              <div className="mt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepDeckTrack(-1)}
                  disabled={deckCount < 2}
                  aria-label="Предыдущий трек"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/8 text-lilac ring-1 ring-white/15 outline-none transition hover:bg-white/15 active:scale-90 disabled:opacity-35"
                >
                  <SkipBack size={13} />
                </button>

                <button
                  type="button"
                  onClick={toggleDeckPlay}
                  className="flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-r from-coral to-[#FF8EA8] px-3.5 text-xs font-bold text-ink shadow-md shadow-coral/20 outline-none transition active:scale-95"
                >
                  {isDeckPlaying ? (
                    <>
                      <Pause size={13} className="fill-ink" />
                      <span>Пауза</span>
                    </>
                  ) : (
                    <>
                      <Play size={13} className="fill-ink" />
                      <span>Крутить</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => stepDeckTrack(1)}
                  disabled={deckCount < 2}
                  aria-label="Следующий трек"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/8 text-lilac ring-1 ring-white/15 outline-none transition hover:bg-white/15 active:scale-90 disabled:opacity-35"
                >
                  <SkipForward size={13} />
                </button>

                <button
                  type="button"
                  onClick={playRandomTrack}
                  disabled={deckCount < 2}
                  title="Случайная пластинка"
                  aria-label="Случайная пластинка"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/8 text-gold ring-1 ring-white/15 outline-none transition hover:bg-white/15 active:scale-90 disabled:opacity-35"
                >
                  <Shuffle size={12} />
                </button>
              </div>
            </>
          ) : (
            <div>
              <p className="font-hand text-2xl leading-none text-gold">Фонотека пуста</p>
              <p className="mt-1 text-[11px] leading-snug text-lilac/65">
                Добавь первый трек сверху, и пластинка оживёт ✨
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Нижний компактный блок: статусы, сердечки и лента тегов */}
      {deckTrack && (
        <div className="relative z-10 mt-3 grid gap-2 border-t border-white/10 pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Сердечки */}
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => {
                const active = (myDeckRating?.hearts || 0) >= n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => rateTrack(deckTrack.id, { hearts: n })}
                    className="p-0.5 outline-none transition active:scale-125"
                  >
                    <Heart size={15} className={active ? 'fill-coral text-coral' : 'text-lilac/35'} />
                  </button>
                );
              })}
              {partnerDeckRating && (
                <span className="ml-1.5 rounded-full bg-black/45 px-2 py-0.2 text-[10px] text-coral ring-1 ring-white/10">
                  ♥ {partnerDeckRating.hearts}/5
                </span>
              )}
            </div>

            {/* Компактные тумблеры эфира и песни дня */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={npBusy}
                onClick={() => toggleNowPlaying(deckTrack.id)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold outline-none transition active:scale-95 ${
                  isDeckNowPlaying
                    ? 'bg-coral text-ink shadow-sm'
                    : 'bg-black/40 text-coral ring-1 ring-coral/40 hover:ring-coral'
                }`}
              >
                <Headphones size={11} />
                <span>{isDeckNowPlaying ? 'В эфире ✓' : 'В эфир'}</span>
              </button>

              <button
                type="button"
                onClick={() => openSodPicker(deckTrack.id, deckTrack.title)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold outline-none transition active:scale-95 ${
                  isDeckSod
                    ? 'bg-gold text-ink shadow-sm'
                    : 'bg-black/40 text-gold ring-1 ring-gold/40 hover:ring-gold'
                }`}
              >
                <Sparkles size={11} />
                <span>{isDeckSod ? 'Песня дня ✓' : 'Песней дня'}</span>
              </button>
            </div>
          </div>

          {/* Теги в одну компактную прокручиваемую строку */}
          <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SONG_TAGS.map((tg) => (
              <button
                key={tg}
                type="button"
                onClick={() => rateTrack(deckTrack.id, { tag: tg })}
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] outline-none transition ${
                  myDeckRating?.tag === tg
                    ? 'bg-coral font-semibold text-ink'
                    : 'bg-black/40 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
                }`}
              >
                {tg}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );

  const playlistsBlock = (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 pt-1"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="font-hand text-3xl text-lilac/85">Плейлисты</h2>
          {playlists.length > 0 && (
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs tabular-nums text-lilac/70">
              {playlists.length}
            </span>
          )}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={startNewPlaylist}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-xs font-semibold text-ink shadow-md shadow-gold/15 outline-none transition"
        >
          <Plus size={15} />
          <span>Новый плейлист</span>
        </motion.button>
      </div>

      <AnimatePresence>
        {editingPl && (
          <motion.div
            key="playlist-editor"
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.985 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={card + ' grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 ring-1 ring-gold/35'}
          >
            <div className="flex items-center justify-between">
              <span className="font-hand text-3xl text-gold">
                {playlists.some((x) => x.id === editingPl.id) ? 'Настроить плейлист' : 'Новый плейлист'}
              </span>
              <button
                type="button"
                onClick={() => setEditingPl(null)}
                className="rounded-full p-1 text-lilac/60 outline-none hover:text-lilac"
              >
                <X size={18} />
              </button>
            </div>

            <input
              className={inp}
              placeholder="Название (например: Вечер вдвоём)"
              value={plName}
              onChange={(e) => setPlName(e.target.value)}
            />

            <div className="flex items-center gap-3 rounded-2xl bg-ink/45 p-3 ring-1 ring-white/10">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-plum ring-1 ring-white/15">
                {resolveCover(plCover) ? (
                  <img src={resolveCover(plCover)} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ListMusic size={24} className="text-gold/70" />
                )}
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2">
                <div className="flex flex-wrap gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-plum px-3 py-1.5 text-xs font-medium text-lilac ring-1 ring-white/15 transition hover:ring-coral">
                    {coverBusy ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}
                    <span>{coverBusy ? 'Сжимаю…' : 'Загрузить фото'}</span>
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      hidden
                      disabled={coverBusy}
                      onChange={(e) => {
                        uploadPlaylistCover(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {plCover && (
                    <button
                      type="button"
                      onClick={() => setPlCover('')}
                      className="rounded-xl px-2.5 py-1.5 text-xs text-coral ring-1 ring-white/15 outline-none hover:bg-coral/10"
                    >
                      Убрать
                    </button>
                  )}
                </div>
                <input
                  className={inp + ' !rounded-xl !px-3 !py-1.5 text-xs'}
                  placeholder="Или ссылка на картинку (https://...)"
                  value={isStoredRef(plCover) ? '' : plCover}
                  onChange={(e) => setPlCover(e.target.value)}
                />
              </div>
            </div>

            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-lilac/75">
                  Треки в плейлисте:{' '}
                  <strong className="text-gold">{plTracks.filter((id) => trackIds.has(id)).length}</strong>
                </span>
                {pl.tracks.length > 6 && (
                  <input
                    className="w-full rounded-full bg-ink/60 px-3 py-1 text-xs text-lilac ring-1 ring-white/15 outline-none placeholder:text-lilac/40 focus:ring-coral sm:w-44"
                    placeholder="Поиск трека…"
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                  />
                )}
              </div>

              <div className="grid max-h-64 grid-cols-[minmax(0,1fr)] gap-1.5 overflow-y-auto pr-1">
                {filteredTracks.map((item) => {
                  const checked = plTracks.includes(item.id);
                  const src = coverSrc(item.cover);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleTrack(item.id)}
                      className={`flex items-center gap-3 rounded-2xl p-2 text-left outline-none transition ${
                        checked ? 'bg-coral/20 ring-1 ring-coral' : 'bg-ink/40 hover:bg-ink/65'
                      }`}
                    >
                      <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-plum">
                        {src ? (
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Music size={15} className="text-gold" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-lilac">{item.title}</p>
                        <p className="truncate text-xs text-lilac/50">{item.note || item.badge || 'В списке'}</p>
                      </div>
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full transition ${
                          checked ? 'bg-coral text-ink' : 'ring-1 ring-white/25'
                        }`}
                      >
                        {checked && <Check size={14} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button className={btn} onClick={commitPlaylist} disabled={coverBusy}>
              Сохранить плейлист
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {openedPlaylist && !editingPl && (
          <motion.div
            ref={openedRef}
            key={openedPlaylist.id}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.9 }}
            className={card + ' grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 ring-1 ring-gold/30 shadow-xl shadow-black/30'}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                {resolveCover(openedPlaylist.cover) ? (
                  <motion.img
                    initial={{ scale: 0.9, opacity: 0.6 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    src={resolveCover(openedPlaylist.cover)}
                    alt={openedPlaylist.name}
                    className="h-16 w-16 shrink-0 rounded-2xl object-cover shadow-md ring-1 ring-white/15"
                  />
                ) : (
                  <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-ink/60 text-gold ring-1 ring-white/10">
                    <ListMusic size={26} />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="truncate font-hand text-3xl text-gold sm:text-4xl">{openedPlaylist.name}</h3>
                  <p className="text-xs text-lilac/60">
                    {validCount(openedPlaylist)} {plural(validCount(openedPlaylist), ['трек', 'трека', 'треков'])}
                  </p>
                  {validCount(openedPlaylist) > 0 && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => playPlaylist(openedPlaylist)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-coral px-3.5 py-1 text-xs font-semibold text-ink outline-none transition"
                    >
                      <Play size={12} className="fill-ink" />
                      <span>Включить</span>
                    </motion.button>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-start">
                <button
                  type="button"
                  onClick={() => startEditPlaylist(openedPlaylist)}
                  className="rounded-full p-2 text-lilac/80 ring-1 ring-white/15 outline-none transition hover:bg-white/5 hover:text-lilac"
                  title="Редактировать"
                >
                  <Pencil size={15} />
                </button>
                {confirmDelPl === openedPlaylist.id ? (
                  <div className="flex items-center gap-1 rounded-full bg-ink/80 px-2 py-1 ring-1 ring-coral/50">
                    <button
                      type="button"
                      onClick={() => deletePlaylist(openedPlaylist)}
                      className="px-1.5 text-xs font-semibold text-coral outline-none"
                    >
                      Удалить
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelPl(null)}
                      className="px-1 text-xs text-lilac/60 outline-none"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelPl(openedPlaylist.id)}
                    className="rounded-full p-2 text-coral/85 ring-1 ring-white/15 outline-none transition hover:bg-coral/10"
                    title="Удалить плейлист"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpenPlId(null);
                    setConfirmDelPl(null);
                  }}
                  className="rounded-full p-2 text-lilac/60 ring-1 ring-white/15 outline-none transition hover:bg-white/5 hover:text-lilac"
                  aria-label="Свернуть"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {validCount(openedPlaylist) === 0 ? (
              <p className="py-4 text-center text-sm text-lilac/60">
                Плейлист пуст — нажми на карандаш, чтобы выбрать треки.
              </p>
            ) : (
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
                {openedPlaylist.tracks.map((uid, idx) => {
                  const info = pl.tracks.find((c) => c.id === uid);
                  if (!info) return null;
                  const src = coverSrc(info.cover);
                  const isCurrent = pl.track?.id === uid;
                  const isSod = songOfDay?.trackId === uid;
                  return (
                    <motion.button
                      key={uid}
                      type="button"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.24), ease: 'easeOut' }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() =>
                        pl.playById(
                          uid,
                          openedPlaylist.tracks.filter((x) => trackIds.has(x)),
                          openedPlaylist.name
                        )
                      }
                      className={`group flex min-w-0 items-center gap-3 rounded-2xl p-2.5 text-left outline-none transition ${
                        isCurrent ? 'bg-coral/20 ring-1 ring-coral/60' : 'bg-ink/45 hover:bg-ink/75'
                      }`}
                    >
                      <span className="w-4 shrink-0 text-center text-xs tabular-nums text-lilac/45">
                        {isCurrent ? '♪' : idx + 1}
                      </span>
                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-plum">
                        {src ? (
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Disc3 size={17} className="text-gold" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm font-semibold ${isCurrent ? 'text-gold' : 'text-lilac'}`}>
                          {info.title}
                        </p>
                        <p className="truncate text-xs text-lilac/55">{info.note || info.badge || 'В списке'}</p>
                      </div>
                      <span
                        role="button"
                        tabIndex={0}
                        title="Поставить песней дня"
                        onClick={(e) => {
                          e.stopPropagation();
                          openSodPicker(uid, info.title);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                            openSodPicker(uid, info.title);
                          }
                        }}
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${
                          isSod
                            ? 'bg-gold/25 text-gold ring-1 ring-gold'
                            : 'bg-white/5 text-lilac/55 hover:bg-gold/20 hover:text-gold'
                        }`}
                      >
                        <Sparkles size={14} />
                      </span>
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${
                          isCurrent
                            ? 'bg-gold text-ink'
                            : 'bg-coral/90 text-ink opacity-85 group-hover:scale-105 group-hover:opacity-100'
                        }`}
                      >
                        <Play size={13} className="fill-ink" />
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Карточки плейлистов как виниловые конверты с выглядывающей пластинкой */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {playlists.map((p, idx) => {
          const customImg = resolveCover(p.cover);
          const thumbs = p.tracks
            .map((uid) => pl.tracks.find((c) => c.id === uid)?.cover)
            .filter(Boolean)
            .slice(0, 4) as string[];
          const isSelected = openPlId === p.id;
          const isPlayingThisPl = !!(pl.playing && pl.track && p.tracks.includes(pl.track.id));
          const count = validCount(p);

          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.2) }}
              whileTap={{ scale: 0.98 }}
              onClick={() => toggleOpenPlaylist(p.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggleOpenPlaylist(p.id)}
              className={`group relative min-w-0 cursor-pointer rounded-3xl bg-plum/70 p-3 text-left ring-1 outline-none transition duration-200 hover:bg-plum/90 ${
                isSelected || isPlayingThisPl ? 'ring-2 ring-gold shadow-lg shadow-gold/10' : 'ring-white/10'
              }`}
            >
              {/* Конверт + выглядывающий винил */}
              <div className="relative pr-4">
                <div
                  aria-hidden
                  style={{
                    animationPlayState: isPlayingThisPl && !rm ? 'running' : 'paused',
                    background: `
                      conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.2) 25deg, transparent 55deg),
                      repeating-radial-gradient(circle at center, #0E0D13 0px, #0E0D13 2px, #262233 3px, #13111B 4px)
                    `,
                  }}
                  className={`pointer-events-none absolute right-0.5 top-1/2 grid aspect-square w-[78%] -translate-y-1/2 animate-[spin_7s_linear_infinite] place-items-center rounded-full shadow-lg ring-1 ring-white/15 transition-transform duration-300 ${
                    isPlayingThisPl || isSelected ? 'translate-x-1' : 'group-hover:translate-x-1'
                  }`}
                >
                  <div className="grid h-1/3 w-1/3 place-items-center rounded-full bg-coral/80 ring-1 ring-gold">
                    <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                  </div>
                </div>

                <div className="relative z-10 aspect-square w-full overflow-hidden rounded-2xl bg-ink/80 shadow-md ring-1 ring-white/15">
                  {customImg ? (
                    <img
                      src={customImg}
                      alt={p.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : thumbs.length === 0 ? (
                    <div className="grid h-full w-full place-items-center bg-gradient-to-br from-plum to-ink text-gold/75">
                      <ListMusic size={32} />
                    </div>
                  ) : (
                    <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-1 p-1">
                      {Array.from({ length: 4 }, (_, i) => {
                        const c = thumbs[i];
                        const src = coverSrc(c);
                        return src ? (
                          <img key={i} src={src} alt="" className="h-full w-full rounded-lg object-cover" />
                        ) : (
                          <div key={i} className="rounded-lg bg-plum/60" />
                        );
                      })}
                    </div>
                  )}

                  {count > 0 && (
                    <button
                      type="button"
                      aria-label={`Включить ${p.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenPlId(p.id);
                        playPlaylist(p);
                      }}
                      className="absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-coral text-ink shadow-lg outline-none transition duration-200 hover:scale-105 sm:translate-y-1 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100"
                    >
                      <Play size={15} className="fill-ink" />
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-2.5 truncate font-hand text-xl text-lilac">{p.name}</p>
              <p className="text-xs text-lilac/55">
                {count} {plural(count, ['трек', 'трека', 'треков'])}
              </p>
            </motion.div>
          );
        })}

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={startNewPlaylist}
          className="flex min-h-[180px] min-w-0 flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-white/20 bg-plum/30 p-4 text-center text-lilac/65 outline-none transition hover:border-gold/60 hover:bg-plum/50 hover:text-gold"
        >
          <span className="grid h-11 w-11 place-items-center rounded-full bg-white/5 ring-1 ring-white/10">
            <Plus size={20} />
          </span>
          <span className="text-xs font-medium">Создать плейлист</span>
        </motion.button>
      </div>
    </motion.section>
  );

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[80] mx-auto max-w-sm rounded-2xl bg-plum px-4 py-2.5 text-center text-xs font-medium text-gold shadow-xl ring-1 ring-gold/30"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <PageGuide page="music" />

      {/* Верхняя панель вкладок + добавить */}
      <div className="flex items-center gap-1.5">
        <div
          role="tablist"
          aria-label="Разделы музыки"
          className="grid min-w-0 flex-1 grid-cols-3 gap-0.5 rounded-2xl bg-ink/75 p-1 ring-1 ring-white/10 backdrop-blur"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sub === 'all'}
            onClick={() => setSub('all')}
            className={`relative flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold outline-none transition sm:text-xs ${
              sub === 'all' ? 'text-ink' : 'text-lilac/65 hover:text-lilac'
            }`}
          >
            {sub === 'all' && (
              <motion.span
                layoutId="musicSubPill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-coral to-[#FF8EA8] shadow-sm"
              />
            )}
            <Music size={12} className="relative z-10 shrink-0" />
            <span className="relative z-10">Все</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sub === 'playlists'}
            onClick={() => setSub('playlists')}
            className={`relative flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold outline-none transition sm:text-xs ${
              sub === 'playlists' ? 'text-ink' : 'text-lilac/65 hover:text-lilac'
            }`}
          >
            {sub === 'playlists' && (
              <motion.span
                layoutId="musicSubPill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-coral to-[#FF8EA8] shadow-sm"
              />
            )}
            <ListMusic size={12} className="relative z-10 shrink-0" />
            <span className="relative z-10">Плейлисты</span>
            {playlists.length > 0 && (
              <span
                className={`relative z-10 rounded-full px-1 py-0.2 text-[9px] font-bold ${
                  sub === 'playlists' ? 'bg-ink/20 text-ink' : 'bg-white/10 text-gold'
                }`}
              >
                {playlists.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sub === 'top'}
            onClick={() => setSub('top')}
            className={`relative flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold outline-none transition sm:text-xs ${
              sub === 'top' ? 'text-ink' : 'text-lilac/65 hover:text-lilac'
            }`}
          >
            {sub === 'top' && (
              <motion.span
                layoutId="musicSubPill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-gold to-[#FFE08A] shadow-sm"
              />
            )}
            <Trophy size={12} className="relative z-10 shrink-0" />
            <span className="relative z-10">Топ</span>
            {topTracks.length > 0 && (
              <span
                className={`relative z-10 rounded-full px-1 py-0.2 text-[9px] font-bold ${
                  sub === 'top' ? 'bg-ink/20 text-ink' : 'bg-white/10 text-gold'
                }`}
              >
                {topTracks.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className={`flex h-9 shrink-0 items-center gap-1 rounded-2xl px-2.5 text-[11px] font-semibold outline-none transition active:scale-95 sm:px-3.5 sm:text-xs ${
            adding ? 'bg-plum text-lilac ring-1 ring-white/20' : 'bg-coral text-ink shadow-md shadow-coral/20'
          }`}
        >
          {adding ? <X size={14} /> : <Plus size={14} />}
          <span>{adding ? 'Закрыть' : 'Добавить'}</span>
        </button>
      </div>

      {/* Живой эфир партнёра */}
      {partnerLiveTrack && (
        <section className="flex items-center justify-between gap-3 rounded-3xl bg-plum/75 px-3.5 py-2.5 ring-1 ring-gold/40 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-ink/70 ring-1 ring-white/15">
              {coverSrc(partnerLiveTrack.cover) ? (
                <img src={coverSrc(partnerLiveTrack.cover)} alt="" className="h-full w-full object-cover" />
              ) : (
                <Disc3 size={18} className="text-gold" />
              )}
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-[10px] font-medium text-gold">
                <Headphones size={11} />
                <span>Сейчас играет у второй половинки ♥</span>
              </p>
              <p className="truncate text-xs font-semibold text-lilac sm:text-sm">{partnerLiveTrack.title}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              pl.track?.id === partnerLiveTrack.id ? pl.toggle() : pl.playById(partnerLiveTrack.id)
            }
            className="flex shrink-0 items-center gap-1 rounded-full bg-coral px-3 py-1.5 text-xs font-semibold text-ink shadow-sm outline-none transition active:scale-95"
          >
            {pl.track?.id === partnerLiveTrack.id && pl.playing ? (
              <>
                <Pause size={12} className="fill-ink" />
                <span>Пауза</span>
              </>
            ) : (
              <>
                <Play size={12} className="fill-ink" />
                <span>Слушать</span>
              </>
            )}
          </button>
        </section>
      )}

      {/* Модалка «Песня дня» с быстрыми подписями */}
      <AnimatePresence>
        {sodDraft && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSodDraft(null)}
            className="fixed inset-0 z-[90] grid place-items-center bg-black/65 p-4 backdrop-blur-xs"
          >
            <motion.div
              ref={sodRef}
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className={card + ' grid w-full max-w-md grid-cols-[minmax(0,1fr)] gap-3.5 ring-1 ring-gold/45'}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-hand text-3xl text-gold">Песня дня</p>
                  <p className="truncate text-xs text-lilac/75">{sodDraft.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSodDraft(null)}
                  className="shrink-0 rounded-full p-1 text-lilac/60 outline-none hover:text-lilac"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SOD_QUICK_NOTES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSodNote(preset)}
                    className={`rounded-full px-2.5 py-1 text-[11px] outline-none transition ${
                      sodNote === preset
                        ? 'bg-coral font-semibold text-ink'
                        : 'bg-ink/60 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <input
                ref={sodInputRef}
                autoFocus
                className={inp + ' text-sm'}
                maxLength={80}
                placeholder="Короткая подпись: почему именно она сегодня? (необязательно)"
                value={sodNote}
                onChange={(e) => setSodNote(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveSongOfDay()}
              />

              <div className="flex items-center gap-2">
                <button type="button" className={btn + ' flex-1'} onClick={saveSongOfDay} disabled={sodBusy}>
                  {sodBusy ? 'Сохраняю…' : 'Закрепить на пластинке'}
                </button>
                {songOfDay?.trackId === sodDraft.trackId && (
                  <button
                    type="button"
                    onClick={clearSongOfDay}
                    disabled={sodBusy}
                    className="rounded-2xl bg-ink/70 px-3.5 py-3 text-xs font-semibold text-coral ring-1 ring-coral/40 outline-none transition hover:bg-coral/15"
                  >
                    Снять
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Форма добавления трека */}
      <AnimatePresence>
        {adding && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className={card + ' grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3'}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-hand text-3xl text-gold">Добавить в общий список</p>
                  <p className="text-xs text-lilac/55">Файлы сжимаются сами, обложка берётся из MP3</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  aria-label="Закрыть"
                  className="shrink-0 rounded-full p-1 text-lilac/60 outline-none hover:text-lilac"
                >
                  <X size={18} />
                </button>
              </div>
              <input
                className={inp}
                placeholder="Ссылка (YouTube, Spotify, Яндекс Музыка...)"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2">
                <input
                  className={inp}
                  placeholder="Название трека"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <input
                  className={inp}
                  placeholder="Заметка (например: наша песня)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <input
                className={inp}
                placeholder="Ссылка на обложку (необязательно)"
                value={coverLink}
                onChange={(e) => setCoverLink(e.target.value)}
              />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button className={btn + ' flex-1'} onClick={add} disabled={!url.trim() || upBusy || addBusy}>
                  {addBusy ? 'Добавляю…' : 'Добавить по ссылке'}
                </button>
                <label
                  title="Загрузить аудиофайл (если нет ссылки)"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-ink/55 px-4 py-3 text-xs font-medium text-lilac/80 ring-1 ring-white/10 transition hover:text-lilac hover:ring-coral/60"
                >
                  {upBusy ? <Loader2 className="animate-spin" size={15} /> : <Upload size={15} />}
                  <span>{upBusy ? upMsg || 'Загружаю…' : 'Файл MP3'}</span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.m4a,.wav,.ogg"
                    hidden
                    disabled={upBusy}
                    onChange={(e) => {
                      uploadAudio(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Компактный виниловый проигрыватель */}
      {vinylTurntableHero}

      <AnimatePresence mode="wait">
        {sub === 'top' ? (
          <motion.div
            key="view-top"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={card + ' grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3'}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-hand text-3xl text-gold">Наш музыкальный топ</h2>
              <span className="shrink-0 text-xs text-lilac/55">по вашим сердечкам</span>
            </div>

            {topTracks.length === 0 ? (
              <p className="py-6 text-center text-sm text-lilac/55">
                Нажмите на сердечко у любого трека во вкладке «Все», чтобы собрать ваш рейтинг 💗
              </p>
            ) : (
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                {topTracks.map(({ track, totalHearts, myHearts, partnerHearts }, idx) => {
                  const rMap = ratings[track.id] || {};
                  const tags = Object.values(rMap).map((x) => x.tag).filter(Boolean);
                  const isCurrent = pl.track?.id === track.id;
                  const src = coverSrc(track.cover);
                  const isSod = songOfDay?.trackId === track.id;
                  const medalCls =
                    idx === 0
                      ? 'bg-gold text-ink shadow-sm shadow-gold/30'
                      : idx === 1
                        ? 'bg-zinc-200 text-ink'
                        : idx === 2
                          ? 'bg-amber-600 text-white'
                          : 'bg-white/10 text-lilac';

                  return (
                    <div
                      key={track.id}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        pl.playById(
                          track.id,
                          topTracks.map((x) => x.track.id),
                          'Наш топ'
                        )
                      }
                      onKeyDown={(e) =>
                        (e.key === 'Enter' || e.key === ' ') &&
                        pl.playById(
                          track.id,
                          topTracks.map((x) => x.track.id),
                          'Наш топ'
                        )
                      }
                      className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-2xl p-2.5 text-left outline-none transition ${
                        isCurrent ? 'bg-coral/20 ring-1 ring-coral' : 'bg-ink/50 hover:bg-ink/80'
                      }`}
                    >
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold ${medalCls}`}
                      >
                        {idx + 1}
                      </span>

                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-plum ring-1 ring-white/10">
                        {src ? (
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Disc3 size={17} className="text-gold" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm font-semibold ${isCurrent ? 'text-gold' : 'text-lilac'}`}>
                          {track.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-lilac/60">
                          <span>
                            ты {myHearts} · партнёр {partnerHearts}
                          </span>
                          {tags.length > 0 && <span className="truncate text-coral">· {tags.join(' · ')}</span>}
                        </div>
                      </div>

                      <button
                        type="button"
                        title="Поставить песней дня"
                        onClick={(e) => {
                          e.stopPropagation();
                          openSodPicker(track.id, track.title);
                        }}
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full outline-none transition ${
                          isSod
                            ? 'bg-gold/25 text-gold ring-1 ring-gold'
                            : 'bg-white/5 text-lilac/55 hover:bg-gold/20 hover:text-gold'
                        }`}
                      >
                        <Sparkles size={14} />
                      </button>

                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-coral/15 px-2.5 py-1 text-xs font-bold text-coral">
                        <Heart size={12} className="fill-coral" />
                        <span>{totalHearts}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : sub === 'all' ? (
          <motion.div
            key="view-all"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
          >
            {/* Общий список треков из PlayerCard без дублирующего верхнего плеера */}
            <div className="min-w-0 [&>div>div:first-child]:hidden">
              <PlayerCard
                pl={pl}
                onRemove={removeById}
                heartsMap={heartsMap}
                onToggleHeart={toggleQuickHeart}
              />
            </div>
            {playlistsBlock}
          </motion.div>
        ) : (
          <motion.div
            key="view-playlists"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
          >
            {playlistsBlock}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}