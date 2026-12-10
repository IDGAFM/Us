import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Check, LayoutGrid, Loader2, Lock, Move, Plus, RotateCcw } from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { fetchSettingsLight } from '../shared/settings';
import { usePlayer } from '../extras';
import { Media } from '../components/Media';
import { roomSocket, useLive } from '../shared/hooks';
import { type Photo, type PhotoReaction, type PhotoReactions, type Song } from '../shared/types';
import { card, inp } from '../shared/ui';
import { prepare, urlCache } from '../shared/utils';
import { PageGuide } from './PageGuide';
import { Book } from './album/Book';
import { PageSurface } from './album/PageSurface';
import { Viewer } from './album/Viewer';
import { Booth } from './album/booth/Booth';
import { type BoothTrack } from './album/booth/StripMetaEditor';
import { deriveKey, makeCheck, newSalt, openFile, sealFile, verify } from './album/vault';
import {
  FRAME_STYLES,
  PAGE_AR,
  buildAlbumItems,
  clamp,
  defaultSlot,
  getPhotoStyle,
  rnd,
  type AddSlot,
  type FrameStyle,
  type LP,
  type Lay,
  type PerPage,
  type SurfaceEntry,
  useMobile,
} from './album/helpers';
import { removeMedia, resolveUrls, uploadMedia } from '../../lib/mediaStorage';

export const chip =
  'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm ring-1 ring-white/15 outline-none transition active:scale-95 disabled:opacity-35';

