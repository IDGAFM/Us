import type { SceneDef } from '../types';
import { R, D, bands, cloud, rng, wins, bench, glow } from '../gfx';
import { drawPerson, LOOKS } from '../sprites';

/* Футбольная коробка во дворе. С шести до девяти вечера, закат переходит в прожекторы. */
const POLES = [110, 370];
export const field: SceneDef = {
  id: 'field', name: 'Футбольная коробка', w: 480, y0: 130, y1: 168, spawn: { x: 120, y: 150 },
  layers: [
    { par: 0.12, draw: (g, W) => {
      bands(g, 0, 0, W, 130, ['#2b2358', '#4a3478', '#8a4a82', '#d0646a', '#f08a62', '#f6b078']);
      D(g, W * 0.6, 112, 15, '#ffd9a0'); D(g, W * 0.6, 112, 10, '#fff0c8');
      cloud(g, 70, 28, 2, '#9a5a8a', '#7a4278'); cloud(g, 200, 52, 2, '#d0688a', '#a0527a');
    } },
    { par: 0.45, draw: (g, W) => {
      const r = rng(6); let x = -6;
      while (x < W) { const bw = 20 + Math.floor(r() * 24), bh = 26 + Math.floor(r() * 44); R(g, x, 118 - bh, bw, bh, '#33264f'); wins(g, x + 3, 118 - bh + 4, bw - 6, bh - 8, r, { cw: 3, ch: 4, gx: 3, gy: 4, on: '#ffcf7a', off: '#241a3e', p: 0.3 }); x += bw + 1 + Math.floor(r() * 3); }
    } },
    { par: 1, draw: (g, W) => {
      const r = rng(41);
      R(g, 0, 116, W, 64, '#2f6a3e');
      for (let x = 0; x < W; x += 40) R(g, x, 116, 20, 64, '#358046');
      for (let i = 0; i < 160; i++) R(g, r() * W, 118 + r() * 60, 2, 1, r() > 0.5 ? '#3d8a4c' : '#285a34');
      R(g, 0, 126, W, 2, '#e8f0e8'); R(g, 0, 172, W, 2, '#e8f0e8');
      R(g, 238, 126, 2, 48, '#e8f0e8');
      for (let a = 0; a < 20; a++) { const dx = Math.round(Math.cos((a / 20) * 6.28) * 22), dy = Math.round(Math.sin((a / 20) * 6.28) * 9); R(g, 239 + dx, 150 + dy, 2, 1, '#e8f0e8'); }
      R(g, 0, 132, 40, 2, '#e8f0e8'); R(g, 0, 166, 40, 2, '#e8f0e8'); R(g, 40, 132, 2, 36, '#e8f0e8');
      R(g, W - 40, 132, 40, 2, '#e8f0e8'); R(g, W - 40, 166, 40, 2, '#e8f0e8'); R(g, W - 42, 132, 2, 36, '#e8f0e8');
      /* сетка-забор */
      R(g, 0, 44, W, 3, '#4a4a5c');
      for (let y = 48; y < 118; y += 4) R(g, 0, y, W, 1, 'rgba(16,16,28,.55)');
      for (let x = 0; x < W; x += 4) R(g, x, 48, 1, 70, 'rgba(16,16,28,.4)');
      for (let x = 0; x < W; x += 48) R(g, x, 44, 3, 76, '#3a3a4a');
      R(g, 0, 117, W, 3, '#3a3a4a');
      /* ворота */
      for (const gx of [12, 436]) {
        R(g, gx, 82, 3, 44, '#f4f4f4'); R(g, gx + 30, 82, 3, 44, '#f4f4f4'); R(g, gx, 80, 33, 3, '#f4f4f4');
        for (let y = 84; y < 126; y += 4) R(g, gx + 3, y, 27, 1, 'rgba(255,255,255,.35)');
        for (let x = gx + 3; x < gx + 30; x += 4) R(g, x, 83, 1, 43, 'rgba(255,255,255,.3)');
      }
      /* прожекторы */
      for (const x of POLES) { R(g, x, 6, 4, 114, '#2a2a38'); R(g, x - 12, 4, 28, 10, '#3a3a4c'); for (let i = 0; i < 4; i++) R(g, x - 10 + i * 7, 6, 5, 6, '#fff6c8'); }
      /* скамейка, сумки, бутылки */
      bench(g, 196, 150, 70, '#6a4a36', '#22222e');
      R(g, 202, 134, 16, 10, '#c0443a'); R(g, 224, 136, 14, 8, '#3a6ac0'); R(g, 246, 138, 6, 10, '#8fd6f0'); R(g, 248, 136, 2, 3, '#fff');
    } },
  ],
  anim: (g, t) => {
    const mk = (k: 'g2' | 'g3', ph: number, y: number) => {
      const xx = 240 + Math.sin(t / 1800 + ph) * 150, dir = Math.cos(t / 1800 + ph) > 0 ? 1 : -1;
      drawPerson(g, { x: xx, y, face: dir as 1 | -1, pose: 'stand', hold: null, moving: true, talk: false, seed: ph }, LOOKS[k], t);
    };
    mk('g2', 0, 140); mk('g3', 2, 160);
    const bx = 240 + Math.sin(t / 2600 + 0.6) * 140, by = 160 - Math.abs(Math.sin(t / 300)) * 14;
    D(g, bx, by, 3, '#f4f4f4'); R(g, bx - 1, by - 1, 2, 2, '#222');
    /* точка нажатия едет вместе с мячом, чтобы по нему можно было попасть */
    const hs = field.hotspots.find((h) => h.id === 'ball');
    if (hs) {
      hs.x = Math.round(bx) - 20; hs.y = 130; hs.w = 40; hs.h = 40;
      hs.stand = { x: Math.max(24, Math.min(456, Math.round(bx) - 22)), y: 154 };
    }
  },
  over: (g, t) => {
    for (const x of POLES) glow(g, x + 2, 10, 90, '255,246,200', 0.36 + 0.03 * Math.sin(t / 300 + x));
    glow(g, 240, 140, 160, '255,240,200', 0.07);
  },
  hotspots: [
    { id: 'ball', x: 200, y: 124, w: 50, h: 46, label: 'Мяч', stand: { x: 224, y: 150 }, emote: '⚽', text: ['Мяч прилетел мне прямо в ногу. Отдал пас вслепую, и вышло красиво.', 'Дриблинг! Ну, почти. Друг сказал «зачёт».'], him: ['Мяч прилетел мне прямо в ногу. Отдал пас вслепую, и вышло красиво.', 'Дриблинг! Ну, почти. Друг сказал «зачёт».'] },
    { id: 'goal', x: 434, y: 78, w: 40, h: 50, label: 'Ворота', stand: { x: 400, y: 150 }, needs: ['ball'], locked: 'Сначала разыграем мяч.', emote: '🎉', fx: 'hearts', text: ['Гол! В девятку, как в мечтах. Пацаны кричат, будто это финал.', 'Ещё один. Я сегодня в ударе.'] },
    { id: 'bench', x: 190, y: 130, w: 82, h: 28, label: 'Скамейка', stand: { x: 232, y: 164 }, text: ['На скамейке сумки и бутылки. Гитары среди вещей нет: она дома.'] },
    { id: 'lights', x: 96, y: 2, w: 30, h: 20, label: 'Прожектор', stand: { x: 112, y: 152 }, text: ['Прожекторы включили, значит скоро девять. Время летит, когда забиваешь.'] },
  ],
};
