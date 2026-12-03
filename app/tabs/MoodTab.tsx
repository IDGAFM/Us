import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Check,
  Mic,
  Pencil,
  Radio,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { esc, notifyPartner } from '../../lib/notify';
import { sb } from '../../lib/supabase';
import { VoicePill } from '../components/VoicePill';
import { roomSocket, useLive } from '../shared/hooks';
import { formatSec, startCircleRecorder, startVoiceRecorder, type RecordedMedia } from '../shared/recorder';
import {
  FILTERS,
  LENSES,
  MASKS,
  drawStyledFrame,
  extractFaceGeometry,
  getFaceLandmarker,
  renderSourceToWebpBlob,
  smoothFace,
  type EffectParticle,
  type FaceGeometry,
  type FilterId,
  type LensId,
  type MaskId,
} from '../shared/tiktokMasks';
import { type Mood, type VibeEntry, type VibeMap } from '../shared/types';
import { btn, card, inp } from '../shared/ui';
import { urlCache } from '../shared/utils';

type LiveVibeMap = Record<string, VibeEntry>;
type VibeGroup = 'all' | 'love' | 'cozy' | 'mood' | 'together';

export const EMOJI = ['❤️', '🥰', '😘', '🥺', '🤗', '😴', '😢', '🔥', '💭'];
export const QUICK_TAGS = [
  'Скучаю 🥺',
  'Обнимаю 🤗',
  'Думаю о тебе 💭',
  'Хорошего дня ✨',
  'Устал(а) 😴',
  'Люблю ❤️',
];

const VIBE_GROUPS: { id: VibeGroup; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'love', label: '💕 Нежность' },
  { id: 'cozy', label: '🧸 Уют' },
  { id: 'mood', label: '🔋 Состояние' },
  { id: 'together', label: '🎮 Вместе' },
];

const VIBE_ITEMS: { label: string; group: Exclude<VibeGroup, 'all'> }[] = [
  { label: '🫂 Хочу обнимашек', group: 'love' },
  { label: '🥺 Хочу тебя рядом', group: 'love' },
  { label: '⏳ Почему время так тянется', group: 'love' },
  { label: '💭 Думаю о тебе', group: 'love' },
  { label: '💋 Срочно нужен поцелуй', group: 'love' },
  { label: '💔 Безумно скучаю', group: 'love' },
  { label: '🛌 Хочу уснуть вместе', group: 'cozy' },
  { label: '🫂 Просто полежать рядом', group: 'cozy' },
  { label: '😴 Вырубаюсь', group: 'cozy' },
  { label: '🍵 Пью чай и чиллю', group: 'cozy' },
  { label: '🥟 Завернулся в плед', group: 'cozy' },
  { label: '🪫 Устал(а)', group: 'mood' },
  { label: '🔇 Батарейка на нуле', group: 'mood' },
  { label: '🍜 Хочу вкусняшку', group: 'mood' },
  { label: '💻 В делах, но на связи', group: 'mood' },
  { label: '✨ На отличном вайбе', group: 'mood' },
  { label: '🎮 Готов играть', group: 'together' },
  { label: '🎬 Залипнуть в кино', group: 'together' },
  { label: '💬 Хочу поболтать', group: 'together' },
  { label: '📞 Созвонимся?', group: 'together' },
  { label: '🎧 Залипаю в музыку', group: 'together' },
];

