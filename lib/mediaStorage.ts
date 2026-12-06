import { sb } from './supabase';
import { urlCache } from '../app/shared/utils';

// По умолчанию — Supabase Edge Function `b2`. Свой адрес: NEXT_PUBLIC_B2_API_URL (например /api/b2 для Vercel).
const B2_API =
  process.env.NEXT_PUBLIC_B2_API_URL ||
  (process.env.NEXT_PUBLIC_SUPABASE_URL ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/b2` : '/api/b2');

async function authHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { data } = await sb.auth.getSession();
    if (data.session?.access_token) h.Authorization = `Bearer ${data.session.access_token}`;
  } catch {}
  return h;
}

export async function uploadMedia(rawPath: string, blob: Blob, contentType: string): Promise<string> {
  const res = await fetch(B2_API, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ action: 'upload', path: rawPath, contentType }),
  });
  const { uploadUrl, error } = await res.json().catch(() => ({} as { uploadUrl?: string; error?: string }));
  if (!res.ok || !uploadUrl) throw new Error(error || 'Не удалось получить ссылку B2');

  const put = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob,
  });
  if (!put.ok) throw new Error('Ошибка загрузки файла в B2');

  return `b2:${rawPath}`;
}

export async function resolveUrls(paths: string[], ver = ''): Promise<void> {
  const b2Keys: string[] = [];
  const sbPaths: string[] = [];

  for (const p of paths) {
    if (!p || urlCache.has(p)) continue;
    if (p.startsWith('b2:')) b2Keys.push(p.slice(3));
    else sbPaths.push(p);
  }

  const attachVer = (u: string) => {
    if (!ver) return u;
    const sep = u.includes('?') ? '&' : '?';
    return `${u}${sep}v=${encodeURIComponent(ver)}`;
  };

  if (b2Keys.length) {
    const res = await fetch(B2_API, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ action: 'sign', paths: b2Keys }),
    });
    if (res.ok) {
      const { urls } = await res.json();
      for (const [key, signed] of Object.entries(urls || {})) {
        if (typeof signed === 'string') {
          // ничего не дописываем: параметры вне подписи B2 отклоняет (SignatureDoesNotMatch)
          urlCache.set(`b2:${key}`, signed);
        }
      }
    }
  }

  if (sbPaths.length) {
    const { data } = await sb.storage.from('album').createSignedUrls(sbPaths, 86400);
    (data || []).forEach((x) => {
      if (x.path && x.signedUrl) {
        urlCache.set(x.path, attachVer(x.signedUrl));
      }
    });
  }
}

/** Ссылка на файл в хранилище: новая `b2:key` или старая `storage:key` (Supabase). */
export const isStoredRef = (raw?: string | null): raw is string =>
  !!raw && (raw.startsWith('b2:') || raw.startsWith('storage:'));

/** Ключ для urlCache / resolveUrls / removeMedia: `storage:x` -> `x` (Supabase), `b2:x` остаётся как есть. */
export const storedKey = (raw: string) => (raw.startsWith('storage:') ? raw.slice(8) : raw);

/** Всегда свежая подписанная ссылка (кэш игнорируем). Для файлов, которые перезаписываются по тому же пути. */
export async function signUrl(path: string, ver = ''): Promise<string | undefined> {
  if (!path) return undefined;
  urlCache.delete(path);
  await resolveUrls([path], ver);
  return urlCache.get(path);
}

/** Скачать файл целиком (B2 через подписанную ссылку, Supabase через sdk). */
export async function downloadMedia(path: string): Promise<Blob> {
  if (!path.startsWith('b2:')) {
    const { data, error } = await sb.storage.from('album').download(path);
    if (error || !data) throw error || new Error('download');
    return data;
  }
  const url = await signUrl(path);
  if (!url) throw new Error('не удалось подписать ссылку');
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('download ' + r.status);
  return r.blob();
}

export async function removeMedia(paths: string[]): Promise<void> {
  const b2Keys = paths.filter((p) => p.startsWith('b2:')).map((p) => p.slice(3));
  const sbPaths = paths.filter((p) => p && !p.startsWith('b2:'));

  if (b2Keys.length) {
    await fetch(B2_API, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ action: 'delete', paths: b2Keys }),
    }).catch(() => {});
  }

  if (sbPaths.length) {
    await sb.storage.from('album').remove(sbPaths).catch(() => {});
  }

  paths.forEach((p) => urlCache.delete(p));
}