import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Heart, Loader2, Plus, Trash2 } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { removeMedia, uploadMedia } from '../../../../lib/mediaStorage';
import { plural } from '../../../shared/ui';
import { loadBitmap, bmCache } from './assets';
import { Capture, type Shot } from './Capture';
import { Overlay } from './Overlay';
import { Decorate, type Editable } from './Decorate';
import { StripCanvas } from './StripCanvas';
import { StripMetaEditor, extractWeatherCities, type BoothTrack } from './StripMetaEditor';
import { isEggAt, parsePet, stageInfo } from '../../pets/logic';
import type { PetLook } from '../../pets/petBitmap';
import { LAYOUTS, THEMES, esc, isDone, parseStrips, uid, type Strip, type StripMode, type ThemeId } from './types';
import { askConfirm, notifyError } from '../../../components/Feedback';

interface Props {
  me: string;
  /** Все строки таблицы settings (key → value), которые уже грузит AlbumTab. */
  cfg: Record<string, string>;
  sb: SupabaseClient;
  /** Треки из MusicTab (pl.tracks), если переданы из AlbumTab. */
  tracks?: BoothTrack[];
  reloadCfg: () => Promise<unknown>;
  /** roomSocket.broadcastSync('settings') — чтобы у партнёра всё обновилось сразу. */
  sync: () => void;
  /** Уведомление партнёру в Telegram. */
  notify: (html: string) => void;
  /** Положить готовую ленту (JPEG) в общий альбом тем же путём, что и обычная загрузка фото. */
  toAlbum: (file: File) => void;
}

type Draft = { style: ThemeId; title: string; sub: string; song: string };
type Shoot = { mode: 'new'; kind: StripMode; shots: number; cols: 1 | 2; draft: Draft } | { mode: 'reply'; strip: Strip; ghost: (ImageBitmap | null)[] };

const chip = 'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm ring-1 ring-white/15 active:scale-95 disabled:opacity-35';

