/* Низкоуровневые помощники рисования (пиксель-арт). Без React и DOM-зависимостей, кроме mk(). */
export const VW = 320;
export const VH = 180;
export type G = CanvasRenderingContext2D;

export const mk = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

export function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function R(g: G, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function D(g: G, cx: number, cy: number, r: number, c: string) {
  g.fillStyle = c;
  const rr = Math.max(1, Math.round(r));
  for (let dy = -rr; dy <= rr; dy++) {
    const w = Math.floor(Math.sqrt(rr * rr - dy * dy));
    g.fillRect(Math.round(cx) - w, Math.round(cy) + dy, 2 * w + 1, 1);
  }
}

/** Ступенчатый градиент с дизерингом на стыках, как в старых играх. */
export function bands(g: G, x: number, y: number, w: number, h: number, cols: string[]) {
  const n = cols.length;
  const bh = h / n;
  cols.forEach((c, i) => {
    R(g, x, y + i * bh, w, Math.ceil(bh), c);
    if (i > 0) {
      const yb = Math.round(y + i * bh);
      for (let xx = 0; xx < w; xx += 2) R(g, x + xx, yb - 1, 1, 1, c);
      for (let xx = 0; xx < w; xx += 4) R(g, x + xx + 1, yb - 2, 1, 1, c);
    }
  });
}

export function glow(g: G, x: number, y: number, r: number, rgb: string, a = 0.5, add = true) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.save();
  if (add) g.globalCompositeOperation = 'lighter';
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.restore();
}

export function txt(g: G, s: string, x: number, y: number, color = '#fff', size = 7, align: CanvasTextAlign = 'center') {
  g.font = `bold ${size}px "Courier New",monospace`;
  g.textAlign = align;
  g.fillStyle = color;
  g.fillText(s, Math.round(x), Math.round(y));
}

export function wins(
  g: G, x: number, y: number, w: number, h: number, r: () => number,
  o: { cw?: number; ch?: number; gx?: number; gy?: number; on?: string; off?: string; p?: number; frame?: string } = {},
) {
  const cw = o.cw ?? 6, ch = o.ch ?? 8, gx = o.gx ?? 5, gy = o.gy ?? 6;
  for (let yy = y; yy + ch <= y + h; yy += ch + gy) {
    for (let xx = x; xx + cw <= x + w; xx += cw + gx) {
      if (o.frame) R(g, xx - 1, yy - 1, cw + 2, ch + 2, o.frame);
      const lit = r() < (o.p ?? 0.5);
      R(g, xx, yy, cw, ch, lit ? (o.on ?? '#ffd27a') : (o.off ?? '#24304a'));
      if (!lit) R(g, xx, yy, cw, 1, 'rgba(255,255,255,.12)');
      R(g, xx - 1, yy + ch, cw + 2, 1, 'rgba(0,0,0,.28)');
    }
  }
}

export function bricks(g: G, x: number, y: number, w: number, h: number, c1: string, c2: string, mortar: string, r: () => number) {
  R(g, x, y, w, h, mortar);
  for (let yy = 0; yy < h; yy += 4) {
    for (let xx = (yy / 4) % 2 ? -4 : 0; xx < w; xx += 8) {
      const bx = Math.max(0, xx), bw = Math.min(7, w - bx, xx + 7 - bx);
      if (bw > 0) R(g, x + bx, y + yy, bw, 3, r() > 0.5 ? c1 : c2);
    }
  }
}

export function tree(g: G, x: number, by: number, h: number, leaf: [string, string, string], trunk = '#3a2a22') {
  R(g, x - 2, by - h * 0.5, 4, h * 0.5, trunk);
  R(g, x - 2, by - h * 0.5, 1, h * 0.5, 'rgba(255,255,255,.12)');
  const cy = by - h * 0.62;
  D(g, x, cy, h * 0.3, leaf[0]);
  D(g, x - h * 0.2, cy + h * 0.1, h * 0.21, leaf[0]);
  D(g, x + h * 0.2, cy + h * 0.1, h * 0.21, leaf[0]);
  D(g, x - h * 0.07, cy - h * 0.1, h * 0.17, leaf[1]);
  D(g, x + h * 0.1, cy - h * 0.16, h * 0.09, leaf[2]);
  D(g, x - h * 0.2, cy + h * 0.02, h * 0.08, leaf[1]);
}

export function lamp(g: G, x: number, by: number, h: number, col = '#1b1430', head = '#ffe9a8') {
  R(g, x, by - h, 2, h, col);
  R(g, x - 5, by - h, 9, 2, col);
  R(g, x - 6, by - h + 2, 3, 2, head);
}

export function bench(g: G, x: number, by: number, w: number, wood = '#7a5336', metal = '#2b2433') {
  R(g, x, by - 14, w, 2, wood);
  R(g, x, by - 11, w, 2, wood);
  R(g, x, by - 8, w, 3, wood);
  R(g, x + 2, by - 5, 2, 5, metal);
  R(g, x + w - 4, by - 5, 2, 5, metal);
  R(g, x, by - 14, w, 1, 'rgba(255,255,255,.14)');
}

export function cloud(g: G, x: number, y: number, s: number, c: string, c2: string) {
  D(g, x, y, 5 * s, c);
  D(g, x + 7 * s, y + s, 4 * s, c);
  D(g, x - 7 * s, y + 2 * s, 4 * s, c);
  R(g, x - 10 * s, y + 2 * s, 21 * s, 3 * s, c);
  R(g, x - 10 * s, y + 5 * s, 21 * s, Math.max(1, s), c2);
}

export function stars(g: G, w: number, h: number, n: number, r: () => number) {
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * w), y = Math.floor(r() * h);
    R(g, x, y, 1, 1, r() > 0.8 ? '#fff6c8' : r() > 0.5 ? '#ffffff' : '#b9b0ff');
    if (r() > 0.94) {
      R(g, x - 1, y, 3, 1, 'rgba(255,255,255,.45)');
      R(g, x, y - 1, 1, 3, 'rgba(255,255,255,.45)');
    }
  }
}

export function checker(g: G, x: number, y: number, w: number, h: number, s: number, c1: string, c2: string) {
  for (let yy = 0; yy < h; yy += s) for (let xx = 0; xx < w; xx += s) R(g, x + xx, y + yy, s, s, ((xx / s + yy / s) & 1) ? c1 : c2);
}
