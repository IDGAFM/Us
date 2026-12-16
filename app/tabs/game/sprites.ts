/* Люди, коты, машины, эмоции. Всё рисуется прямоугольниками, без картинок. */
import { G, R, D, glow, mk } from './gfx';
import type { ActorId, Hold, Pose } from './types';

export type Look = {
  skin: string; hair: string; style: 'bob' | 'short' | 'long' | 'cap' | 'bun';
  top: string; sleeve: string; bottom: string; shoes: string;
  cardigan?: string; chain?: boolean; apron?: boolean; blush?: boolean; cap?: string;
};

/* Внешность по фото: она с каре и белой кофтой поверх чёрного топа,
   он с короткой тёмной причёской, белой футболкой и цепочкой с чёрным кристаллом. */
export const LOOKS: Record<ActorId, Look> = {
  me: { skin: '#f1c7a5', hair: '#4b2f27', style: 'bob', top: '#22222c', sleeve: '#f3eee6', cardigan: '#f3eee6', bottom: '#3b4663', shoes: '#f0f0f0', blush: true },
  him: { skin: '#efbf9a', hair: '#3a281f', style: 'short', top: '#f1ede4', sleeve: '#f1ede4', bottom: '#2b2d3e', shoes: '#e8e8ee', chain: true },
  cam: { skin: '#f1c7a5', hair: '#1d1822', style: 'long', top: '#6fc3b0', sleeve: '#6fc3b0', bottom: '#3a3a52', shoes: '#f0f0f0', blush: true },
  sis: { skin: '#f1c7a5', hair: '#caa075', style: 'long', top: '#f0cf68', sleeve: '#f0cf68', bottom: '#4a4468', shoes: '#f0f0f0', blush: true },
  g1: { skin: '#e8b995', hair: '#5a3b2a', style: 'short', top: '#4a5878', sleeve: '#4a5878', bottom: '#2a2a38', shoes: '#ddd' },
  g2: { skin: '#e8b995', hair: '#1c1c24', style: 'cap', cap: '#8a3a3a', top: '#8a3a3a', sleeve: '#8a3a3a', bottom: '#33384a', shoes: '#eee' },
  g3: { skin: '#e2b08c', hair: '#2c2430', style: 'short', top: '#3a6a4a', sleeve: '#3a6a4a', bottom: '#2a2a38', shoes: '#ddd' },
  fr: { skin: '#f1c7a5', hair: '#2a1c20', style: 'long', top: '#e8a0c0', sleeve: '#e8a0c0', bottom: '#3a3a52', shoes: '#f0f0f0', blush: true },
  clerk: { skin: '#f0c4a0', hair: '#6a5a50', style: 'bun', top: '#d85a5a', sleeve: '#d85a5a', bottom: '#3a3a4a', shoes: '#ddd', apron: true },
  guest1: { skin: '#efc19c', hair: '#2a2024', style: 'short', top: '#f2f2f2', sleeve: '#f2f2f2', bottom: '#2a2a35', shoes: '#ddd' },
  guest2: { skin: '#f1c7a5', hair: '#33262a', style: 'bob', top: '#4a5a8c', sleeve: '#d8d8e8', bottom: '#2a2a35', shoes: '#ddd', blush: true },
};

export type DrawActor = { x: number; y: number; face: 1 | -1; pose: Pose; hold: Hold; moving: boolean; talk: boolean; seed: number };

