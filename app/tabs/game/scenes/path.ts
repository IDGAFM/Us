import type { SceneDef } from '../types';
import { R, D, rng, tree, stars, glow, txt } from '../gfx';

/* Тропинка без освещения: самый тёмный отрезок. Здесь работает фонарик телефона. */
export const path: SceneDef = {
  id: 'path', name: 'Тропинка без фонарей', w: 560, y0: 130, y1: 168, spawn: { x: 30, y: 152 },
  layers: [
    { par: 0.12, draw: (g, W) => {
      [['#04030f'], ['#070516'], ['#0a081e'], ['#100c28']].forEach((c, i) => R(g, 0, i * 32, W, 33, c[0]!));
      stars(g, W, 110, 90, rng(3));
      D(g, W * 0.2, 22, 7, '#e8e4cc'); D(g, W * 0.2 + 2, 20, 6, '#fffbe4');
      glow(g, W * 0.2, 22, 36, '200,200,255', 0.14, false);
    } },
    { par: 0.45, draw: (g, W) => {
      const r = rng(9);
      glow(g, W * 0.5, 112, 150, '255,150,80', 0.3, false);
      let x = -6;
      while (x < W) { const bw = 20 + Math.floor(r() * 22), bh = 14 + Math.floor(r() * 30); R(g, x, 126 - bh, bw, bh, '#0b081a'); x += bw + 2; }
    } },
    { par: 1, draw: (g, W) => {
      const r = rng(31);
      R(g, 0, 118, W, 14, '#0a1814');
      for (let i = 0; i < 100; i++) R(g, r() * W, 118 + r() * 12, 1, 2, '#12281f');
      R(g, 0, 130, W, 50, '#17152a');
      for (let i = 0; i < 120; i++) R(g, r() * W, 132 + r() * 46, 2, 1, r() > 0.5 ? '#201e38' : '#100e20');
      for (const x of [20, 80, 150, 230, 420, 520]) tree(g, x, 132, 70 + (x % 7) * 4, ['#050f0c', '#0a1a14', '#0e2018']);
      for (let x = 0; x < W; x += 9) { R(g, x, 112, 6, 22, '#161226'); R(g, x, 112, 6, 1, '#2a2440'); }
      R(g, 0, 134, W, 2, '#0e0c1a');
      R(g, 296, 64, 4, 70, '#0a0816'); R(g, 288, 62, 16, 3, '#0a0816'); R(g, 286, 65, 5, 4, '#2a2a3a');
      R(g, 360, 104, 56, 30, '#071410'); D(g, 372, 110, 14, '#081814'); D(g, 396, 112, 14, '#081814'); D(g, 384, 104, 12, '#0a1c16');
      R(g, 460, 60, 100, 74, '#1a1630'); for (let y = 60; y < 134; y += 6) R(g, 460, y, 100, 1, '#120f24');
      R(g, 150, 150, 40, 8, '#1a1c3a'); R(g, 154, 152, 12, 1, '#4a4c78');
    } },
  ],
  anim: (g, t, w) => {
    const flick = Math.floor(t / 70) % 23 < 5 ? 0.5 : 0;
    if (flick) { glow(g, 288, 68, 40, '255,214,120', 0.35); R(g, 286, 65, 5, 4, '#ffe9a8'); }
    if (w.light) {
      g.fillStyle = '#e8e0ff';
      txt(g, '☆ us ☆', 508, 92, '#ff7aa6', 14);
      txt(g, 'Здесь были Вася', 508, 112, '#8ad0ff', 6);
      txt(g, 'и Лёша 2018', 508, 120, '#8ad0ff', 6);
    }
    if (w.used.has('bush')) { R(g, 380, 120, 2, 2, '#ffe36a'); R(g, 386, 120, 2, 2, '#ffe36a'); }
  },
  over: (g, t, w) => {
    g.fillStyle = 'rgba(2,2,14,.38)';
    g.fillRect(w.camX, 0, 320, 180);
    if (w.light && w.ctl) {
      const a = w.actors[w.ctl];
      const x = a.x + a.face * 8, y = a.y - 12;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(x, y, 2, x + a.face * 60, y + 10, 90);
      gr.addColorStop(0, 'rgba(255,248,210,.7)'); gr.addColorStop(1, 'rgba(255,248,210,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + a.face * 120, y - 46); g.lineTo(x + a.face * 120, y + 66); g.closePath(); g.fill();
      g.restore();
      glow(g, x, y, 14, '255,250,230', 0.5);
    }
    void t;
  },
  hotspots: [
    { id: 'lamp', x: 280, y: 58, w: 28, h: 76, label: 'Фонарь', stand: { x: 294, y: 152 }, text: ['Фонарь мигает и гаснет, как нервная лампочка. Здесь всегда так.', 'Подумала про себя: «Электрики, вы где?»'] },
    { id: 'bush', x: 356, y: 98, w: 64, h: 38, label: 'Кусты', stand: { x: 388, y: 152 }, fx: 'shake', emote: '😱', text: ['Из кустов вылетело что-то мохнатое. Я чуть не умерла. Оказалось, просто кот.', 'Кот посмотрел на меня как на идиотку и ушёл. Справедливо.'] },
    { id: 'wall', x: 462, y: 62, w: 98, h: 70, label: 'Стена', stand: { x: 500, y: 150 }, light: true, locked: 'Тут что-то написано, но темно. Нужен фонарик.', fx: 'hearts', text: ['На стене мелом выведено «us» и сердечко. Совпадение, наверное.', 'Никто не знает, кто это написал. Спойлер: не мы. Пока.'] },
    { id: 'puddle', x: 146, y: 146, w: 48, h: 14, label: 'Лужа', stand: { x: 170, y: 164 }, text: ['В луже отражаются звёзды. В темноте она кажется бездонной.'] },
  ],
};
