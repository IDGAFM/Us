/* Движок мира: сцены, ходьба, камера, точки интереса, частицы, погода. Без React. */
import { VW, VH, G, mk, R, D, glow, txt } from './gfx';
import { LOOKS, drawPerson, drawEmote } from './sprites';
import { SCENES } from './scenes';
import type { Acts, Actor, ActorId, Fx, Hotspot, SceneDef, SceneId, World } from './types';

export const IDS: ActorId[] = ['me', 'him', 'cam', 'sis', 'g1', 'g2', 'g3', 'fr', 'clerk', 'guest1', 'guest2'];

type Baked = Array<{ c: HTMLCanvasElement; par: number; front: boolean }>;
const bakedCache = new Map<SceneId, Baked>();
function bake(s: SceneDef): Baked {
  const hit = bakedCache.get(s.id);
  if (hit) return hit;
  const out: Baked = s.layers.map((L) => {
    const Wl = s.w > VW ? VW + (s.w - VW) * L.par : s.w;
    const c = mk(Wl, VH);
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    L.draw(g, Math.round(Wl), VH);
    return { c, par: L.par, front: !!L.front };
  });
  bakedCache.set(s.id, out);
  return out;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const makeActor = (id: ActorId, i: number): Actor => ({
  id, x: -40, y: 150, tx: -40, ty: 150, show: false, face: 1, emote: '', emoteUntil: 0,
  pose: 'stand', hold: null, moving: false, talk: false, seed: i * 0.37 + 0.1,
});

export function makeWorld(): World {
  const actors = {} as Record<ActorId, Actor>;
  IDS.forEach((id, i) => { actors[id] = makeActor(id, i); });
  const w: World = {
    sceneId: 'home', scene: SCENES.home, actors, camX: 0, focus: 'me', ctl: null, explore: false,
    pending: null, arrived: null, used: new Set(), near: null, shakeUntil: 0, flashUntil: 0,
    parts: [], light: false, pend: null,
  };
  return w;
}

export function applyActs(w: World, acts: Acts | undefined, now: number) {
  if (!acts) return;
  for (const id of Object.keys(acts) as ActorId[]) {
    const s = acts[id];
    const a = w.actors[id];
    if (!s) continue;
    if (s.show === false) { a.show = false; a.moving = false; continue; }
    if (s.show && !a.show) {
      a.show = true;
      a.x = s.from ?? s.x ?? a.x;
      a.y = s.y ?? w.scene.spawn.y;
      a.tx = a.x; a.ty = a.y;
    }
    if (!a.show) continue;
    if (s.x !== undefined) a.tx = s.x;
    if (s.y !== undefined) a.ty = s.y;
    if (s.face) a.face = s.face;
    if (s.emote) { a.emote = s.emote; a.emoteUntil = now + 2600; }
    if (s.pose) a.pose = s.pose;
    if (s.hold !== undefined) a.hold = s.hold;
  }
}

export function loadScene(w: World, id: SceneId, acts: Acts | undefined, now: number, focus?: ActorId) {
  w.sceneId = id;
  w.scene = SCENES[id];
  for (const k of IDS) {
    const a = w.actors[k];
    a.show = false; a.x = -40; a.tx = -40; a.y = w.scene.spawn.y; a.ty = a.y;
    a.pose = 'stand'; a.hold = null; a.emote = ''; a.moving = false; a.talk = false;
  }
  w.used = new Set(); w.parts = []; w.light = false; w.ctl = null; w.explore = false;
  w.pending = null; w.arrived = null; w.near = null;
  w.pend = id === 'yard' ? { x: 0, y: 0, vy: 0, s: 'on' } : null;
  applyActs(w, acts, now);
  const first = focus ?? IDS.find((k) => w.actors[k].show) ?? 'me';
  w.focus = first;
  const a = w.actors[first];
  w.camX = clamp(a.x - VW / 2, 0, Math.max(0, w.scene.w - VW));
}

function spawn(w: World, x: number, y: number, ch: string, col: string, n: number) {
  for (let i = 0; i < n; i++) {
    w.parts.push({ x: x + (Math.random() - 0.5) * 18, y, vx: (Math.random() - 0.5) * 14, vy: -14 - Math.random() * 14, life: 0, max: 1.3 + Math.random() * 0.6, ch, col });
  }
}

export function applyFx(w: World, fx: Fx | 'light' | 'sit' | undefined, now: number, at?: { x: number; y: number }) {
  if (!fx) return;
  const a = w.actors[w.ctl ?? w.focus];
  const p = at ?? { x: a.x, y: a.y - 34 };
  if (fx === 'shake') w.shakeUntil = now + 450;
  if (fx === 'flash') w.flashUntil = now + 550;
  if (fx === 'hearts') spawn(w, p.x, p.y, '♥', '#ff6a8a', 6);
  if (fx === 'notes') spawn(w, p.x, p.y, '♪', '#ffd27a', 6);
  if (fx === 'light') w.light = !w.light;
  if (fx === 'sit') { a.pose = a.pose === 'sit' ? 'stand' : 'sit'; }
  if (fx === 'snap') {
    const h = w.actors.him;
    w.pend = { x: Math.round(h.x) + 3, y: h.y - 14, vy: 0, s: 'fall' };
    w.shakeUntil = now + 250;
  }
}

export function setTalk(w: World, who?: string) {
  for (const k of IDS) w.actors[k].talk = k === who;
}

export function tapAt(w: World, wx: number, wy: number) {
  if (!w.ctl) return;
  const s = w.scene;
  let hit: Hotspot | null = null;
  for (const h of s.hotspots) {
    if (wx >= h.x - 4 && wx <= h.x + h.w + 4 && wy >= h.y - 4 && wy <= h.y + h.h + 4) {
      if (!hit || h.w * h.h < hit.w * hit.h) hit = h;
    }
  }
  const a = w.actors[w.ctl];
  if (a.pose === 'sit') a.pose = 'stand';
  if (hit) {
    w.pending = hit;
    const st = hit.stand ?? { x: hit.x + hit.w / 2, y: s.y1 - 6 };
    a.tx = clamp(st.x, 8, s.w - 8); a.ty = clamp(st.y, s.y0, s.y1);
  } else {
    w.pending = null;
    a.tx = clamp(wx, 8, s.w - 8); a.ty = clamp(wy, s.y0, s.y1);
  }
}

export function nudge(w: World, dx: number, dy: number) {
  if (!w.ctl) return;
  const a = w.actors[w.ctl], s = w.scene;
  if (a.pose === 'sit') a.pose = 'stand';
  w.pending = null;
  a.tx = clamp(a.tx + dx, 8, s.w - 8); a.ty = clamp(a.ty + dy, s.y0, s.y1);
}

export function update(w: World, dt: number): Hotspot | null {
  const s = w.scene;
  for (const k of IDS) {
    const a = w.actors[k];
    if (!a.show) { a.moving = false; continue; }
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
    if (d > 0.8) {
      const st = Math.min(d, (k === w.ctl ? 72 : 58) * dt);
      a.x += (dx / d) * st; a.y += (dy / d) * st;
      a.moving = true;
      if (Math.abs(dx) > 0.5) a.face = dx > 0 ? 1 : -1;
      if (a.pose === 'sit') a.pose = 'stand';
    } else { a.x = a.tx; a.y = a.ty; a.moving = false; }
  }
  for (const k of IDS) {
    const a = w.actors[k];
    if (!a.show || a.moving || k === w.ctl || a.pose === 'sit') continue;
    let best: Actor | null = null, bd = 130;
    for (const o of IDS) { const b = w.actors[o]; if (o === k || !b.show) continue; const dd = Math.abs(b.x - a.x); if (dd < bd && dd > 2) { bd = dd; best = b; } }
    if (best) a.face = best.x > a.x ? 1 : -1;
  }
  const f = w.actors[w.ctl ?? w.focus];
  if (f.show) {
    const target = clamp(f.x - VW / 2, 0, Math.max(0, s.w - VW));
    w.camX += (target - w.camX) * Math.min(1, dt * 4);
  }
  for (const p of w.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  w.parts = w.parts.filter((p) => p.life < p.max);
  if (w.pend?.s === 'fall') {
    w.pend.vy += 0.18; w.pend.y += w.pend.vy;
    const g0 = w.actors.him.y - 2;
    if (w.pend.y >= g0) { w.pend.y = g0; w.pend.s = 'off'; }
  }
  let arrived: Hotspot | null = null;
  if (w.ctl) {
    const a = w.actors[w.ctl];
    if (w.pending && !a.moving) {
      arrived = w.pending; w.pending = null;
      a.face = arrived.face ?? (arrived.x + arrived.w / 2 >= a.x ? 1 : -1);
    }
    let near: Hotspot | null = null, nd = 60;
    for (const h of s.hotspots) {
      const cx = clamp(a.x, h.x, h.x + h.w);
      const dd = Math.abs(a.x - cx) + Math.max(0, Math.abs(a.y - (h.y + h.h)) - 50) * 0.5;
      if (dd < nd) { nd = dd; near = h; }
    }
    w.near = near;
  } else w.near = null;
  return arrived;
}

export function render(g: G, w: World, now: number) {
  const s = w.scene;
  g.save();
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#000'; g.fillRect(0, 0, VW, VH);
  if (now < w.shakeUntil) g.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 3));
  const layers = bake(s);
  const cx = Math.round(w.camX);
  for (const L of layers) if (!L.front) g.drawImage(L.c, -Math.round(cx * L.par), 0);
  g.save();
  g.translate(-cx, 0);
  s.anim?.(g, now, w);
  if (w.pend && (w.sceneId === 'yard' || w.pend.s !== 'on')) {
    const p = w.pend;
    if (p.s === 'on') {
      const h = w.actors.him;
      if (h.show) { /* кулон нарисован на нём спрайтом */ }
    } else { R(g, p.x - 2, p.y + 1, 5, 1, '#d4d8e2'); R(g, p.x - 1, p.y - 1, 3, 3, '#14141e'); R(g, p.x - 1, p.y - 1, 1, 1, '#8a8aa8'); }
  }
  const order = IDS.filter((k) => w.actors[k].show).sort((a, b) => w.actors[a].y - w.actors[b].y);
  for (const k of order) {
    const a = w.actors[k];
    if (k === w.ctl && w.explore) { R(g, a.x - 10, a.y + 2, 20, 1, `rgba(255,224,138,${0.5 + 0.3 * Math.sin(now / 200)})`); }
    drawPerson(g, a, LOOKS[k], now);
  }
  for (const k of order) { const a = w.actors[k]; if (a.emote && now < a.emoteUntil) drawEmote(g, a.x, a.y, a.emote, now); }
  for (const p of w.parts) {
    const al = 1 - p.life / p.max;
    g.globalAlpha = al; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillStyle = p.col;
    g.fillText(p.ch, Math.round(p.x), Math.round(p.y)); g.globalAlpha = 1;
  }
  g.restore();
  for (const L of layers) if (L.front) g.drawImage(L.c, -Math.round(cx * L.par), 0);

  g.save();
  g.translate(-cx, 0);
  s.over?.(g, now, w);
  if (s.weather?.includes('fireflies')) {
    for (let i = 0; i < 16; i++) {
      const x = ((i * 97) % s.w) + Math.sin(now / 900 + i) * 14, y = 96 + ((i * 13) % 50) + Math.cos(now / 700 + i * 2) * 8;
      const b = 0.4 + 0.6 * Math.max(0, Math.sin(now / 500 + i * 1.7));
      glow(g, x, y, 7, '200,255,120', 0.55 * b); R(g, x, y, 1, 1, `rgba(255,255,200,${b})`);
    }
  }
  if (w.explore) {
    for (const h of s.hotspots) {
      if (w.used.has(h.id)) continue;
      const bob = Math.round(Math.sin(now / 260 + h.x));
      const x = Math.round(h.x + h.w / 2), y = Math.round(h.y - 3) + bob;
      R(g, x - 1, y - 3, 3, 1, '#ffe08a'); R(g, x, y - 4, 1, 3, '#ffe08a'); R(g, x - 1, y - 2, 3, 1, '#fff6c8');
    }
    if (w.near) {
      const h = w.near;
      g.font = 'bold 7px "Courier New",monospace';
      const tw = Math.ceil(g.measureText(h.label).width) + 8;
      const x = clamp(h.x + h.w / 2 - tw / 2, cx + 2, cx + VW - tw - 2), y = Math.max(4, h.y - 20);
      R(g, x - 1, y - 1, tw + 2, 13, '#1b1226'); R(g, x, y, tw, 11, '#f4ecff');
      txt(g, h.label, x + tw / 2, y + 8, '#1b1226', 7);
    }
  }
  g.restore();

  if (s.weather?.includes('rain')) {
    for (let i = 0; i < 80; i++) { const x = (i * 47 + now / 7) % VW, y = (i * 61 + now / 2.4) % VH; R(g, x, y, 1, 5, 'rgba(190,205,240,.42)'); }
    g.fillStyle = 'rgba(30,34,60,.12)'; g.fillRect(0, 0, VW, VH);
  }
  if (s.weather?.includes('snow')) for (let i = 0; i < 50; i++) R(g, (i * 53 + now / 30 + Math.sin(now / 700 + i) * 6) % VW, (i * 31 + now / 18) % VH, 1, 1, '#fff');
  if (now < w.flashUntil) { g.fillStyle = `rgba(255,255,255,${Math.min(1, (w.flashUntil - now) / 400)})`; g.fillRect(0, 0, VW, VH); }
  /* виньетка */
  const vg = g.createRadialGradient(VW / 2, VH / 2, VH * 0.55, VW / 2, VH / 2, VW * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.32)');
  g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
  g.restore();
  void D;
}

/** Рисует только фон сцены (без людей и подсказок): для мини-игр со своим холстом. */
export function drawBackdrop(g: G, id: SceneId, camX: number) {
  for (const L of bake(SCENES[id])) if (!L.front) g.drawImage(L.c, -Math.round(camX * L.par), 0);
}
