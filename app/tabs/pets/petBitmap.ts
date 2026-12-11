import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { CutePetAvatar, type Stage } from './Avatar';
import { type AccessoryId, type CoatId, type OutfitId, type Species } from './types';

export interface PetLook {
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit: OutfitId;
  stage: Stage;
}

/** Рисуем питомца в актуальном окрасе/шапке/одежде в прозрачный ImageBitmap (для фотобудки). */
export async function renderPetBitmap(look: PetLook, width = 560): Promise<ImageBitmap | null> {
  await new Promise((r) => setTimeout(r, 0)); // выйти из эффекта: flushSync нельзя звать внутри жизненного цикла
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:224px;height:208px;pointer-events:none;opacity:0';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(createElement(CutePetAvatar, { ...look, mood: 'happy', squish: false }));
    });
    const svg = host.querySelector('svg');
    if (!svg) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '440');
    clone.setAttribute('height', '410');
    clone.removeAttribute('class');
    const xml = new XMLSerializer().serializeToString(clone);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = new Image();
      img.decoding = 'async';
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('svg'));
        img.src = url;
      });
      const h = Math.round((width * 205) / 220);
      const cv = document.createElement('canvas');
      cv.width = width;
      cv.height = h;
      cv.getContext('2d')?.drawImage(img, 0, 0, width, h);
      return await createImageBitmap(cv);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  } finally {
    root.unmount();
    host.remove();
  }
}
