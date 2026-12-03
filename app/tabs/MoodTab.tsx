import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Radio,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { roomSocket, useLive } from '../shared/hooks';
import { type Mood, type VibeMap } from '../shared/types';
import { btn, card, inp } from '../shared/ui';
import { urlCache } from '../shared/utils';

type VibeEntry = {
  battery: number;
  mode: string;
  updatedAt: string;
  photoPath?: string;
};

type LiveVibeMap = Record<string, VibeEntry>;

type FilterId = 'none' | 'warm' | 'film' | 'bw' | 'neon';
type MaskId = 'none' | 'hearts' | 'cat' | 'glasses' | 'stars' | 'crown';

const FILTERS: { id: FilterId; label: string; css: string }[] = [
  { id: 'none', label: 'Обычный', css: 'none' },
  { id: 'warm', label: 'Тёплый', css: 'saturate(1.3) sepia(0.22) brightness(1.04)' },
  { id: 'film', label: 'Плёнка', css: 'contrast(1.08) saturate(1.15) sepia(0.14)' },
  { id: 'bw', label: 'Ч/Б', css: 'grayscale(1) contrast(1.15)' },
  { id: 'neon', label: 'Неон', css: 'saturate(1.65) hue-rotate(-15deg) contrast(1.08)' },
];

const MASKS: { id: MaskId; label: string }[] = [
  { id: 'none', label: 'Без маски' },
  { id: 'hearts', label: '❤️ Сердечки' },
  { id: 'cat', label: '🐱 Котик' },
  { id: 'glasses', label: '😎 Очки' },
  { id: 'stars', label: '✨ Звёзды' },
  { id: 'crown', label: '👑 Корона' },
];

export const EMOJI = ['❤️', '🥰', '😘', '🥺', '🤗', '😴', '😢', '🔥', '💭'];
export const QUICK_TAGS = ['Скучаю 🥺', 'Обнимаю 🤗', 'Думаю о тебе 💭', 'Хорошего дня ✨', 'Устал(а) 😴', 'Люблю ❤️'];
export const VIBE_MODES = [
  '🎮 Готов играть',
  '🎬 Залипнуть в кино',
  '💬 Хочу поболтать',
  '🫂 Просто полежать рядом',
  '😴 Вырубаюсь',
] as const;

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startMsg) / 86400000);
  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