function parseReactions(raw?: string): PhotoReactions {
  try {
    const o = JSON.parse(raw || '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const res: PhotoReactions = {};
    for (const [uid, val] of Object.entries(o)) {
      if (typeof val === 'string' && val) res[uid] = { emoji: val };
      else if (val && typeof val === 'object' && typeof (val as any).emoji === 'string') {
        res[uid] = {
          emoji: (val as any).emoji,
          note: typeof (val as any).note === 'string' ? (val as any).note : undefined,
          voicePath: typeof (val as any).voicePath === 'string' ? (val as any).voicePath : undefined,
          voiceDur: typeof (val as any).voiceDur === 'number' ? (val as any).voiceDur : undefined,
        };
      }
    }
    return res;
  } catch {
    return {};
  }
}

export function AlbumTab({ me, tracks }: { me: string; tracks?: BoothTrack[] }) {
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const [allPhotos, reload] = useLive<Photo[]>('photos', async () => {
    const { data } = await sb.from('photos').select('*').order('created_at', { ascending: true });
    const rows = (data || []) as Photo[];
    const paths = rows.map((r) => r.path).filter(Boolean);
    if (paths.length) await resolveUrls(paths);
    rows.forEach((r) => {
      r.url = urlCache.get(r.path);
    });
    return rows;
  }, []);
  const [cfg, reloadCfg] = useLive('settings', fetchSettingsLight, {} as Record<string, string>);
  const [songs] = useLive<Song[]>('songs', async () => {
    const { data } = await sb.from('songs').select('*').order('created_at', { ascending: true });
    return (data || []) as Song[];
  }, []);
  const extraTracks = useMemo(
    () =>
      songs.map((s) => ({
        id: 'db:' + s.id,
        title: s.title || s.url,
        src: s.url,
        note: s.note || undefined,
      })),
    [songs]
  );
  const fallbackPl = usePlayer(extraTracks);
  const boothTracks = tracks && tracks.length > 0 ? tracks : fallbackPl.tracks;

  const mobile = useMobile();
  const [book, setBook] = useState(true);
  const [g, setG] = useState(0);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [boothOpen, setBoothOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [perLocal, setPerLocal] = useState<PerPage>(4);
  const [defaultStyle, setDefaultStyle] = useState<FrameStyle>('polaroid');
  const [over, setOver] = useState<Record<string, Lay>>({});
  const overRef = useRef<Record<string, Lay>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [confirmDelPhoto, setConfirmDelPhoto] = useState<Photo | null>(null);

  // ───── скрытый (зашифрованный) режим ─────
  const [vault, setVault] = useState<'off' | 'on'>('off');
  const vaultRef = useRef<'off' | 'on'>('off');
  vaultRef.current = vault;

  const [askPin, setAskPin] = useState(false);
  const [pin, setPin] = useState('');
  const [pinErr, setPinErr] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [vurls, setVurls] = useState<Record<string, string>>({});
  const vurlsRef = useRef<Record<string, string>>({});
  const waiter = useRef<((k: CryptoKey | null) => void) | null>(null);

  const photos = useMemo(
    () =>
      vault === 'on'
        ? allPhotos.filter((p) => cfg['hid:' + p.id] === '1').map((p) => ({ ...p, url: vurls[p.id] }))
        : allPhotos.filter((p) => cfg['hid:' + p.id] !== '1'),
    [allPhotos, cfg, vault, vurls]
  );
  const notify = (t: string) => {
    if (vault !== 'on') notifyPartner(me, t);
  };

  const wipe = () => {
    Object.values(vurlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    vurlsRef.current = {};
    setVurls({});
  };

  // выход из скрытого режима: чистим ключ и расшифрованные blob-ссылки
  const lock = () => {
    wipe();
    setKey(null);
    setVault('off');
    setEditing(false);
    setSel(null);
    setOpen(null);
    setG(0);
  };

  useEffect(() => {
    const onHide = () => {
      if (document.hidden && vaultRef.current === 'on') lock();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && vaultRef.current === 'on') lock();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('keydown', onKey);
      Object.values(vurlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // расшифровка скрытых фото в память (blob: URL), на сервер ничего не уходит
  useEffect(() => {
    if (vault !== 'on' || !key) return;
    let dead = false;
    (async () => {
      for (const p of allPhotos) {
        if (cfg['hid:' + p.id] !== '1' || vurlsRef.current[p.id]) continue;
        try {
          const src = urlCache.get(p.path);
          if (!src) continue;
          const blob = await openFile(key, await (await fetch(src)).arrayBuffer());
          if (dead) return;
          vurlsRef.current[p.id] = URL.createObjectURL(blob);
          setVurls({ ...vurlsRef.current });
        } catch {}
      }
    })();
    return () => {
      dead = true;
    };
  }, [vault, key, allPhotos, cfg]);

  const closePin = () => {
    if (pinBusy) return;
    setAskPin(false);
    setPin('');
    setPinErr('');
    waiter.current?.(null);
    waiter.current = null;
  };

  const submitPin = async () => {
    if (pinBusy) return;
    if (pin.length < 8) {
      setPinErr('Минимум 8 символов');
      return;
    }
    setPinErr('');
    setPinBusy(true);
    try {
      const salt = cfg.vault_salt || newSalt();
      const k = await deriveKey(pin, salt);
      if (!cfg.vault_check) {
        const { error } = await sb.from('settings').upsert([
          { key: 'vault_salt', value: salt },
          { key: 'vault_check', value: await makeCheck(k) },
        ]);
        if (error) {
          setPinErr(error.message);
          return;
        }
        await reloadCfg();
        roomSocket.broadcastSync('settings');
      } else if (!(await verify(k, cfg.vault_check))) {
        setPinErr('Не тот пароль');
        setPin('');
        return;
      }
      setKey(k);
      setAskPin(false);
      setPin('');
      if (waiter.current) {
        waiter.current(k);
        waiter.current = null;
      } else {
        setVault('on');
        setG(0);
      }
    } finally {
      setPinBusy(false);
    }
  };

  const askKey = () =>
    key
      ? Promise.resolve(key)
      : new Promise<CryptoKey | null>((res) => {
          waiter.current = res;
          setAskPin(true);
        });

  // обычное → скрытое: качаем, шифруем, заливаем под новым путём, старый файл удаляем
  // скрытое → обычное: наоборот
  const toggleHide = async (p: Photo) => {
    const k = await askKey();
    if (!k) return;
    const toVault = vault !== 'on';
    setBusy(toVault ? 'Шифрую…' : 'Расшифровываю…');
    try {
      const oldPath = p.path;
      let body: Blob, newPath: string, ct: string;
      if (toVault) {
        const src = urlCache.get(oldPath) || p.url;
        if (!src) throw new Error('нет ссылки на файл');
        const plain = await (await fetch(src)).blob();
        body = await sealFile(k, plain, plain.type || ((p as any).kind === 'video' ? 'video/mp4' : 'image/jpeg'));
        newPath = `vault/${me}/${crypto.randomUUID()}.bin`;
        ct = 'application/octet-stream';
      } else {
        const u = vurlsRef.current[p.id];
        if (!u) throw new Error('ещё не расшифровано');
        body = await (await fetch(u)).blob();
        const ext = body.type.startsWith('video/') ? body.type.split('/')[1] || 'mp4' : 'jpg';
        newPath = `${me}/${crypto.randomUUID()}.${ext}`;
        ct = body.type || 'image/jpeg';
      }
      const stored = await uploadMedia(newPath, body, ct);
      if (toVault) await sb.from('settings').upsert({ key: 'hid:' + p.id, value: '1' });
      const { error } = await sb.from('photos').update({ path: stored }).eq('id', p.id);
      if (error) {
        await removeMedia([stored]);
        throw error;
      }
      if (!toVault) {
        await sb.from('settings').delete().eq('key', 'hid:' + p.id);
        if (vurlsRef.current[p.id]) {
          URL.revokeObjectURL(vurlsRef.current[p.id]);
          delete vurlsRef.current[p.id];
          setVurls({ ...vurlsRef.current });
        }
      }
      await removeMedia([oldPath]);
      showToast(toVault ? 'Перенесено в скрытый альбом 🔒' : 'Возвращено в общий альбом 🔓');
    } catch (e: any) {
      showToast('Не вышло: ' + (e?.message || e));
    }
    setBusy('');
    setSel(null);
    if (vault !== 'on') setKey(null);
    await reload();
    await reloadCfg();
    roomSocket.broadcastSync('photos');
    roomSocket.broadcastSync('settings');
  };
  // ───── конец скрытого режима ─────

  const per: PerPage = cfg.album_per === '6' ? 6 : cfg.album_per === '4' ? 4 : perLocal;
  const choosePer = async (n: PerPage) => {
    setPerLocal(n);
    const { error } = await sb.from('settings').upsert({ key: 'album_per', value: String(n) });
    if (!error) {
      await reloadCfg();
      roomSocket.broadcastSync('settings');
    }
  };

  const reactionsMap = useMemo(() => {
    const map: Record<string, PhotoReactions> = {};
    for (const p of photos) {
      map[p.id] = parseReactions(cfg['react:' + p.id]);
    }
    return map;
  }, [photos, cfg]);

  const laid = buildAlbumItems(photos, cfg, over, per);
  const totalSlots = laid.length + 1;
  const rawPages = Math.max(1, Math.ceil(totalSlots / per));
  const N = Math.max(2, Math.ceil(rawPages / 2) * 2);
  const selP = laid.find((p) => p.id === sel);

  const addEntry: AddSlot = {
    kind: 'add',
    pg: Math.floor(laid.length / per),
    slot: defaultSlot(laid.length % per, per),
  };

  const setLay = (id: string, l: Lay, soft?: boolean) => {
    overRef.current = { ...overRef.current, [id]: l };
    setOver(overRef.current);
    if (soft) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => commit(id), 400);
    }
  };
  const commit = async (id: string) => {
    const l = overRef.current[id];
    if (!l) return;
    const { error } = await sb.from('settings').upsert({ key: 'lay:' + id, value: JSON.stringify(l) });
    if (error) {
      showToast('Не сохранилось: ' + error.message);
      return;
    }
    await reloadCfg();
    roomSocket.broadcastSync('settings');
    if (JSON.stringify(overRef.current[id]) === JSON.stringify(l)) {
      const { [id]: _x, ...rest } = overRef.current;
      overRef.current = rest;
      setOver(rest);
    }
  };
  const patch = (p: LP, d: Partial<Lay>, soft = true) => setLay(p.id, { ...p.lay, ...d }, soft);
  const toFront = (p: LP) => {
    const z = Math.max(0, ...laid.filter((x) => x.pg === p.pg).map((x) => x.lay.z)) + 1;
    patch(p, { z });
  };

  const moveToPage = async (p: LP, dir: -1 | 1) => {
    const targetPg = clamp(p.pg + dir, 0, N - 1);
    if (targetPg === p.pg) return;
    const targetIdx = dir < 0 ? targetPg * per + (per - 1) : Math.min(laid.length - 1, targetPg * per);
    const reordered = [...laid];
    const [moved] = reordered.splice(p.idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const nextOver = { ...overRef.current };
    const rows = reordered.map((item, idx) => {
      const nl: Lay = { ...item.lay, ord: idx };
      nextOver[item.id] = nl;
      return { key: 'lay:' + item.id, value: JSON.stringify(nl) };
    });
    overRef.current = nextOver;
    setOver(nextOver);
    setG(targetPg + 2);
    await sb.from('settings').upsert(rows);
    await reloadCfg();
    roomSocket.broadcastSync('settings');
    overRef.current = {};
    setOver({});
  };

  const resetPageGrid = async (pg: number) => {
    const pageItems = laid.filter((x) => x.pg === pg);
    if (!pageItems.length) return;
    const nextOver = { ...overRef.current };
    const rows = pageItems.map((item, slotIdx) => {
      const slot = defaultSlot(slotIdx, per);
      const nl: Lay = { ...item.lay, ...slot, r: 0, z: slotIdx, ord: item.idx };
      nextOver[item.id] = nl;
      return { key: 'lay:' + item.id, value: JSON.stringify(nl) };
    });
    overRef.current = nextOver;
    setOver(nextOver);
    await sb.from('settings').upsert(rows);
    await reloadCfg();
    roomSocket.broadcastSync('settings');
    overRef.current = {};
    setOver({});
    showToast('Сетка страницы выровнена ✨');
  };

  const startEdit = async () => {
    setEditing(true);
    setBook(true);
    const rows = laid.filter((p) => !cfg['lay:' + p.id]).map((p) => ({ key: 'lay:' + p.id, value: JSON.stringify(p.lay) }));
    if (rows.length) {
      await sb.from('settings').upsert(rows);
      await reloadCfg();
      roomSocket.broadcastSync('settings');
    }
  };
  const stopEdit = () => {
    setEditing(false);
    setSel(null);
  };

  const saveSign = async (i: 0 | 1, v: string) => {
    const { error } = await sb.from('settings').upsert({ key: `sign${i + 1}`, value: v.trim() });
    if (error) showToast('Не сохранилось: ' + error.message);
    await reloadCfg();
    roomSocket.broadcastSync('settings');
  };

  const upload = async (files: ArrayLike<File> | null) => {
    if (!files) return;
    const list = Array.from(files);
    const startIdx = laid.length;
    let nextIdx = startIdx;
    for (let n = 0; n < list.length; n++) {
      const f = list[n];
      const vid = f.type.startsWith('video/');
      if (vid && f.size > 50 * 1024 * 1024) {
        showToast(`«${f.name}» больше 50 МБ — сожми видео и загрузи снова`);
        continue;
      }
      setBusy(`Загружаю ${n + 1} из ${list.length}…`);
      let blob: Blob = f;
      if (!vid) {
        try {
          blob = await prepare(f);
        } catch {
          showToast(`Не удалось обработать «${f.name}»`);
          continue;
        }
      }
      let ar = 4 / 3;
      if (!vid) {
        try {
          const b = await createImageBitmap(blob);
          ar = b.width / b.height;
          b.close();
        } catch {}
      }

      const slot = defaultSlot(nextIdx % per, per);
      const slotAR = (slot.w / slot.h) * PAGE_AR;
      let w = slot.w,
        h = slot.h;
      if (ar > slotAR) {
        h = clamp((w * PAGE_AR) / ar, 12, slot.h);
      } else {
        w = clamp((h * ar) / PAGE_AR, 14, slot.w);
      }
      const x = rnd(slot.x + (slot.w - w) / 2);
      const y = rnd(slot.y + (slot.h - h) / 2);

      const hide = vault === 'on' && !!key;
      const ext = vid ? (f.name.split('.').pop() || 'mp4').toLowerCase() : 'jpg';
      const rawPath = hide ? `vault/${me}/${crypto.randomUUID()}.bin` : `${me}/${crypto.randomUUID()}.${ext}`;
      const body = hide ? await sealFile(key!, blob, vid ? f.type || 'video/mp4' : 'image/jpeg') : blob;
      let path: string;
      try {
        path = await uploadMedia(rawPath, body, hide ? 'application/octet-stream' : vid ? f.type || 'video/mp4' : 'image/jpeg');
      } catch (e: any) {
        showToast('Не загрузилось: ' + (e?.message || e));
        continue;
      }
      const id = crypto.randomUUID();
      const lay: Lay = {
        x,
        y,
        w: rnd(w),
        h: rnd(h),
        r: defaultStyle === 'clean' ? 0 : [-2.5, 2, -1.5, 2.5, -2, 1.5][nextIdx % 6],
        z: nextIdx % per,
        f: defaultStyle === 'clean' ? 0 : 1,
        style: defaultStyle,
        ord: nextIdx,
      };
      nextIdx++;
      await sb.from('settings').upsert({ key: 'lay:' + id, value: JSON.stringify(lay) });
      if (hide) await sb.from('settings').upsert({ key: 'hid:' + id, value: '1' });
      const ins = await sb.from('photos').insert({ id, path, kind: vid ? 'video' : 'image' });
      if (ins.error) {
        await removeMedia([path]);
        await sb.from('settings').delete().in('key', ['lay:' + id, 'hid:' + id]);
        showToast('Не сохранилось: ' + ins.error.message);
        nextIdx--;
        continue;
      }
    }
    setBusy('');
    await reload();
    await reloadCfg();
    roomSocket.broadcastSync('photos');
    roomSocket.broadcastSync('settings');

    const addedCount = nextIdx - startIdx;
    if (addedCount > 0) {
      notify(
        addedCount === 1
          ? '📸 <b>В альбоме новое фото/видео!</b>'
          : `📸 <b>В альбом добавлено медиа: ${addedCount} шт.</b>`
      );
      showToast(addedCount === 1 ? 'Добавлено в альбом 📸' : `Добавлено: ${addedCount} шт. 📸`);

      const newTotalSlots = nextIdx + 1;
      const newRawPages = Math.max(1, Math.ceil(newTotalSlots / per));
      const newN = Math.max(2, Math.ceil(newRawPages / 2) * 2);
      if (g < 2 || g > newN + 1) {
        setG(Math.floor(Math.max(0, nextIdx - 1) / per) + 2);
      }
    }
  };

  const executeRemove = async (p: Photo) => {
    setConfirmDelPhoto(null);
    const voicePaths = Object.values(reactionsMap[p.id] || {})
      .map((r) => r.voicePath)
      .filter((x): x is string => Boolean(x));
    await removeMedia([p.path, ...voicePaths]);
    await sb.from('photos').delete().eq('id', p.id);
    await sb.from('settings').delete().in('key', ['lay:' + p.id, 'react:' + p.id, 'hid:' + p.id]);
    urlCache.delete(p.path);
    voicePaths.forEach((vp) => urlCache.delete(vp));
    if (vurlsRef.current[p.id]) {
      URL.revokeObjectURL(vurlsRef.current[p.id]);
      delete vurlsRef.current[p.id];
      setVurls({ ...vurlsRef.current });
    }
    setOpen(null);
    setSel(null);
    await reload();
    await reloadCfg();
    roomSocket.broadcastSync('photos');
    roomSocket.broadcastSync('settings');
    showToast('Удалено из альбома');
  };

  const remove = async (p: Photo) => {
    setConfirmDelPhoto(p);
  };

  const caption = async (p: Photo, v: string) => {
    if (vault === 'on') return; // подписи лежат открытым текстом, в скрытом режиме отключены
    const cleanCap = v.trim();
    await sb.from('photos').update({ caption: cleanCap || null }).eq('id', p.id);
    await reload();
    roomSocket.broadcastSync('photos');
    if (cleanCap) {
      notify(`✍️ <b>Подпись к фото:</b> «${esc(cleanCap)}»`);
    }
  };
  const jump = (n: number) => {
    setG(laid[n].pg + 2);
    setBook(true);
  };

  const setReaction = async (p: Photo, val: PhotoReaction | null) => {
    if (vault === 'on') return; // реакции тоже открытым текстом
    const prevMine = reactionsMap[p.id]?.[me];
    const next = { ...(reactionsMap[p.id] || {}) };
    if (val) next[me] = val;
    else delete next[me];

    if (Object.keys(next).length === 0) {
      const { error } = await sb.from('settings').delete().eq('key', 'react:' + p.id);
      if (error) {
        showToast('Не сохранилось: ' + error.message);
        return;
      }
    } else {
      const { error } = await sb.from('settings').upsert({ key: 'react:' + p.id, value: JSON.stringify(next) });
      if (error) {
        showToast('Не сохранилось: ' + error.message);
        return;
      }
    }
    await reloadCfg();
    roomSocket.broadcastSync('settings');

    if (val) {
      if (val.voicePath && val.voicePath !== prevMine?.voicePath) {
        notify(`🎙️ <b>Голосовая подпись к фото в альбоме</b> (${val.voiceDur || 1} сек)`);
      } else if (val.note && val.note !== prevMine?.note) {
        notify(`${val.emoji} <b>Комментарий к фото:</b> «${esc(val.note)}»`);
      } else if (!val.voicePath && !val.note) {
        notify(`${val.emoji} <b>Реакция на фото в альбоме</b>`);
      }
    }
  };

  const surface = (pg: number) => {
    const entries: SurfaceEntry[] = laid.filter((p) => p.pg === pg);
    if (addEntry.pg === pg) entries.push(addEntry);
    return (
      <PageSurface
        entries={entries}
        editing={editing}
        sel={sel}
        busy={busy}
        defaultStyle={defaultStyle}
        reactionsMap={reactionsMap}
        me={me}
        onSel={setSel}
        onOpen={(p) => setOpen(p.id)}
        onLay={(id, l) => setLay(id, l)}
        onCommit={commit}
        onUpload={upload}
      />
    );
  };
  const openedIdx = open ? laid.findIndex((x) => x.id === open) : -1;
  const opened = openedIdx >= 0 ? laid[openedIdx] : open ? photos.find((x) => x.id === open) : undefined;

  if (boothOpen && vault !== 'on') {
    return (
      <div className="grid gap-4">
        <button onClick={() => setBoothOpen(false)} className={chip + ' w-fit'}>
          <ArrowLeft size={16} />В альбом
        </button>
        {busy && <p className="text-center text-xs text-lilac/60">{busy}</p>}
        <Booth
          me={me}
          cfg={cfg}
          sb={sb}
          tracks={boothTracks}
          reloadCfg={reloadCfg}
          sync={() => roomSocket.broadcastSync('settings')}
          notify={notify}
          toAlbum={(f) => void upload([f])}
        />
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      {toast && (
        <div className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[80] mx-auto max-w-sm rounded-2xl bg-plum px-4 py-2.5 text-center text-xs font-medium text-gold shadow-xl ring-1 ring-gold/30">
          {toast}
        </div>
      )}

      <PageGuide page="album" />

      {vault === 'on' && (
        <div className="flex items-center justify-between rounded-2xl bg-plum/80 px-4 py-2 ring-1 ring-gold/40">
          <span className="flex items-center gap-2 text-sm text-gold">
            <Lock size={14} />
            Скрытый альбом
          </span>
          <button
            onClick={lock}
            className="rounded-full bg-gold px-4 py-1.5 text-sm font-semibold text-ink outline-none active:scale-95"
          >
            Выйти
          </button>
        </div>
      )}

      {/* Компактная двухстрочная панель управления */}
      <div className="grid gap-2 text-xs sm:text-sm">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="flex items-center rounded-full bg-ink/75 p-0.5 ring-1 ring-white/15">
            {(
              [
                [true, BookOpen, 'Книга'],
                [false, LayoutGrid, 'Стол'],
              ] as const
            ).map(([v, Ic, name]) => (
              <button
                key={name}
                onClick={() => {
                  setBook(v);
                  if (!v) stopEdit();
                }}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium outline-none transition ${
                  book === v ? 'bg-lilac text-ink' : 'text-lilac/70 hover:text-lilac'
                }`}
              >
                <Ic size={14} />
                {name}
              </button>
            ))}
          </div>

          {book && (
            <div
              className="flex items-center gap-0.5 rounded-full bg-plum/80 p-0.5 ring-1 ring-white/15"
              title="Количество фото на странице"
            >
              <span className="px-2 text-[11px] text-lilac/65">На стр:</span>
              {([4, 6] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => choosePer(n)}
                  className={`h-6 w-6 rounded-full text-xs font-semibold outline-none transition ${
                    per === n ? 'bg-lilac text-ink' : 'text-lilac/70 hover:text-lilac'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}

          {book &&
            (editing ? (
              <button
                onClick={stopEdit}
                className="flex items-center gap-1 rounded-full bg-gold px-3.5 py-1.5 font-semibold text-ink outline-none"
              >
                <Check size={14} />
                Готово
              </button>
            ) : (
              <button
                onClick={startEdit}
                className="flex items-center gap-1 rounded-full px-3 py-1.5 text-gold ring-1 ring-gold/60 outline-none transition hover:bg-gold/10"
              >
                <Move size={14} />
                Расставить
              </button>
            ))}

          {vault !== 'on' && (
            <button
              onClick={() => {
                stopEdit();
                setBoothOpen(true);
              }}
              className="flex items-center gap-1 rounded-full px-3 py-1.5 text-coral ring-1 ring-coral/60 outline-none transition hover:bg-coral/10 active:scale-95"
            >
              🎞️ Фотобудка
            </button>
          )}

          <label className="ml-auto flex cursor-pointer items-center gap-1 rounded-full bg-coral px-3.5 py-1.5 font-semibold text-ink shadow-sm outline-none transition active:scale-95">
            {busy ? <Loader2 className="animate-spin" size={14} /> : <Plus size={14} />}
            Фото
            <input
              type="file"
              multiple
              accept="image/*,video/*,.heic,.heif"
              hidden
              disabled={!!busy}
              onChange={(e) => {
                upload(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {/* Горизонтальная лента выбора стиля рамки для новых фото */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="shrink-0 text-[11px] text-lilac/55">Стиль новых:</span>
          {FRAME_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setDefaultStyle(st.id)}
              className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium outline-none transition ${
                defaultStyle === st.id
                  ? 'bg-coral font-semibold text-ink shadow-xs'
                  : 'bg-plum/70 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
              }`}
            >
              <span>{st.badge}</span>
              <span>{st.label}</span>
            </button>
          ))}
        </div>
      </div>

      {busy && <p className="-mt-2 text-center text-xs text-lilac/60">{busy}</p>}

      {book ? (
        <Book
          photos={photos}
          count={photos.length}
          N={N}
          g={g}
          setG={setG}
          mobile={mobile}
          editing={editing}
          surface={surface}
          sign={[cfg.sign1 || '', cfg.sign2 || '']}
          onSign={saveSign}
          onSecret={() => (vault === 'off' ? setAskPin(true) : lock())}
        />
      ) : photos.length === 0 ? (
        <p className="py-10 text-center font-hand text-3xl text-lilac/60">Здесь пока пусто. Добавьте первое фото ✨</p>
      ) : (
        <div className="columns-2 gap-4 sm:columns-3">
          {[...laid].reverse().map((p) => {
            const st = getPhotoStyle(p.lay);
            const rList = Object.values(reactionsMap[p.id] || {});
            const tableCardCls =
              st === 'film'
                ? 'bg-[#16131D] text-gold ring-1 ring-white/15'
                : st === 'vintage'
                  ? 'bg-[#F4E6C8] text-[#5A3E24] border border-[#C8AE82]'
                  : st === 'dark'
                    ? 'bg-[#26183B] text-gold border border-gold/40'
                    : st === 'clean'
                      ? 'bg-transparent px-1 pt-0 pb-3 text-lilac'
                      : 'bg-[#FFF8F0] text-ink';
            return (
              <button
                key={p.id}
                onClick={() => jump(p.idx)}
                className={`relative mb-4 block w-full break-inside-avoid p-2 pb-3 text-left shadow-xl outline-none transition hover:rotate-0 ${tableCardCls}`}
                style={{ transform: `rotate(${((p.idx * 7) % 5) - 2}deg)` }}
              >
                <Media key={p.id} p={p} cls="w-full rounded-sm" />
                <p className="mt-2 min-h-[1.5rem] px-1 font-hand text-xl leading-6">{p.caption}</p>
                {rList.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 px-1">
                    {rList.map((r, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-black/15 px-2 py-0.5 text-xs"
                      >
                        <span>{r.emoji}</span>
                        {r.voicePath && <span>🎙️</span>}
                        {r.note && <span className="max-w-[110px] truncate text-[11px] opacity-85">{r.note}</span>}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {book && editing && (
        <div className={card + ' mx-auto grid w-full max-w-2xl gap-3 text-sm'}>
          {!selP ? (
            <p className="text-center text-lilac/70">
              Нажми на фото на странице, чтобы двигать его, менять ширину и высоту (
              <span className="text-coral">⤡</span>), стиль рамки или поворачивать (
              <span className="text-gold">↻</span>).
            </p>
          ) : (
            <>
              <div className="grid gap-1.5">
                <span className="text-xs text-lilac/70">Стиль карточки</span>
                <div className="flex flex-wrap gap-1.5">
                  {FRAME_STYLES.map((st) => {
                    const active = getPhotoStyle(selP.lay) === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => patch(selP, { style: st.id, f: st.id === 'clean' ? 0 : 1 })}
                        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 outline-none transition ${
                          active
                            ? 'bg-gold font-semibold text-ink ring-gold'
                            : 'bg-ink/50 text-lilac/80 ring-white/15 hover:ring-gold/50'
                        }`}
                      >
                        <span>{st.badge}</span>
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="grid gap-1">
                Ширина
                <input
                  type="range"
                  min={12}
                  max={100}
                  step={0.5}
                  value={selP.lay.w}
                  onChange={(e) => patch(selP, { w: +e.target.value })}
                  className="w-full accent-[#FF7A93]"
                />
              </label>
              <label className="grid gap-1">
                Высота
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={0.5}
                  value={selP.lay.h}
                  onChange={(e) => patch(selP, { h: +e.target.value })}
                  className="w-full accent-[#FF7A93]"
                />
              </label>
              <label className="grid gap-1">
                Поворот
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={selP.lay.r}
                  onChange={(e) => patch(selP, { r: +e.target.value })}
                  className="w-full accent-[#FFD58A]"
                />
              </label>
              {vault !== 'on' && (
                <input
                  key={selP.id}
                  defaultValue={selP.caption || ''}
                  placeholder="подпись…"
                  onBlur={(e) => e.target.value !== (selP.caption || '') && caption(selP, e.target.value)}
                  className={inp + ' text-center font-hand text-xl'}
                />
              )}
              <div className="flex flex-wrap gap-2">
                <button className={chip} onClick={() => toFront(selP)}>
                  ⬆ Наверх
                </button>
                <button className={chip} disabled={selP.pg === 0} onClick={() => moveToPage(selP, -1)}>
                  ← Страница
                </button>
                <button
                  className={chip}
                  disabled={selP.pg >= N - 1 || selP.idx === laid.length - 1}
                  onClick={() => moveToPage(selP, 1)}
                >
                  Страница →
                </button>
                <button className={chip} onClick={() => resetPageGrid(selP.pg)}>
                  <RotateCcw size={14} />
                  Сетка
                </button>
                <button className={chip} disabled={!!busy} onClick={() => toggleHide(selP)}>
                  {vault === 'on' ? '🔓 В обычный' : '🔒 В скрытое'}
                </button>
                <button className={chip + ' ml-auto text-coral'} onClick={() => remove(selP)}>
                  🗑 Удалить
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {opened && !editing && (
        <Viewer
          p={opened}
          me={me}
          reactions={reactionsMap[opened.id] || {}}
          onReact={setReaction}
          onPrev={openedIdx > 0 ? () => setOpen(laid[openedIdx - 1].id) : undefined}
          onNext={openedIdx >= 0 && openedIdx < laid.length - 1 ? () => setOpen(laid[openedIdx + 1].id) : undefined}
          onClose={() => setOpen(null)}
          onDel={remove}
          onCap={caption}
        />
      )}

      {/* Модалка подтверждения удаления */}
      {confirmDelPhoto && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setConfirmDelPhoto(null)}
        >
          <div
            className={card + ' grid w-full max-w-xs gap-3.5 text-center ring-1 ring-coral/40'}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-hand text-3xl text-gold">Удалить из альбома?</p>
            <p className="text-xs text-lilac/70">Файл и реакции к нему будут удалены безвозвратно.</p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDelPhoto(null)}
                className={chip + ' flex-1 justify-center'}
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => executeRemove(confirmDelPhoto)}
                className={chip + ' flex-1 justify-center bg-coral font-semibold text-ink'}
              >
                Удалить
              </button>
            </div>
          </div>
        </div>
      )}

      {askPin && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-xs" onClick={closePin}>
          <div className={card + ' grid w-72 gap-3 text-center ring-1 ring-gold/30'} onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-lilac/80">
              {cfg.vault_check ? 'Введи пароль' : 'Придумай пароль (от 8 символов)'}
            </p>
            <input
              autoFocus
              type="password"
              maxLength={64}
              disabled={pinBusy}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitPin()}
              className={inp + ' text-center'}
            />
            {pinErr && <p className="text-xs text-coral">{pinErr}</p>}
            <button
              disabled={pinBusy}
              className={chip + ' justify-center bg-coral font-semibold text-ink'}
              onClick={submitPin}
            >
              {pinBusy ? 'Проверяю…' : 'Ок'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}