'use client';
import { useEffect, useState } from 'react';
import { sb } from '../../lib/supabase';
import { resolveUrls } from '../../lib/mediaStorage';
import { urlCache } from '../shared/utils';

/* Фото берутся прямо из альбома приложения (таблица photos). Видео и фото из скрытого (зашифрованного) режима не берём. */

export interface AlbumPhoto {
  id: string;
  path: string;
  url: string;
}

let cache: { at: number; list: AlbumPhoto[] } | null = null;
let inflight: Promise<AlbumPhoto[]> | null = null;

export function shuffled<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Все не скрытые фото альбома, новые первыми. Кэш на 2 минуты. */
export async function loadAlbumPhotos(force = false): Promise<AlbumPhoto[]> {
  if (!force && cache && Date.now() - cache.at < 2 * 60 * 1000) return cache.list;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const [ph, hid] = await Promise.all([
        sb.from('photos').select('id,path,kind').order('created_at', { ascending: false }).limit(300),
        sb.from('settings').select('key,value').like('key', 'hid:%'),
      ]);
      const hidden = new Set(((hid.data || []) as { key: string; value: string }[]).filter((r) => r.value === '1').map((r) => String(r.key).slice(4)));
      const rows = ((ph.data || []) as { id: string; path: string; kind?: string }[]).filter((r) => r.path && r.kind !== 'video' && !hidden.has(r.id));
      for (let i = 0; i < rows.length; i += 60) {
        await resolveUrls(rows.slice(i, i + 60).map((r) => r.path)).catch(() => {});
      }
      const list = rows.map((r) => ({ id: r.id, path: r.path, url: urlCache.get(r.path) || '' })).filter((r) => r.url);
      cache = { at: Date.now(), list };
      return list;
    } catch {
      return cache?.list ?? [];
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export function useAlbumPhotos(enabled = true): { photos: AlbumPhoto[]; loading: boolean } {
  const [photos, setPhotos] = useState<AlbumPhoto[]>([]);
  const [loading, setLoading] = useState(enabled);
  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let dead = false;
    void loadAlbumPhotos().then((l) => {
      if (dead) return;
      setPhotos(l);
      setLoading(false);
    });
    return () => {
      dead = true;
    };
  }, [enabled]);
  return { photos, loading };
}
