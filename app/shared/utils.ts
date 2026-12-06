

export function ymd(a: Date, b: Date) {
  let y = b.getFullYear() - a.getFullYear(), m = b.getMonth() - a.getMonth(), d = b.getDate() - a.getDate();
  if (d < 0) { m--; d += new Date(b.getFullYear(), b.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y: Math.max(0, y), m, d };
}

export async function prepareCover(f: File): Promise<Blob> {
  if (!f.size) throw new Error('empty');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    const { heicTo } = await import('heic-to');
    const jpg = await heicTo({ blob: f, type: 'image/jpeg', quality: 0.88 });
    bmp = await createImageBitmap(jpg);
  }
  const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.8));
  if (!out) throw new Error('canvas');
  return out;
}

// HEIC → JPEG, потом ужимаем до 1200px
export async function prepare(f: File): Promise<Blob> {
  if (!f.size) throw new Error('empty');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    const { heicTo } = await import('heic-to');
    const jpg = await heicTo({ blob: f, type: 'image/jpeg', quality: 0.85 });
    bmp = await createImageBitmap(jpg);
  }
  const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.76));
  if (!out) throw new Error('canvas');
  return out;
}

export const urlCache = new Map<string, string>();

export function sourceBadge(u: string) {
  if (/(?:v=|youtu\.be\/|shorts\/)[\w-]{11}/.test(u)) return 'YouTube';
  if (/spotify\.com/i.test(u)) return 'Spotify';
  if (/music\.yandex/i.test(u)) return 'Яндекс';
  if (/music\.apple/i.test(u)) return 'Apple Music';
  if (/soundcloud\.com/i.test(u)) return 'SoundCloud';
  if (/vk\.com|vk\.ru/i.test(u)) return 'VK';
  if (u.startsWith('storage:') || u.startsWith('b2:') || /\.(mp3|m4a|aac|ogg|wav|flac|opus)(\?|$)/i.test(u)) return 'Аудио';
  return 'Ссылка';
}
