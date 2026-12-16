import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Camera, Check, ImagePlus, RefreshCw, Timer, X } from 'lucide-react';
import { renderPetBitmap, type PetLook } from '../../pets/petBitmap';
import { CELL, SHOTS, WIDE, gridOf } from './types';
import { EFFECTS, FILTERS, applyFilter, drawEffect, type EffectId, type FilterId } from './filters';
import { notifyError } from '../../../components/Feedback';

export interface Shot {
  blob: Blob;
  bmp: ImageBitmap;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function BmpView({ bmp, className, style }: { bmp: ImageBitmap | null; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !bmp) return;
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d')?.drawImage(bmp, 0, 0);
  }, [bmp]);
  return <canvas ref={ref} className={className} style={style} />;
}

interface PetOverlay {
  bmp: ImageBitmap;
  side: 'left' | 'right';
}
const PET_W = 0.46; // ширина питомца в долях высоты кадра
const PET_PAD = 0.02;

type Side = 'left' | 'right' | 'both';

/** Размер кадра в пикселях: квадрат для клетки в две колонки, широкий — для одной. */
function frameSize(side: Side, frames: number, cols: number): [number, number] {
  if (side !== 'both' || cols === 2) return [720, 720];
  return [1080, Math.round((1080 * gridOf('together', 1, frames).rowH) / WIDE)];
}

/** Обрезает источник по центру под нужные пропорции. Фильтры накладываются позже, их можно менять. */
function cropFrame(src: CanvasImageSource, sw: number, sh: number, [W, H]: [number, number], mirror: boolean): HTMLCanvasElement | null {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const k = Math.max(W / sw, H / sh);
  if (mirror) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, (sw - W / k) / 2, (sh - H / k) / 2, W / k, H / k, 0, 0, W, H);
  return cv;
}

/** Готовый кадр: фото + фильтр + эффект + питомец. */
function compose(raw: HTMLCanvasElement, filter: FilterId, effect: EffectId, pet: PetOverlay | null): HTMLCanvasElement {
  const { width: W, height: H } = raw;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(raw, 0, 0);
  applyFilter(ctx, W, H, filter);
  drawEffect(ctx, W, H, effect);
  if (pet) {
    // на расстоянии питомец стоит у «шва» ленты, так он оказывается между вами
    const pw = H * PET_W;
    const ph = (pw * pet.bmp.height) / pet.bmp.width;
    ctx.drawImage(pet.bmp, pet.side === 'left' ? W - pw - H * PET_PAD : H * PET_PAD, H - ph - H * PET_PAD, pw, ph);
  }
  return cv;
}

function CanvasView({ source, className }: { source: HTMLCanvasElement; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = source.width;
    c.height = source.height;
    c.getContext('2d')?.drawImage(source, 0, 0);
  }, [source]);
  return <canvas ref={ref} className={className} />;
}

/**
 * Живое превью на canvas: та же обрезка и тот же фильтр, что и в готовом кадре.
 * Само <video> прозрачное: iOS умеет рисовать его в контейнере лишь частично.
 */
function LiveView({ video, size, mirror, filter, className }: { video: RefObject<HTMLVideoElement | null>; size: [number, number]; mirror: boolean; filter: FilterId; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [w, h] = size;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // меньше кадра, чтобы фильтр успевал считаться на телефоне
    c.width = CELL * (w > h ? 2 : 1);
    c.height = Math.round((c.width * h) / w);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const v = video.current;
      if (!v || !v.videoWidth || now - last < 40) return;
      last = now;
      const frame = cropFrame(v, v.videoWidth, v.videoHeight, [c.width, c.height], mirror);
      if (!frame) return;
      ctx.drawImage(frame, 0, 0);
      applyFilter(ctx, c.width, c.height, filter);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [video, w, h, mirror, filter]);
  return <canvas ref={ref} className={className} />;
}

/** Эффект поверх живого видео — тем же кодом, что и в готовом кадре. */
function EffectView({ effect, size, className }: { effect: EffectId; size: [number, number]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [w, h] = size;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) drawEffect(ctx, w, h, effect);
  }, [effect, w, h]);
  return <canvas ref={ref} className={className} />;
}