function agoLabel(iso?: string) {
  if (!iso) return '';
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'только что';
  if (mins < 60) return `${mins} мин назад`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ч назад`;
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function drawMaskOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, mask: MaskId) {
  if (mask === 'none') return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (mask === 'hearts') {
    ctx.font = `${Math.round(w * 0.14)}px sans-serif`;
    ctx.fillText('❤️', w * 0.2, h * 0.22);
    ctx.fillText('💕', w * 0.8, h * 0.26);
    ctx.fillText('💖', w * 0.18, h * 0.78);
    ctx.fillText('❤️', w * 0.82, h * 0.76);
  } else if (mask === 'cat') {
    ctx.font = `${Math.round(w * 0.18)}px sans-serif`;
    ctx.fillText('🐱', w * 0.26, h * 0.2);
    ctx.fillText('🐱', w * 0.74, h * 0.2);
    ctx.font = `${Math.round(w * 0.11)}px sans-serif`;
    ctx.fillText('🐾', w * 0.5, h * 0.84);
  } else if (mask === 'glasses') {
    ctx.font = `${Math.round(w * 0.26)}px sans-serif`;
    ctx.fillText('🕶️', w * 0.5, h * 0.44);
  } else if (mask === 'stars') {
    ctx.font = `${Math.round(w * 0.15)}px sans-serif`;
    ctx.fillText('✨', w * 0.22, h * 0.24);
    ctx.fillText('⭐', w * 0.78, h * 0.22);
    ctx.fillText('✨', w * 0.76, h * 0.78);
    ctx.fillText('🌟', w * 0.24, h * 0.78);
  } else if (mask === 'crown') {
    ctx.font = `${Math.round(w * 0.22)}px sans-serif`;
    ctx.fillText('👑', w * 0.5, h * 0.17);
  }

  ctx.restore();
}

async function renderSourceToWebpBlob(
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  filterId: FilterId,
  maskId: MaskId,
  mirror: boolean
): Promise<Blob> {
  const maxSide = 640;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const filterObj = FILTERS.find((f) => f.id === filterId) || FILTERS[0];
  ctx.filter = filterObj.css;

  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();

  ctx.filter = 'none';
  drawMaskOverlay(ctx, w, h, maskId);

  return new Promise((res) => c.toBlob((b) => res(b || new Blob()), 'image/webp', 0.8));
}

export function MoodTab({ me }: { me: string }) {
  const [, bumpUrls] = useState(0);

  const [moods, reload] = useLive<Mood[]>('moods', async () => {
    const { data } = await sb.from('moods').select('*').order('created_at', { ascending: false }).limit(100);
    return (data || []) as Mood[];
  }, []);

  const [cfg, reloadCfg] = useLive('settings', async () => {
    const { data } = await sb.from('settings').select('key, value').eq('key', 'vibe_check');
    return Object.fromEntries((data || []).map((r: any) => [r.key, r.value])) as Record<string, string>;
  }, {} as Record<string, string>);

  const vibeMap = useMemo<LiveVibeMap>(() => {
    try {
      const o = JSON.parse(cfg.vibe_check || '{}');
      return o && typeof o === 'object' ? (o as VibeMap) : {};
    } catch {
      return {};
    }
  }, [cfg.vibe_check]);

  const myVibe: VibeEntry = vibeMap[me] || { battery: 75, mode: VIBE_MODES[3], updatedAt: '' };
  const partnerVibeEntry = Object.entries(vibeMap).find(([uid]) => uid !== me);
  const partnerVibe: VibeEntry | null = partnerVibeEntry ? partnerVibeEntry[1] : null;

  useEffect(() => {
    const paths = [myVibe.photoPath, partnerVibe?.photoPath].filter((p): p is string => Boolean(p));
    if (!paths.length) return;
    let alive = true;
    (async () => {
      const { data } = await sb.storage.from('album').createSignedUrls(paths, 3600);
      (data || []).forEach((x) => {
        if (x.path && x.signedUrl) {
          const ver = encodeURIComponent(vibeMap[me]?.updatedAt || vibeMap[partnerVibeEntry?.[0] || '']?.updatedAt || '1');
          const sep = x.signedUrl.includes('?') ? '&' : '?';
          urlCache.set(x.path, `${x.signedUrl}${sep}v=${ver}`);
        }
      });
      if (alive) bumpUrls((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [myVibe.photoPath, myVibe.updatedAt, partnerVibe?.photoPath, partnerVibe?.updatedAt, me, vibeMap, partnerVibeEntry]);

  const [batteryDraft, setBatteryDraft] = useState(myVibe.battery);
  const [vibeUploading, setVibeUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [camOpen, setCamOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [filterId, setFilterId] = useState<FilterId>('none');
  const [maskId, setMaskId] = useState<MaskId>('none');
  const [camError, setCamError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setBatteryDraft(myVibe.battery);
  }, [myVibe.battery]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!camOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCamError(null);

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Браузер не поддерживает камеру на этой странице');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        if (!cancelled) {
          setCamError(err?.message || 'Не удалось открыть камеру');
        }
      }
    })();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [camOpen, facingMode]);

  useEffect(() => () => stopCamera(), []);

  const saveVibe = async (patch: Partial<VibeEntry>, notify = false) => {
    const nextBattery = patch.battery ?? myVibe.battery;
    const nextMode = patch.mode ?? myVibe.mode;
    const nextPhoto = patch.photoPath !== undefined ? patch.photoPath : myVibe.photoPath;

    const next: LiveVibeMap = {
      ...vibeMap,
      [me]: {
        battery: nextBattery,
        mode: nextMode,
        photoPath: nextPhoto,
        updatedAt: new Date().toISOString(),
      },
    };
    const { error } = await sb.from('settings').upsert({ key: 'vibe_check', value: JSON.stringify(next) });
    if (!error) {
      await reloadCfg();
      roomSocket.broadcastSync('settings');
      if (notify) {
        notifyPartner(
          me,
          `📡 <b>Вайб-чек обновился</b>\nСтатус: <b>${esc(nextMode)}</b> · 🔋 ${nextBattery}%`
        );
      }
    }
  };

  const uploadVibeBlob = async (blob: Blob) => {
    setVibeUploading(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `vibe/${safeUid}.webp`;
      const up = await sb.storage.from('album').upload(path, blob, {
        contentType: 'image/webp',
        upsert: true,
        cacheControl: '30',
      });
      if (up.error) throw up.error;
      urlCache.delete(path);
      await saveVibe({ photoPath: path, battery: batteryDraft });
      notifyPartner(me, '📸 <b>Прилетело новое живое фото</b> в вайб-чеке!');
      setCamOpen(false);
    } catch (err: any) {
      alert('Не удалось отправить фото: ' + (err?.message || 'ошибка'));
    }
    setVibeUploading(false);
  };

  const captureFromCamera = async () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight || vibeUploading) return;
    const blob = await renderSourceToWebpBlob(
      vid,
      vid.videoWidth,
      vid.videoHeight,
      filterId,
      maskId,
      facingMode === 'user'
    );
    await uploadVibeBlob(blob);
  };

  const onFallbackFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || vibeUploading) return;
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('load'));
      img.src = objectUrl;
    });
    const blob = await renderSourceToWebpBlob(
      img,
      img.naturalWidth || 640,
      img.naturalHeight || 640,
      filterId,
      maskId,
      false
    );
    URL.revokeObjectURL(objectUrl);
    await uploadVibeBlob(blob);
  };

  const removeLivePhoto = async () => {
    if (!myVibe.photoPath || vibeUploading) return;
    setVibeUploading(true);
    await sb.storage.from('album').remove([myVibe.photoPath]);
    urlCache.delete(myVibe.photoPath);
    await saveVibe({ photoPath: undefined });
    setVibeUploading(false);
  };

  const [emoji, setEmoji] = useState('🥰');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [lovedIds, setLovedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('mood-loved') || '[]');
      if (Array.isArray(saved)) setLovedIds(saved);
    } catch {}
  }, []);

  const toggleLove = (id: string) => {
    setLovedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem('mood-loved', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const applyTag = (tag: string) => {
    setBody((prev) => {
      const clean = prev.trim();
      if (!clean) return tag;
      if (clean.includes(tag)) return clean;
      return `${clean} · ${tag}`;
    });
  };

  const send = async () => {
    const txt = body.trim();
    if (!txt || sending) return;
    setSending(true);
    const { error } = await sb.from('moods').insert({ emoji, body: txt });
    setSending(false);
    if (error) { alert('Не отправилось: ' + error.message); return; }
    setBody('');
    await reload();
    roomSocket.broadcastSync('moods');
    notifyPartner(me, `${emoji || '💭'} <b>Новое настроение:</b>\n${esc(txt)}`);
  };

  const removeMood = async (id: string) => {
    if (!confirm('Удалить эту запись?')) return;
    const { error } = await sb.from('moods').delete().eq('id', id);
    if (error) { alert('Не удалилось: ' + error.message); return; }
    await reload();
    roomSocket.broadcastSync('moods');
  };

  const latestMine = moods.find((m) => m.author === me);
  const latestPartner = moods.find((m) => m.author !== me);

  const partnerPhotoUrl = partnerVibe?.photoPath ? urlCache.get(partnerVibe.photoPath) : undefined;
  const myPhotoUrl = myVibe.photoPath ? urlCache.get(myVibe.photoPath) : undefined;
  const activeFilterCss = (FILTERS.find((f) => f.id === filterId) || FILTERS[0]).css;

  return (
    <div className="grid gap-4">
      <input
        ref={fallbackFileRef}
        type="file"
        accept="image/*"
        onChange={onFallbackFilePick}
        className="hidden"
      />

      {/* Realtime вайб-чек вечера */}
      <section className={card + ' grid gap-3.5 ring-1 ring-coral/30'}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <h2 className="font-hand text-3xl text-gold">Вайб-чек в реальном времени</h2>
          </div>
          <Radio size={16} className="text-emerald-400" />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-2xl bg-ink/60 p-3.5 ring-1 ring-coral/30">
            <div className="flex items-center justify-between text-[11px] text-lilac/60">
              <span className="font-semibold text-coral">Партнёр ♥</span>
              <span>{partnerVibe?.updatedAt ? agoLabel(partnerVibe.updatedAt) : 'ещё не отметил'}</span>
            </div>
            {partnerVibe ? (
              <div className="mt-2 flex items-start gap-3">
                {partnerPhotoUrl && (
                  <img
                    src={partnerPhotoUrl}
                    alt="Живое фото партнёра"
                    onClick={() => setPreviewUrl(partnerPhotoUrl)}
                    className="h-16 w-16 shrink-0 cursor-zoom-in rounded-2xl object-cover ring-1 ring-coral/40"
                  />
                )}
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <p className="truncate text-sm font-semibold text-lilac">{partnerVibe.mode}</p>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-all"
                        style={{ width: `${partnerVibe.battery}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-gold">{partnerVibe.battery}%</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-lilac/45">Ждём статус от второй половинки…</p>
            )}
          </div>

          <div className="rounded-2xl bg-ink/60 p-3.5 ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-2 text-[11px] text-lilac/60">
              <span className="font-semibold text-lilac">Твой вайб</span>
              <div className="flex items-center gap-1.5">
                <span>{myVibe.updatedAt ? agoLabel(myVibe.updatedAt) : 'сейчас'}</span>
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={() => setCamOpen((o) => !o)}
                  className="flex items-center gap-1 rounded-full bg-coral/20 px-2 py-0.5 text-[11px] font-semibold text-coral ring-1 ring-coral/40 transition hover:bg-coral/30 disabled:opacity-45"
                >
                  <Camera size={12} />
                  <span>{camOpen ? 'Закрыть' : myPhotoUrl ? 'Сфоткаться' : 'Камера'}</span>
                </button>
              </div>
            </div>

            <div className="mt-2 flex items-start gap-3">
              {myPhotoUrl && (
                <div className="group relative shrink-0">
                  <img
                    src={myPhotoUrl}
                    alt="Твоё живое фото"
                    onClick={() => setPreviewUrl(myPhotoUrl)}
                    className="h-16 w-16 cursor-zoom-in rounded-2xl object-cover ring-1 ring-white/20"
                  />
                  <button
                    type="button"
                    onClick={removeLivePhoto}
                    title="Убрать фото"
                    className="absolute -right-1.5 -top-1.5 rounded-full bg-ink p-1 text-lilac/80 ring-1 ring-white/25 hover:text-coral"
                  >
                    <X size={10} />
                  </button>
                </div>
              )}
              <div className="grid min-w-0 flex-1 gap-1.5">
                <p className="truncate text-sm font-semibold text-gold">{myVibe.mode}</p>
                <div className="flex items-center gap-2">
                  <BatteryCharging size={14} className="shrink-0 text-gold" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={batteryDraft}
                    onChange={(e) => setBatteryDraft(+e.target.value)}
                    onMouseUp={() => saveVibe({ battery: batteryDraft })}
                    onTouchEnd={() => saveVibe({ battery: batteryDraft })}
                    className="w-full accent-[#FF7A93]"
                  />
                  <span className="w-9 text-right text-xs font-semibold tabular-nums text-lilac">{batteryDraft}%</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Живая камера с фильтрами и масками */}
        {camOpen && (
          <div className="grid gap-3 rounded-2xl bg-ink/80 p-3.5 ring-1 ring-coral/40">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-gold">
                <Sparkles size={14} /> Живое фото для вайб-чека
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                  className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 hover:text-lilac"
                >
                  <RefreshCw size={11} />
                  <span>{facingMode === 'user' ? 'Фронт' : 'Тыл'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fallbackFileRef.current?.click()}
                  className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 hover:text-lilac"
                >
                  <Upload size={11} />
                  <span>Файл</span>
                </button>
              </div>
            </div>

            {camError ? (
              <div className="grid gap-2 rounded-2xl bg-plum/50 p-4 text-center text-xs text-lilac/75">
                <p>{camError}</p>
                <button
                  type="button"
                  onClick={() => fallbackFileRef.current?.click()}
                  className="mx-auto rounded-full bg-coral px-3.5 py-1.5 font-semibold text-ink"
                >
                  Выбрать фото вручную
                </button>
              </div>
            ) : (
              <div className="relative mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-2xl bg-black ring-1 ring-white/15">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  style={{
                    filter: activeFilterCss,
                    transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
                  }}
                  className="h-full w-full object-cover"
                />
                {maskId !== 'none' && (
                  <div className="pointer-events-none absolute inset-0 select-none">
                    {maskId === 'hearts' && (
                      <>
                        <span className="absolute left-[14%] top-[15%] text-3xl">❤️</span>
                        <span className="absolute right-[14%] top-[19%] text-3xl">💕</span>
                        <span className="absolute bottom-[15%] left-[12%] text-3xl">💖</span>
                        <span className="absolute bottom-[16%] right-[12%] text-3xl">❤️</span>
                      </>
                    )}
                    {maskId === 'cat' && (
                      <>
                        <span className="absolute left-[18%] top-[10%] text-4xl">🐱</span>
                        <span className="absolute right-[18%] top-[10%] text-4xl">🐱</span>
                        <span className="absolute bottom-[10%] left-1/2 -translate-x-1/2 text-2xl">🐾</span>
                      </>
                    )}
                    {maskId === 'glasses' && (
                      <span className="absolute left-1/2 top-[34%] -translate-x-1/2 text-6xl">🕶️</span>
                    )}
                    {maskId === 'stars' && (
                      <>
                        <span className="absolute left-[15%] top-[16%] text-3xl">✨</span>
                        <span className="absolute right-[15%] top-[15%] text-3xl">⭐</span>
                        <span className="absolute bottom-[15%] left-[16%] text-3xl">🌟</span>
                        <span className="absolute bottom-[15%] right-[16%] text-3xl">✨</span>
                      </>
                    )}
                    {maskId === 'crown' && (
                      <span className="absolute left-1/2 top-[7%] -translate-x-1/2 text-5xl">👑</span>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterId(f.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    filterId === f.id
                      ? 'bg-gold font-semibold text-ink'
                      : 'bg-white/5 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MASKS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMaskId(m.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    maskId === m.id
                      ? 'bg-coral font-semibold text-ink'
                      : 'bg-white/5 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {!camError && (
              <button
                type="button"
                disabled={vibeUploading}
                onClick={captureFromCamera}
                className={btn + ' flex items-center justify-center gap-2 py-2 text-sm'}
              >
                <Camera size={16} />
                <span>{vibeUploading ? 'Отправляю…' : 'Сфоткать и отправить'}</span>
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {VIBE_MODES.map((m) => {
            const active = myVibe.mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => saveVibe({ mode: m, battery: batteryDraft }, true)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                  active ? 'bg-coral font-semibold text-ink shadow-sm' : 'bg-ink/55 text-lilac/80 ring-1 ring-white/10 hover:text-lilac'
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </section>

      {(latestMine || latestPartner) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {latestPartner && (
            <div className="rounded-3xl bg-plum/60 p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-lilac/60">
                <span>Последняя запись партнёра ♥</span>
                <span>{new Date(latestPartner.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-3xl">{latestPartner.emoji || '💭'}</span>
                <p className="line-clamp-2 text-sm text-lilac">{latestPartner.body}</p>
              </div>
            </div>
          )}
          {latestMine && (
            <div className="rounded-3xl bg-plum/60 p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-lilac/60">
                <span>Твоя последняя запись</span>
                <span>{new Date(latestMine.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-3xl">{latestMine.emoji || '💭'}</span>
                <p className="line-clamp-2 text-sm text-lilac">{latestMine.body}</p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className={card + ' grid gap-3'}>
        <div className="flex flex-wrap gap-2">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              className={`rounded-full px-3 py-1 text-3xl transition ${emoji === e ? 'scale-110 bg-lilac/20 ring-2 ring-coral' : 'opacity-70 hover:opacity-100'}`}
            >
              {e}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => applyTag(tag)}
              className="rounded-full bg-ink/50 px-3 py-1 text-xs text-lilac/80 ring-1 ring-white/10 transition hover:bg-ink/80 hover:text-lilac"
            >
              + {tag}
            </button>
          ))}
        </div>

        <textarea
          className={inp}
          rows={3}
          placeholder="Что ты сейчас чувствуешь?"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className={btn} onClick={send} disabled={!body.trim() || sending}>
          {sending ? 'Отправляю…' : 'Отправить'}
        </button>
      </div>

      {moods.map((m, i) => {
        const mine = m.author === me;
        const prevDay = i > 0 ? dayLabel(moods[i - 1].created_at) : null;
        const curDay = dayLabel(m.created_at);
        const showDay = curDay !== prevDay;
        const loved = lovedIds.includes(m.id);

        return (
          <div key={m.id} className="grid gap-2">
            {showDay && (
              <div className="my-1 flex items-center gap-3 text-xs text-lilac/45">
                <span className="h-px flex-1 bg-white/10" />
                <span>{curDay}</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>
            )}
            <div className={`group flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <span className="text-4xl select-none">{m.emoji}</span>
              <div className={`relative max-w-[80%] rounded-3xl px-4 py-3 ${mine ? 'rounded-br-md bg-coral/90 text-ink' : 'rounded-bl-md bg-plum ring-1 ring-white/10'}`}>
                <p className="whitespace-pre-wrap">{m.body}</p>
                <div className={`mt-1.5 flex items-center justify-between gap-3 text-[11px] ${mine ? 'text-ink/65' : 'text-lilac/50'}`}>
                  <span>{new Date(m.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleLove(m.id)}
                      aria-label="Отметить сердечком"
                      className={`transition active:scale-125 ${loved ? 'scale-110 text-red-500' : 'opacity-65 hover:opacity-100'}`}
                    >
                      {loved ? '❤️' : '🤍'}
                    </button>
                    {mine && (
                      <button
                        type="button"
                        onClick={() => removeMood(m.id)}
                        aria-label="Удалить"
                        className="opacity-65 transition hover:opacity-100"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <img src={previewUrl} alt="" className="max-h-[85vh] max-w-[90vw] rounded-3xl object-contain ring-1 ring-white/20" />
        </div>
      )}
    </div>
  );
}