export function drawPerson(g: G, a: DrawActor, L: Look, t: number) {
  g.save();
  g.translate(Math.round(a.x), Math.round(a.y));
  if (a.face < 0) g.scale(-1, 1);
  const sit = a.pose === 'sit';
  const mv = a.moving && !sit;
  const ph = t / 100 + a.seed * 7;
  const sw = mv ? Math.sin(ph) : 0;
  const br = !mv && Math.sin(t / 650 + a.seed * 5) > 0.55 ? -1 : 0;
  const sy = sit ? 5 : 0;
  const f = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  f(-8, -1, 16, 2, 'rgba(0,0,0,.26)');
  f(-6, 1, 12, 1, 'rgba(0,0,0,.16)');
  const top = -20 + sy + br;
  const hy = -32 + sy + br;

  if (L.style === 'bob') f(-7, hy - 1, 14, 15, L.hair);
  if (L.style === 'long') f(-7, hy - 1, 14, 24, L.hair);

  if (!sit) {
    const la = Math.round(sw * 2), lb = -la;
    const ua = mv && sw > 0.3 ? 1 : 0, ub = mv && sw < -0.3 ? 1 : 0;
    f(-4 + la, -9, 3, 7 - ua, L.bottom);
    f(1 + lb, -9, 3, 7 - ub, L.bottom);
    f(-4 + la, -2 - ua, 4, 2, L.shoes);
    f(1 + lb, -2 - ub, 4, 2, L.shoes);
  } else {
    f(-4, -5, 11, 3, L.bottom);
    f(5, -2, 3, 3, L.bottom);
    f(6, 0, 4, 2, L.shoes);
  }

  const ay = mv ? Math.round(-sw) : 0;
  f(-9, top + 1 - ay, 3, 9, L.sleeve);
  f(-9, top + 9 - ay, 3, 2, L.skin);
  f(-6, top, 12, 11, L.cardigan ?? L.top);
  if (L.cardigan) {
    f(-2, top, 4, 11, L.top);
    f(-3, top, 1, 11, 'rgba(0,0,0,.08)');
  }
  if (L.apron) f(-5, top + 3, 10, 8, '#f4f4f4');
  if (L.chain) {
    for (let i = 0; i < 5; i++) {
      f(-4 + i, top + i, 1, 1, '#d4d8e2');
      f(3 - i, top + i, 1, 1, '#d4d8e2');
    }
    f(-1, top + 5, 2, 3, '#14141e');
    f(-1, top + 5, 1, 1, '#8a8aa8');
  }
  if (L.cardigan) {
    f(-2, top + 1, 1, 1, '#caa84a');
    f(1, top + 1, 1, 1, '#caa84a');
  }
  f(6, top + 1 + ay, 3, 9, L.sleeve);
  f(6, top + 9 + ay, 3, 2, L.skin);

  f(-1, top - 2, 3, 2, L.skin);
  f(-5, hy, 10, 10, L.skin);
  f(-6, hy + 4, 1, 2, L.skin);
  f(5, hy + 4, 1, 2, L.skin);
  f(-5, hy + 9, 10, 1, 'rgba(0,0,0,.08)');

  const h = L.hair;
  if (L.style === 'short') {
    f(-6, hy - 3, 12, 4, h); f(-6, hy + 1, 1, 4, h); f(5, hy + 1, 1, 3, h);
    f(-5, hy + 1, 7, 1, h); f(-5, hy + 2, 3, 1, h);
    f(-3, hy - 4, 4, 1, h); f(2, hy - 4, 3, 1, h);
  } else if (L.style === 'bob' || L.style === 'long') {
    const len = L.style === 'bob' ? 12 : 17;
    f(-6, hy - 3, 12, 4, h); f(-5, hy + 1, 6, 2, h); f(-5, hy + 3, 2, 1, h);
    f(-7, hy + 2, 2, len, h); f(5, hy + 2, 2, len - 1, h);
    f(-3, hy - 4, 7, 1, h);
  } else if (L.style === 'cap') {
    f(-6, hy - 3, 12, 4, L.cap ?? '#a33'); f(2, hy, 8, 2, L.cap ?? '#a33'); f(-6, hy + 1, 1, 3, h);
  } else {
    f(-6, hy - 3, 12, 4, h); f(-5, hy + 1, 3, 1, h); f(-2, hy - 6, 5, 3, h);
  }

  const blink = ((t / 1000 + a.seed * 3) % 4) < 0.12;
  f(-1, hy + (blink ? 6 : 5), 1, blink ? 1 : 2, '#1b1226');
  f(2, hy + (blink ? 6 : 5), 1, blink ? 1 : 2, '#1b1226');
  f(-2, hy + 3, 2, 1, h);
  f(2, hy + 3, 2, 1, h);
  if (a.talk && Math.floor(t / 140) % 2 === 0) f(0, hy + 8, 2, 2, '#7a2f35');
  else f(0, hy + 8, 2, 1, '#b0605a');
  if (L.blush) {
    f(-3, hy + 7, 2, 1, 'rgba(235,110,130,.55)');
    f(3, hy + 7, 2, 1, 'rgba(235,110,130,.55)');
  }

  if (a.hold === 'guitar') {
    const gy = top + 4;
    f(1, gy + 2, 9, 7, '#b0703c'); f(2, gy + 3, 7, 5, '#c98650'); f(4, gy + 4, 3, 3, '#3a1f12');
    for (let i = 0; i < 8; i++) f(9 + i, gy + 3 - i, 2, 2, '#5a3820');
    f(17, gy - 6, 3, 4, '#2e1a0e');
    f(8, gy + 4, 2, 2, L.skin);
  } else if (a.hold === 'bag' || a.hold === 'eggs') {
    f(8, top + 11, 6, 8, '#ecebf2'); f(8, top + 11, 1, 8, '#d0d0dc');
    f(9, top + 14, 4, 3, a.hold === 'eggs' ? '#efd9a6' : '#8fc06a');
    f(9, top + 9, 1, 2, '#cfcfd8'); f(12, top + 9, 1, 2, '#cfcfd8');
  } else if (a.hold === 'phone') {
    f(7, top + 6 + ay, 3, 5, '#14141c'); f(8, top + 7 + ay, 1, 3, '#a8d8ff');
  }
  g.restore();
}