export function Booth({ me, cfg, sb, tracks, reloadCfg, sync, notify, toAlbum }: Props) {
  const strips = useMemo(() => parseStrips(cfg), [cfg]);
  const homeCities = useMemo(() => extractWeatherCities(cfg), [cfg]);
  // Питомец пары: тот же окрас/шапка/одежда, что сейчас в гостиной (яйцо в кадр не ставим)
  const petLook = useMemo<PetLook | null>(() => {
    const p = parsePet(cfg.pet_state);
    if (!p || isEggAt(p, Date.now())) return null;
    return { species: p.species, coat: p.coat, accessory: p.accessory, outfit: p.outfit, stage: stageInfo(p, Date.now()).stage.id };
  }, [cfg.pet_state]);
  const [setup, setSetup] = useState(false);
  const [kind, setKind] = useState<StripMode>('duo');
  const [layoutId, setLayoutId] = useState<Record<StripMode, string>>({ duo: 'd4', together: 't4' });
  const layout = LAYOUTS[kind].find((l) => l.id === layoutId[kind]) || LAYOUTS[kind][0];
  const withLayout = (sub: string) => sub.replace(/^\d+(×\d+)? кадр(ов|а)?/, layout.sub);
  /** Кадры, которые не удалось загрузить: держим в памяти, чтобы не переснимать. */
  const [failed, setFailed] = useState<{ shoot: Shoot; shots: Shot[] } | null>(null);
  const deleted = useRef(new Set<string>());
  const [draft, setDraft] = useState<Draft>({
    style: 'classic',
    title: 'Мы',
    sub: '4 кадра · 2 города',
    song: '',
  });

  // Подставляем реальное число городов из HomeTab при открытии модалки
  useEffect(() => {
    const cnt = homeCities.length || 2;
    const songCnt = draft.song.trim() ? 1 : 0;
    setDraft((d) => ({
      ...d,
      sub: [
        `4 кадра`,
        songCnt ? `${songCnt} ${plural(songCnt, ['песня', 'песни', 'песен'])}` : '',
        `${cnt} ${plural(cnt, ['город', 'города', 'городов'])}`,
      ].filter(Boolean).join(' · '),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeCities.join('|')]);

  const [shoot, setShoot] = useState<Shoot | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState('');

  const say = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(''), 2600);
  };

  const patchStrip = async (id: string, fn: (cur: Strip) => Strip) => {
    if (deleted.current.has(id)) return false;
    const key = 'booth:' + id;
    const { data } = await sb.from('settings').select('value').eq('key', key).maybeSingle();
    if (!data?.value) return false;
    let cur: Strip;
    try {
      cur = JSON.parse(data.value as string) as Strip;
    } catch {
      return false;
    }
    const next = fn(cur);
    // пока читали, ленту могли удалить — не воскрешаем её
    if (deleted.current.has(id)) return false;
    const { error } = await sb.from('settings').upsert({ key, value: JSON.stringify(next) });
    if (error) {
      notifyError('Не сохранилось: ' + error.message);
      return false;
    }
    await reloadCfg();
    sync();
    return true;
  };

  const uploadShots = async (shots: Shot[]): Promise<string[]> => {
    const res = await Promise.allSettled(
      shots.map(async (s) => {
        const path = await uploadMedia(`booth/${me}/${uid()}.jpg`, s.blob, 'image/jpeg');
        bmCache.set(path, s.bmp);
        return path;
      }),
    );
    const ok = res.filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled').map((r) => r.value);
    const bad = res.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (bad) {
      await removeMedia(ok);
      ok.forEach((p) => bmCache.delete(p));
      throw bad.reason;
    }
    return ok;
  };

  const onShotsDone = async (shots: Shot[], mode: Shoot | null = shoot) => {
    setShoot(null);
    setFailed(null);
    if (!mode) return;
    setBusy('Загружаю кадры…');
    let paths: string[] = [];
    try {
      paths = await uploadShots(shots);
      if (mode.mode === 'new') {
        const strip: Strip = { id: uid(), by: me, ...mode.draft, mode: mode.kind, cols: mode.cols, at: new Date().toISOString(), left: paths, right: [], stickers: [] };
        const { error } = await sb.from('settings').upsert({ key: 'booth:' + strip.id, value: JSON.stringify(strip) });
        if (error) throw error;
        paths = [];
        await reloadCfg();
        sync();
        if (mode.kind === 'together') {
          notify(`🎞️ <b>Фотобудка:</b> новая общая лента «${esc(strip.title)}» уже в будке 💞`);
          setEditId(strip.id);
        } else {
          notify(`🎞️ <b>Фотобудка:</b> снята первая половина ленты «${esc(strip.title)}». Твоя очередь! 📸`);
          say('Готово! Партнёру ушло уведомление 💌');
        }
      } else {
        const ok = await patchStrip(mode.strip.id, (cur) => ({ ...cur, right: paths }));
        if (!ok) throw new Error('лента не обновилась (возможно, её удалили)');
        paths = [];
        notify(`🎞️ <b>Фотобудка:</b> вторая половина снята, лента «${esc(mode.strip.title)}» готова! ✨`);
        setEditId(mode.strip.id);
      }
    } catch (e) {
      // если пути ещё не записаны в ленту — убираем осиротевшие файлы
      if (paths.length) {
        await removeMedia(paths).catch(() => {});
        paths.forEach((p) => bmCache.delete(p));
      }
      setFailed({ shoot: mode, shots });
      notifyError('Не загрузилось: ' + ((e as { message?: string })?.message || e));
    }
    setBusy('');
  };

  const startReply = async (strip: Strip) => {
    setBusy('Готовлю камеру…');
    const ghost = await Promise.all(strip.left.map((p) => loadBitmap(sb, p)));
    setBusy('');
    setShoot({ mode: 'reply', strip, ghost });
  };

  const remove = async (s: Strip) => {
    if (!(await askConfirm({ title: 'Удалить ленту?', text: 'Кадры тоже удалятся, вернуть их не получится.', ok: 'Удалить', danger: true }))) return;
    setBusy('Удаляю…');
    deleted.current.add(s.id);
    // сначала запись, потом файлы: иначе при ошибке останется лента без фото
    const { error } = await sb.from('settings').delete().eq('key', 'booth:' + s.id);
    if (error) {
      deleted.current.delete(s.id);
      notifyError('Не удалилось: ' + error.message);
    } else {
      setEditId(null);
      await removeMedia([...s.left, ...s.right]).catch(() => {});
      [...s.left, ...s.right].forEach((p) => bmCache.delete(p));
      await reloadCfg();
      sync();
    }
    setBusy('');
  };

  const saveEdits = async (id: string, v: Editable) => {
    await patchStrip(id, (cur) => ({ ...cur, style: v.style, title: v.title, sub: v.sub, song: v.song, stickers: v.stickers }));
  };

  const editing = editId ? strips.find((s) => s.id === editId) : undefined;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-hand text-3xl">Фотобудка</p>
        <button onClick={() => setSetup(true)} disabled={!!busy} className="flex items-center gap-1.5 rounded-full bg-coral px-4 py-2 text-sm font-semibold text-ink active:scale-95 disabled:opacity-40">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}Новая лента
        </button>
      </div>
      {busy && <p className="-mt-2 text-center text-xs text-lilac/60">{busy}</p>}

      {failed && (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-coral/15 p-3 text-sm ring-1 ring-coral/40">
          <span>Кадры не загрузились, но они ещё здесь.</span>
          <button disabled={!!busy} onClick={() => void onShotsDone(failed.shots, failed.shoot)} className={chip + ' bg-coral font-semibold text-ink'}>Повторить</button>
          <button disabled={!!busy} onClick={async () => { if (await askConfirm({ title: 'Выбросить эти кадры?', text: 'Они не загрузились, второй раз сделать такие же не получится.', ok: 'Выбросить', danger: true })) setFailed(null); }} className={chip}>Выбросить</button>
        </div>
      )}

      {strips.length === 0 ? (
        <div className="grid place-items-center gap-2 py-10 text-center">
          <p className="font-hand text-3xl text-lilac/70">Тут пока пусто</p>
          <p className="max-w-xs text-sm text-lilac/60">На расстоянии: сними свою половину, а партнёр дополнит ленту своей. Рядом: снимайтесь вдвоём в одном кадре. Потом можно украсить стикерами.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {strips.map((s) => {
            const done = isDone(s);
            const mine = s.by === me;
            return (
              <div key={s.id} className="grid content-start gap-2 rounded-2xl bg-plum/60 p-2 ring-1 ring-white/10">
                <button aria-label="Открыть ленту" disabled={!done} onClick={() => setEditId(s.id)} className="block text-left">
                  <StripCanvas sb={sb} data={s} scale={0.7} />
                </button>
                {done ? (
                  <button onClick={() => setEditId(s.id)} className={chip + ' justify-center bg-lilac text-ink'}>🎨 Украсить</button>
                ) : mine ? (
                  <p className="px-1 text-center text-xs text-lilac/70">Ждём вторую половинку ⏳</p>
                ) : (
                  <button onClick={() => void startReply(s)} disabled={!!busy} className={chip + ' justify-center bg-coral text-ink font-semibold'}>
                    <Camera size={15} />Снять мою половину
                  </button>
                )}
                <button onClick={() => void remove(s)} className="flex items-center justify-center gap-1 text-xs text-coral/80">
                  <Trash2 size={12} />Удалить
                </button>
              </div>
            );
          })}
        </div>
      )}

      {setup && (
        <Overlay>
        <div className="fixed inset-0 z-[100] flex items-center justify-center overscroll-contain bg-black/70 p-4" onClick={() => setSetup(false)}>
          <div className="grid max-h-[calc(100dvh-32px)] w-full max-w-sm content-start gap-3 overflow-y-auto overscroll-contain rounded-3xl bg-[#1d1330] p-4 text-lilac ring-1 ring-white/15" onClick={(e) => e.stopPropagation()}>
            <p className="text-center font-hand text-2xl">Новая лента</p>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'duo', label: 'На расстоянии', hint: 'каждый свою половину' },
                { id: 'together', label: 'Мы вместе', hint: 'оба в одном кадре' },
              ] as const).map((m) => (
                <button key={m.id} onClick={() => setKind(m.id)} aria-pressed={kind === m.id} className={`grid justify-items-center gap-0.5 rounded-2xl px-2 py-2.5 ring-1 ring-white/15 active:scale-95 ${kind === m.id ? 'bg-lilac text-ink' : ''}`}>
                  <span className="flex items-center gap-1.5 text-sm font-semibold">{m.id === 'together' && <Heart size={14} />}{m.label}</span>
                  <span className="text-xs opacity-70">{m.hint}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-xs text-lilac/60">Кадры:</span>
              {LAYOUTS[kind].map((l) => (
                <button key={l.id} onClick={() => setLayoutId((v) => ({ ...v, [kind]: l.id }))} aria-pressed={layout.id === l.id} className={`${chip} ${layout.id === l.id ? 'bg-gold font-semibold text-ink' : ''}`}>
                  {l.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {THEMES.map((t) => (
                <button key={t.id} onClick={() => setDraft({ ...draft, style: t.id })} className={`${chip} ${draft.style === t.id ? 'bg-gold text-ink font-semibold' : ''}`}>
                  <span>{t.badge}</span>
                  {t.label}
                </button>
              ))}
            </div>
            <StripMetaEditor
              sb={sb}
              cfg={cfg}
              tracks={tracks}
              key={layout.id}
              shotsLabel={layout.sub}
              title={draft.title}
              sub={withLayout(draft.sub)}
              song={draft.song}
              onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
            />
            <p className="text-center text-xs text-lilac/60">Стиль, надписи и стикеры потом можно менять.</p>
            <button
              className="sticky bottom-0 flex items-center justify-center gap-2 rounded-full bg-coral px-5 py-3 font-semibold text-ink shadow-[0_0_0_8px_#1d1330] active:scale-95"
              onClick={() => {
                setSetup(false);
                setShoot({ mode: 'new', kind, shots: layout.shots, cols: layout.cols, draft: { ...draft, sub: withLayout(draft.sub) } });
              }}
            >
              <Camera size={18} />Начать съёмку
            </button>
          </div>
        </div>
        </Overlay>
      )}

      {shoot && (
        <Overlay>
        <Capture
          side={shoot.mode === 'new' ? (shoot.kind === 'together' ? 'both' : 'left') : 'right'}
          frames={shoot.mode === 'new' ? shoot.shots : shoot.strip.left.length}
          cols={shoot.mode === 'new' ? shoot.cols : 2}
          ghost={shoot.mode === 'reply' ? shoot.ghost : []}
          pet={petLook}
          onDone={(shots) => void onShotsDone(shots)}
          onCancel={() => setShoot(null)}
        />
        </Overlay>
      )}

      {editing && (
        <Overlay>
        <Decorate
          key={editing.id}
          sb={sb}
          strip={editing}
          cfg={cfg}
          tracks={tracks}
          since={cfg.since}
          onSave={(v) => saveEdits(editing.id, v)}
          onAlbum={(f) => {
            toAlbum(f);
            say('Отправляю в альбом…');
          }}
          onDelete={() => void remove(editing)}
          onClose={() => setEditId(null)}
        />
        </Overlay>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[120] grid place-items-center">
          <span className="rounded-full bg-black/80 px-4 py-2 text-sm text-lilac">{toast}</span>
        </div>
      )}
    </div>
  );
}