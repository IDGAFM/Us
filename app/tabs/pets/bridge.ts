// Единственное место, где питомец достаёт данные из остального приложения (фотобудка, погода, подпись ссылок).
// Если пути отличаются — поправь ТОЛЬКО тут.
import { useEffect, useState } from 'react';
import { fetchWeather, parseCity, type City } from '../../../lib/geo';

export { loadBitmap } from '../album/booth/assets';
export { parseStrips, stickerUrl, STICKER_PACK, SHOTS } from '../album/booth/types';
export { signUrl } from '../../../lib/mediaStorage';
export { fetchWeather };

/** Города из виджета «расстояние и погода»: настройки `city:<userId>`. Свой город первым. */
export function homeCities(cfg: Record<string, string>, me?: string): City[] {
  const keys = Object.keys(cfg).filter((k) => k.startsWith('city:'));
  keys.sort((a, b) => (a === `city:${me}` ? -1 : b === `city:${me}` ? 1 : 0));
  const out: City[] = [];
  for (const k of keys) {
    const c = parseCity(cfg[k]);
    if (c) out.push(c);
  }
  return out;
}

/* ───── музыка и письма без пропсов ───── */

/** Играет ли сейчас плеер/радио. Плеер приложения живёт в оболочке, поэтому слушаем браузер:
 *  <audio> (события ловим на capture) и navigator.mediaSession.playbackState (его выставляет usePlayer, в т.ч. для YouTube). */
export function usePlayingNow(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const check = () => {
      const ms = typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession.playbackState : 'none';
      const audioOn = Array.from(document.querySelectorAll('audio')).some((a) => !a.paused && !a.ended && a.currentTime > 0);
      setOn(ms === 'playing' || audioOn);
    };
    check();
    const evs = ['play', 'playing', 'pause', 'ended', 'emptied'];
    evs.forEach((e) => document.addEventListener(e, check, true));
    const t = setInterval(check, 1500);
    return () => {
      evs.forEach((e) => document.removeEventListener(e, check, true));
      clearInterval(t);
    };
  }, []);
  return on;
}

/** Есть ли письмо от половинки, которое ещё не открыли (ключи `letter:*`, как в LettersCard). */
export function hasUnreadLetter(cfg: Record<string, string>, me: string): boolean {
  for (const [k, v] of Object.entries(cfg)) {
    if (!k.startsWith('letter:')) continue;
    try {
      const o = JSON.parse(v);
      if (o && typeof o.by === 'string' && o.by !== me && !o.openedAt) return true;
    } catch {
      /* битое письмо пропускаем */
    }
  }
  return false;
}