interface Props {
  /** left — начинаем ленту, right — отвечаем, both — мы вместе, оба в одном кадре. */
  side: Side;
  /** Сколько кадров снимаем. */
  frames?: number;
  /** Колонок в ленте: от этого зависят пропорции кадра. */
  cols?: 1 | 2;
  /** Кадры партнёра для «стыковки» (пусто, если снимаем первыми). */
  ghost: (ImageBitmap | null)[];
  /** Питомец пары (в актуальном окрасе и одежде) — можно поставить рядом на снимке. */
  pet?: PetLook | null;
  onDone: (shots: Shot[]) => void;
  onCancel: () => void;
}

export function Capture({ side, frames = SHOTS, cols = 1, ghost, pet, onDone, onCancel }: Props) {
  const together = side === 'both';
  const size = frameSize(side, frames, cols);
  const aspect = `${size[0]} / ${size[1]}`;
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const token = useRef(0);

  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const facingRef = useRef(facing);
  facingRef.current = facing;
  const [ready, setReady] = useState(false);
  const [camErr, setCamErr] = useState('');
  const [restart, setRestart] = useState(0);
  const [filter, setFilter] = useState<FilterId>('none');
  const [effect, setEffect] = useState<EffectId>('none');
  const [delay, setDelay] = useState(together ? 5 : 3);
  const delayRef = useRef(delay);
  delayRef.current = delay;
  const [saving, setSaving] = useState(false);
  const [petBmp, setPetBmp] = useState<ImageBitmap | null>(null);
  const [withPet, setWithPet] = useState(true);
  const petSide = side === 'right' ? 'right' : 'left';
  const petKey = pet ? `${pet.species}|${pet.coat}|${pet.accessory}|${pet.outfit}|${pet.stage}` : '';
  useEffect(() => {
    if (!pet) {
      setPetBmp(null);
      return;
    }
    let alive = true;
    void renderPetBitmap(pet).then((b) => alive && setPetBmp(b));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [petKey]);

  const [raws, setRaws] = useState<(HTMLCanvasElement | null)[]>(() => Array(frames).fill(null));
  const shots = useMemo(
    () => raws.map((r) => (r ? compose(r, filter, effect, withPet && petBmp ? { bmp: petBmp, side: petSide } : null) : null)),
    [raws, filter, effect, withPet, petBmp, petSide],
  );
  const [cur, setCur] = useState(0);
  const [count, setCount] = useState(0);
  const [flash, setFlash] = useState(false);
  const [running, setRunning] = useState(false);

  // ───── камера ─────
  useEffect(() => {
    let dead = false;
    (async () => {
      setReady(false);
      setCamErr('');
      streamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (dead) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = s;
        const v = videoRef.current;
        if (v) {
          v.srcObject = s;
          await v.play().catch(() => {});
        }
        setReady(true);
      } catch {
        if (!dead) setCamErr('Нет доступа к камере. Разреши камеру в настройках браузера/приложения или сними кадры через телефон кнопкой ниже.');
      }
    })();
    return () => {
      dead = true;
    };
  }, [facing, restart]);

  // вернулись в приложение — перезапускаем камеру, если iOS её заглушила
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      const alive = streamRef.current?.getTracks().some((t) => t.readyState === 'live');
      if (!alive) setRestart((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(
    () => () => {
      token.current++;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  // ───── съёмка ─────
  const grab = (): HTMLCanvasElement | null => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    return cropFrame(v, v.videoWidth, v.videoHeight, size, facingRef.current === 'user');
  };

  const run = async (list: number[]) => {
    const t = ++token.current;
    setRunning(true);
    for (const i of list) {
      if (token.current !== t) return;
      setCur(i);
      for (let n = delayRef.current; n >= 1; n--) {
        setCount(n);
        await sleep(1000);
        if (token.current !== t) return;
      }
      setCount(0);
      const s = grab();
      setFlash(true);
      setTimeout(() => setFlash(false), 180);
      if (s) setRaws((prev) => prev.map((x, k) => (k === i ? s : x)));
      await sleep(900);
    }
    if (token.current === t) setRunning(false);
  };

  const stop = () => {
    token.current++;
    setRunning(false);
    setCount(0);
  };

  const missing = shots.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0);
  const allDone = missing.length === 0;

  const onFiles = async (files: File[]) => {
    let free = missing;
    for (const file of files) {
      const idx = free[0];
      if (idx === undefined) break;
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
        const s = cropFrame(bmp, bmp.width, bmp.height, size, false);
        bmp.close();
        if (!s) continue;
        setRaws((prev) => prev.map((x, k) => (k === idx ? s : x)));
        free = free.slice(1);
        setCur(free[0] ?? idx);
      } catch {
        /* не получилось прочитать файл */
      }
    }
  };

  const finish = async () => {
    setSaving(true);
    try {
      const out = await Promise.all(
        (shots as HTMLCanvasElement[]).map(async (cv) => {
          const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/jpeg', 0.9));
          if (!blob) throw new Error('toBlob failed');
          return { blob, bmp: await createImageBitmap(cv) };
        }),
      );
      onDone(out);
    } catch {
      setSaving(false);
      notifyError('Не получилось подготовить кадры');
    }
  };

  const shown = count === 0 ? shots[cur] : null;
  const myCell = (
    <div className="relative overflow-hidden rounded-2xl bg-black/50 ring-1 ring-white/15" style={{ aspectRatio: aspect }}>
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0"
      />
      {ready && <LiveView video={videoRef} size={size} mirror={facing === 'user'} filter={filter} className="absolute inset-0 h-full w-full" />}
      {shown ? (
        <CanvasView source={shown} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <EffectView effect={effect} size={size} className="pointer-events-none absolute inset-0 h-full w-full" />
          {withPet && petBmp && (
            <BmpView
              bmp={petBmp}
              className="pointer-events-none absolute h-auto drop-shadow-[0_2px_6px_rgba(0,0,0,.35)]"
              // та же геометрия, что и в compose()
              style={{ width: `${(PET_W * 100 * size[1]) / size[0]}%`, bottom: `${PET_PAD * 100}%`, [petSide === 'left' ? 'right' : 'left']: `${(PET_PAD * 100 * size[1]) / size[0]}%` }}
            />
          )}
        </>
      )}
      {count > 0 && <div className="absolute inset-0 grid place-items-center text-8xl font-bold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.6)]">{count}</div>}
      {flash && <div className="absolute inset-0 bg-white" />}
      {camErr && <div className="absolute inset-0 grid place-items-center p-3 text-center text-xs text-lilac/80">{camErr}</div>}
    </div>
  );
  const otherCell = (
    <div className="relative aspect-square overflow-hidden rounded-2xl bg-black/30 ring-1 ring-white/15">
      {ghost[cur] ? (
        <BmpView bmp={ghost[cur]} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-3 grid place-items-center rounded-xl border-2 border-dashed border-white/30 text-center text-xs text-lilac/60">
          <span>
            <span className="block text-4xl">♡</span>
            {side === 'left' ? 'тут будет половинка партнёра' : 'ждём кадр партнёра'}
          </span>
        </div>
      )}
    </div>
  );

  const chip = 'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm ring-1 ring-white/15 active:scale-95 disabled:opacity-35';
  const scroller = 'mx-auto flex w-full max-w-[560px] shrink-0 gap-1.5 overflow-x-auto px-3 py-0.5';

  return (
    <div
      className="fixed inset-0 z-[110] flex flex-col gap-3 overflow-y-auto bg-[#0f0a1a] text-lilac"
      style={{ height: '100dvh', paddingTop: 'max(env(safe-area-inset-top), 12px)', paddingBottom: 'max(env(safe-area-inset-bottom), 14px)' }}
    >
      <div className="mx-auto flex w-full max-w-[560px] items-center justify-between px-3">
        <p className="text-sm">
          {together ? 'Мы вместе' : side === 'left' ? 'Твоя половина' : 'Стыкуем с половинкой партнёра'} · кадр {Math.min(cur + 1, frames)} из {frames}
        </p>
        <button onClick={onCancel} aria-label="Закрыть" className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-white/15 active:scale-95">
          <X size={18} />
        </button>
      </div>

      <div className={`mx-auto grid w-full max-w-[560px] shrink-0 gap-[3px] px-3 ${together ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {together ? (
          myCell
        ) : side === 'left' ? (
          <>
            {myCell}
            {otherCell}
          </>
        ) : (
          <>
            {otherCell}
            {myCell}
          </>
        )}
      </div>

      <div className={`mx-auto grid w-full max-w-[560px] shrink-0 gap-2 px-3 ${frames === 3 ? 'grid-cols-3' : frames > 4 ? 'grid-cols-8' : 'grid-cols-4'}`}>
        {shots.map((s, i) => (
          <button aria-label={`Кадр ${i + 1}`}
            key={i}
            disabled={running}
            // первый тап — посмотреть кадр, повторный — переснять
            onClick={() => (s && cur === i && ready ? void run([i]) : setCur(i))}
            className={`relative overflow-hidden rounded-xl ring-1 ${cur === i ? 'ring-2 ring-gold' : 'ring-white/15'} bg-black/30 disabled:opacity-60`}
            style={{ aspectRatio: aspect }}
          >
            {s ? <CanvasView source={s} className="h-full w-full object-cover" /> : <span className="text-lg text-lilac/60">{i + 1}</span>}
            {s && !running && cur === i && ready && <span className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-black/60"><RefreshCw size={11} /></span>}
          </button>
        ))}
      </div>
      {allDone && !running && <p className="px-3 text-center text-xs text-lilac/60">Фильтр ещё можно сменить. Два тапа по кадру — переснять только его.</p>}

      <div className={scroller} aria-label="Фильтры">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} disabled={running} className={`${chip} shrink-0 ${filter === f.id ? 'bg-lilac text-ink' : ''}`}>
            {f.label}
          </button>
        ))}
      </div>
      <div className={scroller} aria-label="Эффекты">
        {EFFECTS.map((f) => (
          <button key={f.id} onClick={() => setEffect(f.id)} disabled={running} className={`${chip} shrink-0 ${effect === f.id ? 'bg-coral text-ink' : ''}`}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="mx-auto flex w-full max-w-[560px] flex-wrap items-center justify-center gap-1.5 px-3">
        {petBmp && (
          <button onClick={() => setWithPet((v) => !v)} disabled={running} className={`${chip} ${withPet ? 'bg-gold text-ink font-semibold' : ''}`}>
            🐾 Питомец
          </button>
        )}
        <button onClick={() => setDelay((d) => (d === 3 ? 5 : d === 5 ? 10 : 3))} disabled={running} className={chip} aria-label="Таймер">
          <Timer size={14} />{delay} с
        </button>
        <button onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))} disabled={running} className={chip} aria-label="Сменить камеру">
          <RefreshCw size={14} />
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void onFiles(Array.from(e.target.files || [])); e.target.value = ''; }} />
        {(together || camErr) && !allDone && (
          <button onClick={() => fileRef.current?.click()} disabled={running} className={chip}>
            <ImagePlus size={14} />Из галереи
          </button>
        )}
      </div>

      <div className="mx-auto mt-auto flex w-full max-w-[560px] items-center justify-center gap-3 px-3 pb-1">
        {allDone && !running ? (
          <>
            <button onClick={() => { setRaws(Array(frames).fill(null)); setCur(0); }} disabled={saving} className={chip}>
              <RefreshCw size={16} />Переснять всё
            </button>
            <button onClick={() => void finish()} disabled={saving} className="flex items-center gap-2 rounded-full bg-coral px-6 py-3 font-semibold text-ink active:scale-95 disabled:opacity-40">
              <Check size={18} />Готово
            </button>
          </>
        ) : running ? (
          <button onClick={stop} className={chip}>Стоп</button>
        ) : (
          <button
            onClick={() => void run(missing)}
            disabled={!ready}
            className="flex items-center gap-2 rounded-full bg-coral px-7 py-3.5 text-base font-semibold text-ink active:scale-95 disabled:opacity-40"
          >
            <Camera size={20} />{missing.length === frames ? 'Старт' : 'Дальше'}
          </button>
        )}
      </div>
    </div>
  );
}
