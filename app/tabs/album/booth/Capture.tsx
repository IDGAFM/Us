import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Camera, Check, ImagePlus, RefreshCw, X } from 'lucide-react';
import { renderPetBitmap, type PetLook } from '../../pets/petBitmap';
import { SHOTS } from './types';

export interface Shot {
  blob: Blob;
  bmp: ImageBitmap;
}

type FilterId = 'none' | 'bw' | 'warm' | 'film';
const FILTERS: { id: FilterId; label: string; css: string }[] = [
  { id: 'none', label: 'Оригинал', css: 'none' },
  { id: 'bw', label: 'Ч/Б', css: 'grayscale(1) contrast(1.15)' },
  { id: 'warm', label: 'Тёплый', css: 'sepia(.22) saturate(1.2) brightness(1.04)' },
  { id: 'film', label: 'Плёнка', css: 'saturate(.8) contrast(.92) sepia(.18)' },
];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Фильтр «запекается» в пиксели вручную: ctx.filter в Safari не работает, а так одинаково везде.
function applyFilter(ctx: CanvasRenderingContext2D, size: number, id: FilterId) {
  if (id === 'none') return;
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    if (id === 'bw') {
      const v = (y - 128) * 1.15 + 128;
      r = g = b = v;
    } else if (id === 'warm') {
      r = r * 1.06 + 6;
      g = g * 1.02 + 2;
      b = b * 0.9;
      const y2 = 0.299 * r + 0.587 * g + 0.114 * b;
      r = y2 + (r - y2) * 1.15;
      g = y2 + (g - y2) * 1.15;
      b = y2 + (b - y2) * 1.15;
    } else {
      r = (y + (r - y) * 0.8) * 0.92 + 22;
      g = (y + (g - y) * 0.8) * 0.9 + 20;
      b = (y + (b - y) * 0.8) * 0.86 + 22;
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  ctx.putImageData(img, 0, 0);
}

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
const PET_W = 0.46; // ширина питомца в долях кадра
const PET_PAD = 0.02;

async function squareFromBitmap(
  src: ImageBitmap | HTMLVideoElement,
  sw: number,
  sh: number,
  mirror: boolean,
  filter: FilterId,
  pet?: PetOverlay | null,
): Promise<Shot | null> {
  const S = 720;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const m = Math.min(sw, sh);
  ctx.save();
  if (mirror) {
    ctx.translate(S, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, (sw - m) / 2, (sh - m) / 2, m, m, 0, 0, S, S);
  ctx.restore();
  applyFilter(ctx, S, filter);
  if (pet) {
    // питомец стоит у «шва» ленты: на левой половине справа, на правой — слева, так он оказывается между вами
    const pw = S * PET_W;
    const ph = (pw * pet.bmp.height) / pet.bmp.width;
    ctx.drawImage(pet.bmp, pet.side === 'left' ? S - pw - S * PET_PAD : S * PET_PAD, S - ph - S * PET_PAD, pw, ph);
  }
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/jpeg', 0.88));
  if (!blob) return null;
  return { blob, bmp: await createImageBitmap(cv) };
}

interface Props {
  /** Какую половину снимаем: left — слева (начинаем ленту), right — справа (отвечаем). */
  side: 'left' | 'right';
  /** Кадры партнёра для «стыковки» (пусто, если снимаем первыми). */
  ghost: (ImageBitmap | null)[];
  /** Питомец пары (в актуальном окрасе и одежде) — можно поставить рядом на снимке. */
  pet?: PetLook | null;
  onDone: (shots: Shot[]) => void;
  onCancel: () => void;
}

export function Capture({ side, ghost, pet, onDone, onCancel }: Props) {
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
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const [petBmp, setPetBmp] = useState<ImageBitmap | null>(null);
  const [withPet, setWithPet] = useState(true);
  const petRef = useRef<PetOverlay | null>(null);
  petRef.current = withPet && petBmp ? { bmp: petBmp, side } : null;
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

  const [shots, setShots] = useState<(Shot | null)[]>(() => Array(SHOTS).fill(null));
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
  const grab = async (): Promise<Shot | null> => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    return squareFromBitmap(v, v.videoWidth, v.videoHeight, facingRef.current === 'user', filterRef.current, petRef.current);
  };

  const run = async (list: number[]) => {
    const t = ++token.current;
    setRunning(true);
    for (const i of list) {
      if (token.current !== t) return;
      setCur(i);
      for (let n = 3; n >= 1; n--) {
        setCount(n);
        await sleep(1000);
        if (token.current !== t) return;
      }
      setCount(0);
      const s = await grab();
      setFlash(true);
      setTimeout(() => setFlash(false), 180);
      if (s) setShots((prev) => prev.map((x, k) => (k === i ? s : x)));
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

  const onFile = async (file: File | undefined) => {
    if (!file || !missing.length) return;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      const s = await squareFromBitmap(bmp, bmp.width, bmp.height, false, filterRef.current, petRef.current);
      const idx = missing[0];
      if (s) {
        setShots((prev) => prev.map((x, k) => (k === idx ? s : x)));
        setCur(missing[1] ?? idx);
      }
    } catch {
      /* не получилось прочитать файл */
    }
  };

  const shown = count === 0 && shots[cur] ? shots[cur]!.bmp : null;
  const css = FILTERS.find((f) => f.id === filter)?.css || 'none';
  const myCell = (
    <div className="relative aspect-square overflow-hidden rounded-2xl bg-black/50 ring-1 ring-white/15">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 h-full w-full object-cover"
        style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined, filter: css }}
      />
      {shown && <BmpView bmp={shown} className="absolute inset-0 h-full w-full object-cover" />}
      {!shown && withPet && petBmp && (
        <BmpView
          bmp={petBmp}
          className="pointer-events-none absolute h-auto drop-shadow-[0_2px_6px_rgba(0,0,0,.35)]"
          // та же геометрия, что и при «запекании» в кадр
          style={{ width: `${PET_W * 100}%`, bottom: `${PET_PAD * 100}%`, [side === 'left' ? 'right' : 'left']: `${PET_PAD * 100}%` }}
        />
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

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col gap-3 overflow-y-auto bg-[#0f0a1a] text-lilac"
      style={{ height: '100dvh', paddingTop: 'max(env(safe-area-inset-top), 12px)', paddingBottom: 'max(env(safe-area-inset-bottom), 14px)' }}
    >
      <div className="mx-auto flex w-full max-w-[560px] items-center justify-between px-3">
        <p className="text-sm">
          {side === 'left' ? 'Твоя половина' : 'Стыкуем с половинкой партнёра'} · кадр {Math.min(cur + 1, SHOTS)} из {SHOTS}
        </p>
        <button onClick={onCancel} aria-label="Закрыть" className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-white/15 active:scale-95">
          <X size={18} />
        </button>
      </div>

      <div className="mx-auto grid w-full max-w-[560px] grid-cols-2 gap-[3px] px-3">
        {side === 'left' ? (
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

      <div className="mx-auto grid w-full max-w-[560px] grid-cols-4 gap-2 px-3">
        {shots.map((s, i) => (
          <button
            key={i}
            disabled={running}
            onClick={() => (s ? void run([i]) : setCur(i))}
            className={`relative aspect-square overflow-hidden rounded-xl ring-1 ${cur === i ? 'ring-2 ring-gold' : 'ring-white/15'} bg-black/30 disabled:opacity-60`}
          >
            {s ? <BmpView bmp={s.bmp} className="h-full w-full object-cover" /> : <span className="text-lg text-lilac/50">{i + 1}</span>}
            {s && !running && <span className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-black/60"><RefreshCw size={11} /></span>}
          </button>
        ))}
      </div>
      {allDone && !running && <p className="px-3 text-center text-xs text-lilac/60">Нажми на кадр, чтобы переснять только его</p>}

      <div className="mx-auto flex w-full max-w-[560px] flex-wrap items-center justify-center gap-1.5 px-3">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} disabled={running} className={`${chip} ${filter === f.id ? 'bg-lilac text-ink' : ''}`}>
            {f.label}
          </button>
        ))}
        {petBmp && (
          <button onClick={() => setWithPet((v) => !v)} disabled={running} className={`${chip} ${withPet ? 'bg-gold text-ink font-semibold' : ''}`}>
            🐾 Питомец
          </button>
        )}
        <button onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))} disabled={running} className={chip} aria-label="Сменить камеру">
          <RefreshCw size={14} />
        </button>
      </div>

      <div className="mx-auto mt-auto flex w-full max-w-[560px] items-center justify-center gap-3 px-3 pb-1">
        {allDone && !running ? (
          <>
            <button onClick={() => { setShots(Array(SHOTS).fill(null)); setCur(0); }} className={chip}>
              <RefreshCw size={16} />Переснять всё
            </button>
            <button onClick={() => onDone(shots as Shot[])} className="flex items-center gap-2 rounded-full bg-coral px-6 py-3 font-semibold text-ink active:scale-95">
              <Check size={18} />Готово
            </button>
          </>
        ) : running ? (
          <button onClick={stop} className={chip}>Стоп</button>
        ) : (
          <>
            {camErr && (
              <>
                <input ref={fileRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
                <button onClick={() => fileRef.current?.click()} className={chip}><ImagePlus size={16} />Снять на телефон</button>
              </>
            )}
            <button
              onClick={() => void run(missing)}
              disabled={!ready}
              className="flex items-center gap-2 rounded-full bg-coral px-7 py-3.5 text-base font-semibold text-ink active:scale-95 disabled:opacity-40"
            >
              <Camera size={20} />{missing.length === SHOTS ? 'Старт' : 'Дальше'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