export const VIBE_MODES = VIBE_ITEMS.map((item) => item.label) as unknown as readonly string[];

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

  const myVibe: VibeEntry = vibeMap[me] || { battery: 75, mode: VIBE_ITEMS[7].label, updatedAt: '' };
  const partnerVibeEntry = Object.entries(vibeMap).find(([uid]) => uid !== me);
  const partnerVibe: VibeEntry | null = partnerVibeEntry ? partnerVibeEntry[1] : null;

  useEffect(() => {
    const paths = [
      myVibe.photoPath,
      myVibe.videoPath,
      myVibe.voicePath,
      partnerVibe?.photoPath,
      partnerVibe?.videoPath,
      partnerVibe?.voicePath,
    ].filter((p): p is string => Boolean(p));

    if (!paths.length) return;
    let alive = true;
    (async () => {
      const { data } = await sb.storage.from('album').createSignedUrls(paths, 3600);
      (data || []).forEach((x) => {
        if (x.path && x.signedUrl) {
          const ver = encodeURIComponent(
            vibeMap[me]?.updatedAt || vibeMap[partnerVibeEntry?.[0] || '']?.updatedAt || '1'
          );
          const sep = x.signedUrl.includes('?') ? '&' : '?';
          urlCache.set(x.path, `${x.signedUrl}${sep}v=${ver}`);
        }
      });
      if (alive) bumpUrls((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [
    myVibe.photoPath,
    myVibe.videoPath,
    myVibe.voicePath,
    myVibe.updatedAt,
    partnerVibe?.photoPath,
    partnerVibe?.videoPath,
    partnerVibe?.voicePath,
    partnerVibe?.updatedAt,
    me,
    vibeMap,
    partnerVibeEntry,
  ]);

  const [batteryDraft, setBatteryDraft] = useState(myVibe.battery);
  const [vibeUploading, setVibeUploading] = useState(false);
  const [vibeGroup, setVibeGroup] = useState<VibeGroup>('all');
  const [previewData, setPreviewData] = useState<{
    url: string;
    kind: 'image' | 'video';
    caption?: string;
    who: string;
  } | null>(null);

  const [editingCaption, setEditingCaption] = useState(false);
  const [inlineCaptionDraft, setInlineCaptionDraft] = useState(myVibe.caption || '');

  // Камера: режим фото или видео-кружок
  const [camOpen, setCamOpen] = useState(false);
  const [camMode, setCamMode] = useState<'photo' | 'circle'>('photo');
  const [circleRecording, setCircleRecording] = useState(false);
  const [circleElapsed, setCircleElapsed] = useState(0);
  const circleRecRef = useRef<Awaited<ReturnType<typeof startCircleRecorder>> | null>(null);

  // Голосовое в вайб-чек
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceElapsed, setVoiceElapsed] = useState(0);
  const voiceRecRef = useRef<Awaited<ReturnType<typeof startVoiceRecorder>> | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [filterId, setFilterId] = useState<FilterId>('tiktok_beauty');
  const [lensId, setLensId] = useState<LensId>('none');
  const [maskId, setMaskId] = useState<MaskId>('face_kisses');
  const [photoCaptionDraft, setPhotoCaptionDraft] = useState('');
  const [camError, setCamError] = useState<string | null>(null);
  const [faceTracked, setFaceTracked] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackFileRef = useRef<HTMLInputElement>(null);
  const latestFaceRef = useRef<FaceGeometry | null>(null);
  const particlesRef = useRef<EffectParticle[]>([]);
  const filterRef = useRef<FilterId>(filterId);
  const lensRef = useRef<LensId>(lensId);
  const maskRef = useRef<MaskId>(maskId);
  const facingRef = useRef<'user' | 'environment'>(facingMode);

  filterRef.current = filterId;
  lensRef.current = lensId;
  maskRef.current = maskId;
  facingRef.current = facingMode;

  useEffect(() => {
    particlesRef.current = [];
  }, [maskId]);

  useEffect(() => {
    setBatteryDraft(myVibe.battery);
  }, [myVibe.battery]);

  useEffect(() => {
    if (!editingCaption) {
      setInlineCaptionDraft(myVibe.caption || '');
    }
  }, [myVibe.caption, editingCaption]);

  const stopCamera = () => {
    circleRecRef.current?.cancel();
    circleRecRef.current = null;
    setCircleRecording(false);
    setCircleElapsed(0);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!camOpen) {
      stopCamera();
      latestFaceRef.current = null;
      particlesRef.current = [];
      setFaceTracked(false);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let landmarker: any = null;
    let lastDetectTs = 0;
    let lastTrackedState = false;

    setCamError(null);
    setPhotoCaptionDraft(myVibe.caption || '');

    getFaceLandmarker()
      .then((lm) => {
        if (!cancelled) landmarker = lm;
      })
      .catch(() => {});

    const renderLoop = () => {
      if (cancelled) return;
      const vid = videoRef.current;
      const canvas = liveCanvasRef.current;

      if (vid && canvas && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        const w = canvas.width;
        const h = canvas.height;
        const srcW = vid.videoWidth;
        const srcH = vid.videoHeight;
        const mirror = facingRef.current === 'user';

        const now = performance.now();
        if (landmarker && now - lastDetectTs > 28) {
          lastDetectTs = now;
          try {
            const res = landmarker.detectForVideo(vid, now);
            const coverScale = Math.max(w / srcW, h / srcH);
            const drawW = srcW * coverScale;
            const drawH = srcH * coverScale;
            const offsetX = (w - drawW) / 2;
            const offsetY = (h - drawH) / 2;
            const geo = extractFaceGeometry(res, offsetX, offsetY, drawW, drawH, mirror);
            if (geo) {
              latestFaceRef.current = smoothFace(latestFaceRef.current, geo);
              if (!lastTrackedState) {
                lastTrackedState = true;
                setFaceTracked(true);
              }
            } else if (lastTrackedState) {
              lastTrackedState = false;
              setFaceTracked(false);
            }
          } catch {}
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawStyledFrame(
            ctx,
            vid,
            srcW,
            srcH,
            w,
            h,
            filterRef.current,
            lensRef.current,
            maskRef.current,
            mirror,
            latestFaceRef.current,
            particlesRef.current
          );
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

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
        rafId = requestAnimationFrame(renderLoop);
      } catch (err: any) {
        if (!cancelled) {
          setCamError(err?.message || 'Не удалось открыть камеру');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [camOpen, facingMode]);

  useEffect(() => {
    return () => {
      stopCamera();
      voiceRecRef.current?.cancel();
    };
  }, []);

  const saveVibe = async (patch: Partial<VibeEntry>, notify = false) => {
    const nextBattery = patch.battery ?? myVibe.battery;
    const nextMode = patch.mode ?? myVibe.mode;
    const nextPhoto = 'photoPath' in patch ? patch.photoPath : myVibe.photoPath;
    const nextVideo = 'videoPath' in patch ? patch.videoPath : myVibe.videoPath;
    const nextCaption = 'caption' in patch ? patch.caption : myVibe.caption;
    const nextVoice = 'voicePath' in patch ? patch.voicePath : myVibe.voicePath;
    const nextVoiceDur = 'voiceDur' in patch ? patch.voiceDur : myVibe.voiceDur;

    const next: LiveVibeMap = {
      ...vibeMap,
      [me]: {
        battery: nextBattery,
        mode: nextMode,
        photoPath: nextPhoto,
        videoPath: nextVideo,
        caption: nextCaption,
        voicePath: nextVoice,
        voiceDur: nextVoiceDur,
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
      if (myVibe.videoPath) {
        await sb.storage.from('album').remove([myVibe.videoPath]).catch(() => {});
        urlCache.delete(myVibe.videoPath);
      }
      urlCache.delete(path);
      const cleanCap = photoCaptionDraft.trim();
      await saveVibe({
        photoPath: path,
        videoPath: undefined,
        battery: batteryDraft,
        caption: cleanCap || undefined,
      });
      notifyPartner(
        me,
        cleanCap
          ? `📸 <b>Прилетело новое живое фото</b> в вайб-чеке:\n«${esc(cleanCap)}»`
          : '📸 <b>Прилетело новое живое фото</b> в вайб-чеке!'
      );
      setCamOpen(false);
    } catch (err: any) {
      alert('Не удалось отправить фото: ' + (err?.message || 'ошибка'));
    }
    setVibeUploading(false);
  };

  const uploadCircleMedia = async (rec: RecordedMedia) => {
    setVibeUploading(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `vibe/circle_${safeUid}.${rec.ext}`;
      const up = await sb.storage.from('album').upload(path, rec.blob, {
        contentType: rec.mimeType,
        upsert: true,
        cacheControl: '30',
      });
      if (up.error) throw up.error;
      if (myVibe.photoPath) {
        await sb.storage.from('album').remove([myVibe.photoPath]).catch(() => {});
        urlCache.delete(myVibe.photoPath);
      }
      urlCache.delete(path);
      const cleanCap = photoCaptionDraft.trim();
      await saveVibe({
        videoPath: path,
        photoPath: undefined,
        battery: batteryDraft,
        caption: cleanCap || undefined,
      });
      notifyPartner(
        me,
        cleanCap
          ? `🎥 <b>Прилетел видео-кружочек</b> в вайб-чеке (${rec.duration} сек):\n«${esc(cleanCap)}»`
          : `🎥 <b>Прилетел видео-кружочек</b> в вайб-чеке (${rec.duration} сек)!`
      );
      setCamOpen(false);
    } catch (err: any) {
      alert('Не удалось отправить кружочек: ' + (err?.message || 'ошибка'));
    }
    setVibeUploading(false);
  };

  const toggleCircleRecord = async () => {
    if (vibeUploading) return;
    if (circleRecording) {
      const ctrl = circleRecRef.current;
      circleRecRef.current = null;
      setCircleRecording(false);
      setCircleElapsed(0);
      const res = await ctrl?.stop();
      if (res) await uploadCircleMedia(res);
      return;
    }

    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    try {
      setCircleElapsed(0);
      const ctrl = await startCircleRecorder(
        canvas,
        8,
        (sec) => setCircleElapsed(sec),
        (autoRes) => {
          circleRecRef.current = null;
          setCircleRecording(false);
          setCircleElapsed(0);
          if (autoRes) void uploadCircleMedia(autoRes);
        }
      );
      circleRecRef.current = ctrl;
      setCircleRecording(true);
    } catch (err: any) {
      alert(err?.message || 'Не удалось начать запись кружочка');
    }
  };

  const uploadVibeVoice = async (rec: RecordedMedia) => {
    setVibeUploading(true);
    try {
      const safeUid = (me || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `vibe/voice_${safeUid}.${rec.ext}`;
      const up = await sb.storage.from('album').upload(path, rec.blob, {
        contentType: rec.mimeType,
        upsert: true,
        cacheControl: '30',
      });
      if (up.error) throw up.error;
      urlCache.delete(path);
      await saveVibe({
        voicePath: path,
        voiceDur: rec.duration,
        battery: batteryDraft,
      });
      notifyPartner(me, `🎙️ <b>Новое голосовое в вайб-чеке</b> (${rec.duration} сек)`);
    } catch (err: any) {
      alert('Не удалось отправить голосовое: ' + (err?.message || 'ошибка'));
    }
    setVibeUploading(false);
  };

  const toggleVibeVoice = async () => {
    if (vibeUploading) return;
    if (voiceRecording) {
      const ctrl = voiceRecRef.current;
      voiceRecRef.current = null;
      setVoiceRecording(false);
      setVoiceElapsed(0);
      const res = await ctrl?.stop();
      if (res) await uploadVibeVoice(res);
      return;
    }

    try {
      setVoiceElapsed(0);
      const ctrl = await startVoiceRecorder(
        12,
        (sec) => setVoiceElapsed(sec),
        (autoRes) => {
          voiceRecRef.current = null;
          setVoiceRecording(false);
          setVoiceElapsed(0);
          if (autoRes) void uploadVibeVoice(autoRes);
        }
      );
      voiceRecRef.current = ctrl;
      setVoiceRecording(true);
    } catch (err: any) {
      alert(err?.message || 'Не удалось получить доступ к микрофону');
    }
  };

  const removeVibeVoice = async () => {
    if (!myVibe.voicePath || vibeUploading) return;
    setVibeUploading(true);
    try {
      await sb.storage.from('album').remove([myVibe.voicePath]).catch(() => {});
      urlCache.delete(myVibe.voicePath);
      await saveVibe({ voicePath: undefined, voiceDur: undefined });
    } finally {
      setVibeUploading(false);
    }
  };

  const captureFromCamera = async () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight || vibeUploading) return;

    const blob = await renderSourceToWebpBlob(
      vid,
      vid.videoWidth,
      vid.videoHeight,
      filterId,
      lensId,
      maskId,
      facingMode === 'user',
      latestFaceRef.current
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
      lensId,
      maskId,
      false,
      null
    );
    URL.revokeObjectURL(objectUrl);
    await uploadVibeBlob(blob);
  };

  const removeLiveMedia = async () => {
    if ((!myVibe.photoPath && !myVibe.videoPath) || vibeUploading) return;
    setVibeUploading(true);
    const toRemove = [myVibe.photoPath, myVibe.videoPath].filter((x): x is string => Boolean(x));
    await sb.storage.from('album').remove(toRemove).catch(() => {});
    toRemove.forEach((p) => urlCache.delete(p));
    await saveVibe({ photoPath: undefined, videoPath: undefined, caption: undefined });
    setEditingCaption(false);
    setVibeUploading(false);
  };

  const saveInlineCaption = async () => {
    const clean = inlineCaptionDraft.trim();
    setEditingCaption(false);
    if (clean === (myVibe.caption || '')) return;
    await saveVibe({ caption: clean || undefined });
    if (clean) {
      notifyPartner(me, `✍️ <b>Подпись в вайб-чеке:</b>\n«${esc(clean)}»`);
    }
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
      try {
        localStorage.setItem('mood-loved', JSON.stringify(next));
      } catch {}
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
    if (error) {
      alert('Не отправилось: ' + error.message);
      return;
    }
    setBody('');
    await reload();
    roomSocket.broadcastSync('moods');
    notifyPartner(me, `${emoji || '💭'} <b>Новое настроение:</b>\n${esc(txt)}`);
  };

  const removeMood = async (id: string) => {
    if (!confirm('Удалить эту запись?')) return;
    const { error } = await sb.from('moods').delete().eq('id', id);
    if (error) {
      alert('Не удалилось: ' + error.message);
      return;
    }
    await reload();
    roomSocket.broadcastSync('moods');
  };

  const latestMine = moods.find((m) => m.author === me);
  const latestPartner = moods.find((m) => m.author !== me);

  const partnerPhotoUrl = partnerVibe?.photoPath ? urlCache.get(partnerVibe.photoPath) : undefined;
  const partnerVideoUrl = partnerVibe?.videoPath ? urlCache.get(partnerVibe.videoPath) : undefined;
  const partnerVoiceUrl = partnerVibe?.voicePath ? urlCache.get(partnerVibe.voicePath) : undefined;

  const myPhotoUrl = myVibe.photoPath ? urlCache.get(myVibe.photoPath) : undefined;
  const myVideoUrl = myVibe.videoPath ? urlCache.get(myVibe.videoPath) : undefined;
  const myVoiceUrl = myVibe.voicePath ? urlCache.get(myVibe.voicePath) : undefined;
  const hasMyVisual = Boolean(myVideoUrl || myPhotoUrl);

  const visibleModes = useMemo(
    () => (vibeGroup === 'all' ? VIBE_ITEMS : VIBE_ITEMS.filter((item) => item.group === vibeGroup)),
    [vibeGroup]
  );

  const activeMaskHint = useMemo(
    () => MASKS.find((m) => m.id === maskId)?.hint,
    [maskId]
  );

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
          {/* Карточка партнёра */}
          <div className="flex flex-col justify-between gap-2.5 overflow-hidden rounded-2xl bg-ink/60 p-3.5 ring-1 ring-coral/30">
            <div className="flex items-center justify-between gap-2 text-[11px] text-lilac/60">
              <span className="font-semibold text-coral">Партнёр ♥</span>
              <span className="truncate">{partnerVibe?.updatedAt ? agoLabel(partnerVibe.updatedAt) : 'ещё не отметил'}</span>
            </div>
            {partnerVibe ? (
              <>
                <div className="flex items-center gap-3">
                  {partnerVideoUrl ? (
                    <div
                      onClick={() =>
                        setPreviewData({
                          url: partnerVideoUrl,
                          kind: 'video',
                          caption: partnerVibe.caption,
                          who: 'Партнёр ♥',
                        })
                      }
                      className="relative h-20 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-full ring-2 ring-coral/60 shadow-md"
                    >
                      <video
                        src={partnerVideoUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : partnerPhotoUrl ? (
                    <div
                      onClick={() =>
                        setPreviewData({
                          url: partnerPhotoUrl,
                          kind: 'image',
                          caption: partnerVibe.caption,
                          who: 'Партнёр ♥',
                        })
                      }
                      className="relative h-20 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl ring-1 ring-coral/40"
                    >
                      <img
                        src={partnerPhotoUrl}
                        alt="Живое фото партнёра"
                        className="h-full w-full object-cover"
                      />
                      {partnerVibe.caption && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-1.5 pb-1 pt-2.5 text-center text-[10px] font-medium leading-tight text-white line-clamp-2">
                          {partnerVibe.caption}
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div className="grid min-w-0 flex-1 gap-2">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-lilac">
                      {partnerVibe.mode}
                    </p>
                    {partnerVibe.caption && (
                      <p className="truncate text-xs text-lilac/75">
                        «{partnerVibe.caption}»
                      </p>
                    )}
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-all"
                          style={{ width: `${partnerVibe.battery}%` }}
                        />
                      </div>
                      <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-gold">
                        {partnerVibe.battery}%
                      </span>
                    </div>
                  </div>
                </div>

                {partnerVibe.voicePath && (
                  <VoicePill url={partnerVoiceUrl} duration={partnerVibe.voiceDur} accent="coral" />
                )}
              </>
            ) : (
              <p className="my-auto py-4 text-xs text-lilac/45">Ждём статус от второй половинки…</p>
            )}
          </div>

          {/* Моя карточка */}
          <div className="flex flex-col justify-between gap-2.5 overflow-hidden rounded-2xl bg-ink/60 p-3.5 ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-2 text-[11px] text-lilac/60">
              <span className="shrink-0 font-semibold text-lilac">Твой вайб</span>
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={toggleVibeVoice}
                  title="Записать голосовое до 12 сек"
                  className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 transition disabled:opacity-45 ${
                    voiceRecording
                      ? 'animate-pulse bg-red-500 text-white ring-red-400'
                      : 'bg-gold/15 text-gold ring-gold/40 hover:bg-gold/25'
                  }`}
                >
                  {voiceRecording ? <Square size={10} className="fill-white" /> : <Mic size={11} />}
                  <span>{voiceRecording ? formatSec(voiceElapsed) : 'ГС'}</span>
                </button>

                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={() => setCamOpen((o) => !o)}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-coral/20 px-2.5 py-0.5 text-[11px] font-semibold text-coral ring-1 ring-coral/40 transition hover:bg-coral/30 disabled:opacity-45"
                >
                  <Camera size={12} />
                  <span>{camOpen ? 'Закрыть' : hasMyVisual ? 'Переснять' : 'Камера'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {hasMyVisual && (
                <div
                  className={`relative h-20 w-20 shrink-0 overflow-hidden ${
                    myVideoUrl ? 'rounded-full ring-2 ring-gold/60' : 'rounded-2xl ring-1 ring-white/20'
                  }`}
                >
                  {myVideoUrl ? (
                    <video
                      src={myVideoUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      onClick={() =>
                        setPreviewData({
                          url: myVideoUrl,
                          kind: 'video',
                          caption: myVibe.caption,
                          who: 'Твой кружочек',
                        })
                      }
                      className="h-full w-full cursor-zoom-in object-cover"
                    />
                  ) : (
                    <img
                      src={myPhotoUrl}
                      alt="Твоё живое фото"
                      onClick={() =>
                        setPreviewData({
                          url: myPhotoUrl!,
                          kind: 'image',
                          caption: myVibe.caption,
                          who: 'Твой снимок',
                        })
                      }
                      className="h-full w-full cursor-zoom-in object-cover"
                    />
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeLiveMedia();
                    }}
                    title="Убрать фото/кружок"
                    className={`absolute z-10 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-white/85 backdrop-blur-xs transition hover:bg-coral hover:text-ink ${
                      myVideoUrl ? 'right-1.5 top-1.5' : 'right-1 top-1'
                    }`}
                  >
                    <X size={11} />
                  </button>

                  {!myVideoUrl && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingCaption((v) => !v);
                      }}
                      title="Изменить подпись"
                      className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-1.5 pb-1 pt-2.5 text-center text-[10px] font-medium leading-tight text-white/95 transition hover:text-gold"
                    >
                      {myVibe.caption ? (
                        <span className="line-clamp-2 break-words">{myVibe.caption}</span>
                      ) : (
                        <>
                          <Pencil size={9} className="shrink-0 text-gold" />
                          <span>подпись</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              <div className="grid min-w-0 flex-1 gap-2">
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-gold">
                  {myVibe.mode}
                </p>

                {hasMyVisual && editingCaption && (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <input
                      value={inlineCaptionDraft}
                      maxLength={60}
                      autoFocus
                      onChange={(e) => setInlineCaptionDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          saveInlineCaption();
                        } else if (e.key === 'Escape') {
                          setEditingCaption(false);
                        }
                      }}
                      placeholder="Подпись…"
                      className={inp + ' min-w-0 flex-1 !px-2.5 !py-1 text-xs'}
                    />
                    <button
                      type="button"
                      onClick={saveInlineCaption}
                      className="shrink-0 rounded-xl bg-coral p-1.5 text-ink"
                    >
                      <Check size={12} />
                    </button>
                  </div>
                )}

                {hasMyVisual && !editingCaption && (
                  <button
                    type="button"
                    onClick={() => setEditingCaption(true)}
                    className="flex min-w-0 items-center gap-1 text-left text-xs text-lilac/70 transition hover:text-lilac"
                  >
                    <Pencil size={10} className="shrink-0 text-gold" />
                    <span className="truncate">
                      {myVibe.caption ? `«${myVibe.caption}»` : 'добавить подпись'}
                    </span>
                  </button>
                )}

                <div className="flex min-w-0 items-center gap-2">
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
                    className="min-w-0 flex-1 cursor-pointer accent-[#FF7A93]"
                  />
                  <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-lilac">
                    {batteryDraft}%
                  </span>
                </div>
              </div>
            </div>

            {myVibe.voicePath && (
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <VoicePill url={myVoiceUrl} duration={myVibe.voiceDur} accent="gold" />
                </div>
                <button
                  type="button"
                  onClick={removeVibeVoice}
                  title="Удалить голосовое"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/5 text-lilac/55 hover:text-coral"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Живая камера: ТТ AR-маски, WebGL-бьюти и видео-кружочки */}
        {camOpen && (
          <div className="grid gap-3 rounded-2xl bg-ink/80 p-3.5 ring-1 ring-coral/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
                <button
                  type="button"
                  disabled={circleRecording}
                  onClick={() => setCamMode('photo')}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    camMode === 'photo' ? 'bg-coral text-ink' : 'text-lilac/70 hover:text-lilac'
                  }`}
                >
                  <Camera size={12} />
                  <span>Фото</span>
                </button>
                <button
                  type="button"
                  disabled={circleRecording}
                  onClick={() => setCamMode('circle')}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    camMode === 'circle' ? 'bg-gold text-ink' : 'text-lilac/70 hover:text-lilac'
                  }`}
                >
                  <Video size={12} />
                  <span>Кружок 8с</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {maskId !== 'none' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      faceTracked
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
                        : 'bg-white/5 text-lilac/55'
                    }`}
                  >
                    {faceTracked ? 'ТТ AR ✓' : 'Ищу лицо…'}
                  </span>
                )}
                <button
                  type="button"
                  disabled={circleRecording}
                  onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                  className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 hover:text-lilac"
                >
                  <RefreshCw size={11} />
                  <span>{facingMode === 'user' ? 'Фронт' : 'Тыл'}</span>
                </button>
                {camMode === 'photo' && (
                  <button
                    type="button"
                    onClick={() => fallbackFileRef.current?.click()}
                    className="flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/80 ring-1 ring-white/15 hover:text-lilac"
                  >
                    <Upload size={11} />
                    <span>Файл</span>
                  </button>
                )}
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
              <div
                className={`relative mx-auto aspect-square w-full max-w-[270px] overflow-hidden bg-black transition-all ${
                  camMode === 'circle'
                    ? circleRecording
                      ? 'rounded-full ring-4 ring-red-500/80 shadow-[0_0_30px_rgba(239,68,68,0.45)]'
                      : 'rounded-full ring-2 ring-gold/60'
                    : 'rounded-2xl ring-1 ring-white/15'
                }`}
              >
                <video ref={videoRef} playsInline muted className="hidden" />
                <canvas
                  ref={liveCanvasRef}
                  width={640}
                  height={640}
                  className="h-full w-full object-cover"
                />
                {circleRecording ? (
                  <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs font-bold tabular-nums text-red-400 backdrop-blur-sm">
                    ● {formatSec(circleElapsed)} / 0:08
                  </div>
                ) : (
                  activeMaskHint && (
                    <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-center">
                      <span className="rounded-full bg-black/65 px-3 py-1 text-center text-[11px] font-medium text-gold backdrop-blur-sm ring-1 ring-gold/30">
                        {activeMaskHint}
                      </span>
                    </div>
                  )
                )}
                {photoCaptionDraft.trim() && camMode === 'photo' && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-black/65 px-3 py-1.5 text-center text-xs font-medium text-white backdrop-blur-sm ring-1 ring-white/15">
                    {photoCaptionDraft.trim()}
                  </div>
                )}
              </div>
            )}

            <input
              value={photoCaptionDraft}
              maxLength={60}
              onChange={(e) => setPhotoCaptionDraft(e.target.value)}
              placeholder="Подпись (например: сонный после пар)…"
              className={inp + ' !py-2 text-xs'}
            />

            {/* Популярные маски из TikTok */}
            <div className="grid gap-1">
              <span className="text-[10px] font-medium uppercase tracking-wider text-lilac/45">
                Маски TikTok
              </span>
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
            </div>

            {/* Бьюти и цветокор */}
            <div className="grid gap-1">
              <span className="text-[10px] font-medium uppercase tracking-wider text-lilac/45">
                Бьюти и фильтры
              </span>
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
            </div>

            {/* Линзы / эффекты камеры */}
            <div className="grid gap-1">
              <span className="text-[10px] font-medium uppercase tracking-wider text-lilac/45">
                Линзы
              </span>
              <div className="flex flex-wrap gap-1.5">
                {LENSES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLensId(l.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      lensId === l.id
                        ? 'bg-white/20 font-semibold text-gold ring-1 ring-gold/50'
                        : 'bg-white/5 text-lilac/75 ring-1 ring-white/10 hover:text-lilac'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {!camError && (
              camMode === 'photo' ? (
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={captureFromCamera}
                  className={btn + ' flex items-center justify-center gap-2 py-2 text-sm'}
                >
                  <Camera size={16} />
                  <span>{vibeUploading ? 'Отправляю…' : 'Сфоткать и отправить'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={vibeUploading}
                  onClick={toggleCircleRecord}
                  className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold transition active:scale-95 disabled:opacity-45 ${
                    circleRecording
                      ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
                      : 'bg-gold text-ink shadow-md shadow-gold/20'
                  }`}
                >
                  {circleRecording ? (
                    <>
                      <Square size={15} className="fill-white" />
                      <span>Остановить и отправить ({formatSec(circleElapsed)})</span>
                    </>
                  ) : (
                    <>
                      <Video size={16} />
                      <span>{vibeUploading ? 'Загружаю кружочек…' : 'Записать кружочек (до 8 сек)'}</span>
                    </>
                  )}
                </button>
              )
            )}
          </div>
        )}

        {/* Категории и варианты статусов вайб-чека */}
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-1">
            {VIBE_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setVibeGroup(g.id)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] transition ${
                  vibeGroup === g.id
                    ? 'bg-white/15 font-semibold text-gold'
                    : 'text-lilac/55 hover:text-lilac'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleModes.map((item) => {
              const active = myVibe.mode === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => saveVibe({ mode: item.label, battery: batteryDraft }, true)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    active
                      ? 'bg-coral font-semibold text-ink shadow-sm'
                      : 'bg-ink/55 text-lilac/80 ring-1 ring-white/10 hover:text-lilac'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {(latestMine || latestPartner) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {latestPartner && (
            <div className="rounded-3xl bg-plum/60 p-4 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between text-xs text-lilac/60">
                <span>Последняя запись партнёра ♥</span>
                <span>
                  {new Date(latestPartner.created_at).toLocaleTimeString('ru-RU', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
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
                <span>
                  {new Date(latestMine.created_at).toLocaleTimeString('ru-RU', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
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
              className={`rounded-full px-3 py-1 text-3xl transition ${
                emoji === e ? 'scale-110 bg-lilac/20 ring-2 ring-coral' : 'opacity-70 hover:opacity-100'
              }`}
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
              <span className="select-none text-4xl">{m.emoji}</span>
              <div
                className={`relative max-w-[80%] rounded-3xl px-4 py-3 ${
                  mine
                    ? 'rounded-br-md bg-coral/90 text-ink'
                    : 'rounded-bl-md bg-plum ring-1 ring-white/10'
                }`}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                <div
                  className={`mt-1.5 flex items-center justify-between gap-3 text-[11px] ${
                    mine ? 'text-ink/65' : 'text-lilac/50'
                  }`}
                >
                  <span>
                    {new Date(m.created_at).toLocaleString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleLove(m.id)}
                      aria-label="Отметить сердечком"
                      className={`transition active:scale-125 ${
                        loved ? 'scale-110 text-red-500' : 'opacity-65 hover:opacity-100'
                      }`}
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

      {/* Просмотр фото или видео-кружочка со звуком */}
      {previewData && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewData(null)}
        >
          <div className="grid max-w-[90vw] justify-items-center gap-3" onClick={(e) => e.stopPropagation()}>
            {previewData.kind === 'video' ? (
              <div className="h-72 w-72 overflow-hidden rounded-full ring-2 ring-coral/70 shadow-2xl sm:h-80 sm:w-80">
                <video
                  src={previewData.url}
                  autoPlay
                  loop
                  controls
                  playsInline
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <img
                src={previewData.url}
                alt=""
                className="max-h-[75vh] max-w-[90vw] rounded-3xl object-contain ring-1 ring-white/20"
              />
            )}
            {previewData.caption && (
              <div className="rounded-2xl bg-plum/95 px-4 py-2 text-center text-sm text-lilac ring-1 ring-coral/40">
                <span className="mr-1.5 text-xs text-coral">{previewData.who}:</span>
                <span className="font-medium">{previewData.caption}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}