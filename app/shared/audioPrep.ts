// Подготовка файлов перед загрузкой: чтобы песни и обложки занимали как можно меньше места и трафика.
// Положи файл в app/shared/audioPrep.ts. Нужна зависимость:  npm i @breezystack/lamejs
import { Mp3Encoder } from '@breezystack/lamejs';

/** Целевой битрейт. 96 кбит/с стерео ≈ 0.7 МБ в минуту (песня на 4 мин ≈ 2.9 МБ). Поставь 64 — будет ещё легче. */
export const TARGET_KBPS = 96;
/** Дольше этого не пережимаем (декодирование держит весь трек в памяти телефона). */
const MAX_COMPRESS_SECONDS = 15 * 60;
const MP3_RATES = [48000, 44100, 32000];

const wait = () => new Promise<void>((r) => setTimeout(r, 0));

/* ───────────── Обложка из тегов ID3 (MP3) ───────────── */

const syncsafe = (b: Uint8Array, o: number) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
const be32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

/** Достаёт встроенную картинку (APIC/PIC) из MP3. Если её нет — null. Ничего не грузит в сеть. */
export async function extractId3Cover(file: Blob): Promise<Blob | null> {
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return null; // "ID3"
    const ver = head[3];
    if (ver < 2 || ver > 4) return null;
    const flags = head[5];
    const tagSize = syncsafe(head, 6);
    const buf = new Uint8Array(await file.slice(0, Math.min(10 + tagSize, 12 * 1024 * 1024)).arrayBuffer());

    let pos = 10;
    if (flags & 0x40 && ver >= 3) pos += ver === 4 ? syncsafe(buf, 10) : be32(buf, 10) + 4; // расширенный заголовок
    const end = buf.length;

    while (pos + (ver === 2 ? 6 : 10) <= end) {
      let id: string;
      let size: number;
      let hdr: number;
      if (ver === 2) {
        id = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2]);
        size = (buf[pos + 3] << 16) | (buf[pos + 4] << 8) | buf[pos + 5];
        hdr = 6;
      } else {
        id = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]);
        size = ver === 4 ? syncsafe(buf, pos + 4) : be32(buf, pos + 4);
        hdr = 10;
      }
      if (!/^[A-Z0-9]{3,4}$/.test(id) || size <= 0 || pos + hdr + size > end) break;

      if (id === 'APIC' || id === 'PIC') {
        let p = pos + hdr;
        const stop = p + size;
        const enc = buf[p++];
        let mime = 'image/jpeg';
        if (id === 'PIC') {
          const f = String.fromCharCode(buf[p], buf[p + 1], buf[p + 2]).toLowerCase();
          mime = f === 'png' ? 'image/png' : 'image/jpeg';
          p += 3;
        } else {
          let e = p;
          while (e < stop && buf[e] !== 0) e++;
          let m = '';
          for (let k = p; k < e; k++) m += String.fromCharCode(buf[k]);
          m = m.toLowerCase();
          if (m.startsWith('image/')) mime = m === 'image/jpg' ? 'image/jpeg' : m;
          p = e + 1;
        }
        p += 1; // тип картинки
        if (enc === 1 || enc === 2) {
          while (p + 1 < stop && !(buf[p] === 0 && buf[p + 1] === 0)) p += 2;
          p += 2;
        } else {
          while (p < stop && buf[p] !== 0) p++;
          p += 1;
        }
        if (p >= stop) return null;
        return new Blob([buf.slice(p, stop)], { type: mime });
      }
      pos += hdr + size;
    }
  } catch {
    /* нет обложки — не страшно */
  }
  return null;
}

/* ───────────── Сжатие картинки ───────────── */

/** Квадратная обложка маленького размера. 320 px / q0.7 ≈ 15–25 КБ (в 10–50 раз меньше исходника). */
export async function shrinkImage(src: Blob, side = 320, quality = 0.7): Promise<Blob> {
  const bmp = await createImageBitmap(src);
  const s = Math.min(bmp.width, bmp.height);
  const out = Math.min(side, s);
  const c = document.createElement('canvas');
  c.width = out;
  c.height = out;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#1b1230';
  ctx.fillRect(0, 0, out, out);
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, out, out);
  bmp.close?.();
  // JPEG, потому что iOS Safari не умеет WebP в canvas.toBlob
  const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
  if (!blob) throw new Error('toBlob');
  return blob;
}

/* ───────────── Сжатие аудио ───────────── */

/**
 * Пережимает аудио в MP3 ~96 кбит/с. Если файл уже лёгкий, слишком длинный или браузер не справился —
 * возвращает исходный файл без изменений (ничего не ломается).
 */
export async function compressAudio(file: File, onProgress?: (p: number) => void): Promise<{ blob: Blob; ext: string; compressed: boolean }> {
  const origExt = (file.name.split('.').pop() || 'mp3').toLowerCase();
  const keep = { blob: file as Blob, ext: origExt, compressed: false };
  try {
    const AC: typeof AudioContext | undefined = typeof window !== 'undefined' ? window.AudioContext || (window as any).webkitAudioContext : undefined;
    if (!AC) return keep;

    const ctx = new AC();
    let audio: AudioBuffer;
    try {
      audio = await ctx.decodeAudioData(await file.arrayBuffer());
    } finally {
      void ctx.close?.();
    }
    const dur = audio.duration;
    if (!dur || dur > MAX_COMPRESS_SECONDS) return keep;

    // уже достаточно лёгкий — не пережимаем лишний раз (каждое пережатие чуть портит звук)
    const srcKbps = (file.size * 8) / dur / 1000;
    if (srcKbps <= TARGET_KBPS * 1.15) return keep;

    const rate = MP3_RATES.includes(audio.sampleRate) ? audio.sampleRate : 0;
    if (!rate) return keep;

    const stereo = audio.numberOfChannels > 1;
    const L = audio.getChannelData(0);
    const R = stereo ? audio.getChannelData(1) : null;
    const enc = new Mp3Encoder(stereo ? 2 : 1, rate, TARGET_KBPS);

    const toI16 = (f: Float32Array, from: number, to: number) => {
      const o = new Int16Array(to - from);
      for (let i = from, k = 0; i < to; i++, k++) {
        const v = Math.max(-1, Math.min(1, f[i]));
        o[k] = v < 0 ? v * 0x8000 : v * 0x7fff;
      }
      return o;
    };

    const parts: Uint8Array[] = [];
    const CH = 1152 * 40;
    for (let i = 0; i < L.length; i += CH) {
      const end = Math.min(i + CH, L.length);
      const chunk = stereo && R ? enc.encodeBuffer(toI16(L, i, end), toI16(R, i, end)) : enc.encodeBuffer(toI16(L, i, end));
      if (chunk.length) parts.push(chunk);
      if (((i / CH) | 0) % 8 === 0) {
        onProgress?.(i / L.length);
        await wait(); // не вешаем интерфейс
      }
    }
    const tail = enc.flush();
    if (tail.length) parts.push(tail);

    const blob = new Blob(parts as BlobPart[], { type: 'audio/mpeg' });
    // если вдруг получилось не меньше — оставляем оригинал
    if (blob.size >= file.size * 0.95) return keep;
    onProgress?.(1);
    return { blob, ext: 'mp3', compressed: true };
  } catch {
    return keep;
  }
}