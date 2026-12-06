import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { urlCache } from '../../../shared/utils';
import { resolveUrls } from '../../../../lib/mediaStorage';
import { SHOTS, stickerUrl, type Sticker } from './types';

/* ───── фото из Storage → ImageBitmap (кэш на всё время сессии) ───── */

export const bmCache = new Map<string, ImageBitmap>();
const inflight = new Map<string, Promise<ImageBitmap | null>>();

export function loadBitmap(_sb: SupabaseClient, path: string): Promise<ImageBitmap | null> {
  if (!path) return Promise.resolve(null);
  const hit = bmCache.get(path);
  if (hit) return Promise.resolve(hit);
  let p = inflight.get(path);
  if (!p) {
    p = (async () => {
      try {
        await resolveUrls([path]);
        const url = urlCache.get(path);
        if (!url) return null;
        const blob = await (await fetch(url)).blob();
        const bmp = await createImageBitmap(blob);
        bmCache.set(path, bmp);
        return bmp;
      } catch {
        return null;
      } finally {
        inflight.delete(path);
      }
    })();
    inflight.set(path, p);
  }
  return p;
}

/** Возвращает массив из 4 bitmap (null, пока не загрузилось или пути нет). */
export function useBitmaps(sb: SupabaseClient, paths: string[]): (ImageBitmap | null)[] {
  const padded = Array.from({ length: SHOTS }, (_, i) => paths[i] || '');
  const key = padded.join('|');
  const [, setTick] = useState(0);
  useEffect(() => {
    let dead = false;
    padded.forEach((p) => {
      if (p && !bmCache.has(p)) {
        void loadBitmap(sb, p).then((b) => {
          if (b && !dead) setTick((n) => n + 1);
        });
      }
    });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return padded.map((p) => (p ? bmCache.get(p) || null : null));
}

/* ───── картинки-стикеры из /public/stickers ───── */

const stImgs = new Map<string, HTMLImageElement>();

function ensureImg(id: string): Promise<void> {
  let im = stImgs.get(id);
  if (!im) {
    im = new Image();
    im.src = stickerUrl(id);
    stImgs.set(id, im);
  }
  const img = im;
  if (img.complete && img.naturalWidth) return Promise.resolve();
  return new Promise((res) => {
    img.addEventListener('load', () => res(), { once: true });
    img.addEventListener('error', () => res(), { once: true });
  });
}

const imgIds = (stickers: Sticker[]) =>
  Array.from(new Set(stickers.filter((s) => s.src.startsWith('img:')).map((s) => s.src.slice(4))));

/** Дождаться загрузки всех картинок-стикеров (нужно перед экспортом). */
export async function preloadStickers(stickers: Sticker[]) {
  await Promise.all(imgIds(stickers).map(ensureImg));
}

export function useStickerImgs(stickers: Sticker[]): Map<string, HTMLImageElement> {
  const ids = imgIds(stickers);
  const key = ids.join('|');
  const [, setTick] = useState(0);
  useEffect(() => {
    let dead = false;
    ids.forEach((id) => {
      void ensureImg(id).then(() => {
        if (!dead) setTick((n) => n + 1);
      });
    });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return stImgs;
}