export function drawEmote(g: G, x: number, y: number, em: string, t: number) {
  const bx = Math.round(x) - 9;
  const by = Math.round(y) - 52 - Math.round(Math.sin(t / 200));
  g.fillStyle = '#1b1226';
  g.fillRect(bx - 1, by, 20, 14);
  g.fillRect(bx, by - 1, 18, 16);
  g.fillStyle = '#fff';
  g.fillRect(bx, by, 18, 14);
  g.fillRect(bx + 1, by - 0, 16, 14);
  g.fillStyle = '#1b1226';
  g.fillRect(bx + 7, by + 15, 4, 1);
  g.fillStyle = '#fff';
  g.fillRect(bx + 8, by + 14, 2, 2);
  g.font = '10px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center';
  g.fillStyle = '#222';
  g.fillText(em, bx + 9, by + 11);
}

export function drawCat(g: G, x: number, y: number, t: number, o: { dir?: 1 | -1; state?: 'sit' | 'walk' | 'lie'; col?: string; col2?: string } = {}) {
  const col = o.col ?? '#c9803a', col2 = o.col2 ?? '#f0e0c8';
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if ((o.dir ?? 1) < 0) g.scale(-1, 1);
  const f = (a: number, b: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(a, b, w, h); };
  const sw = Math.round(Math.sin(t / 320) * 2);
  f(-6, 0, 12, 1, 'rgba(0,0,0,.22)');
  if ((o.state ?? 'sit') === 'sit') {
    f(-4, -8, 7, 8, col); f(-3, -3, 5, 3, col2);
    f(0, -13, 7, 6, col); f(0, -15, 2, 2, col); f(5, -15, 2, 2, col);
    f(2, -11, 1, 1, '#ffe36a'); f(5, -11, 1, 1, '#ffe36a'); f(3, -9, 2, 1, '#e07a8a');
    f(-6, -3, 2, 3, col); f(-7 + sw, -8, 2, 6, col);
  } else if (o.state === 'lie') {
    f(-6, -5, 12, 5, col); f(5, -7, 6, 5, col); f(5, -9, 2, 2, col); f(9, -9, 2, 2, col);
    f(-8, -3 + sw, 3, 2, col);
  } else {
    const l = Math.round(Math.sin(t / 110) * 1.5);
    f(-6, -8, 11, 5, col); f(-6, -3, 2, 3 + l, col); f(3, -3, 2, 3 - l, col);
    f(4, -12, 6, 5, col); f(4, -14, 2, 2, col); f(8, -14, 2, 2, col); f(7, -10, 1, 1, '#ffe36a');
    f(-9, -12 + sw, 3, 6, col);
  }
  g.restore();
}

export function drawCar(g: G, x: number, y: number, col: string, dir: 1 | -1, lights = false) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (dir < 0) g.scale(-1, 1);
  const f = (a: number, b: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(a, b, w, h); };
  f(-18, 0, 36, 2, 'rgba(0,0,0,.28)');
  f(-17, -9, 34, 7, col);
  f(-17, -9, 34, 1, 'rgba(255,255,255,.25)');
  f(-9, -15, 18, 7, col);
  f(-8, -14, 7, 5, '#a9cbe8'); f(1, -14, 8, 5, '#a9cbe8');
  f(-1, -14, 2, 5, col);
  f(-17, -4, 34, 1, 'rgba(0,0,0,.2)');
  D(g, -10, -2, 3, '#14141a'); D(g, 10, -2, 3, '#14141a');
  D(g, -10, -2, 1, '#9a9aa6'); D(g, 10, -2, 1, '#9a9aa6');
  f(16, -8, 2, 2, lights ? '#fff6c0' : '#e8e0b0');
  f(-18, -8, 1, 2, '#d03a3a');
  if (lights) glow(g, 24, -7, 16, '255,240,180', 0.45);
  g.restore();
}

export function drawPortrait(g: G, id: ActorId) {
  g.clearRect(0, 0, 48, 48);
  g.save();
  g.translate(24, 100);
  g.scale(3, 3);
  drawPerson(g, { x: 0, y: 0, face: 1, pose: 'stand', hold: null, moving: false, talk: false, seed: 0 }, LOOKS[id], 0);
  g.restore();
}

export const portraitCanvas = () => mk(48, 48);
