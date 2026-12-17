'use client';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { VW, VH, D, R, txt } from './gfx';
import { drawBackdrop } from './engine';
import { LOOKS, drawPerson } from './sprites';

/* Мини-футбол во дворе. Тапай по полю, чтобы бежать к мячу, жми «Удар!», когда прицел на воротах там, куда надо.
   Защитники отбирают мяч, вратарь ловит. Забил хотя бы один гол, можно идти дальше или играть ещё. */
const CAMX = 160;
const X0 = 178, X1 = 436, Y0 = 134, Y1 = 168, GOAL_X = 438;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/* Баланс подобран симуляцией: ~15–30% гола с дальней дистанции, 50%+ вблизи (плюс защитники мешают) */
const SHOT_SPEED = 290, BALL_FRICTION = 0.55;
const KEEPER_REACT = 0.35, KEEPER_SPEED = 40, KEEPER_CATCH = 8;

type Dfn = { x: number; y: number; cd: number; face: 1 | -1 };
const fresh = () => ({
  me: { x: 230, y: 152, tx: 230, ty: 152, face: 1 as 1 | -1, stun: 0 },
  d: [{ x: 350, y: 142, cd: 0, face: -1 as 1 | -1 }, { x: 320, y: 166, cd: 0, face: -1 as 1 | -1 }] as Dfn[],
  k: { y: 152, aim: null as number | null, react: 0, ph: Math.random() * 6.28 },
  ball: { x: 262, y: 152, vx: 0, vy: 0, own: false },
  freeze: 0, msg: '', msgT: 0,
});

export function FootballGame({ onDone }: { onDone: (win: boolean) => void }) {
  const cv = useRef<HTMLCanvasElement | null>(null);
  const S = useRef({ ...fresh(), t: 0, goals: 0, hasOwn: false });
  const [goals, setGoals] = useState(0);
  const [panel, setPanel] = useState(false);
  const [hasBall, setHasBall] = useState(false);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { if (panel) nextRef.current?.focus(); }, [panel]);

  const shoot = () => {
    const s = S.current;
    if (!s.ball.own || s.freeze > 0) return;
    const aimY = Y0 + 4 + (0.5 + 0.5 * Math.sin(s.t * 2.4)) * (Y1 - Y0 - 8);
    const dx = GOAL_X + 6 - s.ball.x, dy = aimY - s.ball.y, d = Math.hypot(dx, dy) || 1;
    s.ball.own = false; s.ball.vx = (dx / d) * SHOT_SPEED; s.ball.vy = (dy / d) * SHOT_SPEED;
    /* вратарь замечает удар не сразу и прыгает с ошибкой: так «прицел там, где его нет» работает */
    s.k.aim = aimY + (Math.random() - 0.5) * 20; s.k.react = KEEPER_REACT;
    s.me.stun = 0.25; s.msg = 'Удар!'; s.msgT = 0.6;
  };

  const resetPlay = () => {
    const keep = S.current.goals;
    S.current = { ...fresh(), t: S.current.t, goals: keep, hasOwn: false };
    setPanel(false);
  };

  useEffect(() => {
    const g = cv.current?.getContext('2d');
    if (!g) return undefined;
    g.imageSmoothingEnabled = false;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const s = S.current; s.t += dt;
      const { me, d, k, ball } = s;
      if (s.msgT > 0) s.msgT -= dt;
      if (s.freeze > 0) s.freeze -= dt;
      else {
        me.stun = Math.max(0, me.stun - dt);
        const dx = me.tx - me.x, dy = me.ty - me.y, dist = Math.hypot(dx, dy);
        if (dist > 1 && me.stun <= 0) { const st = Math.min(dist, 74 * dt); me.x += (dx / dist) * st; me.y += (dy / dist) * st; if (Math.abs(dx) > 0.5) me.face = dx > 0 ? 1 : -1; }
        /* мяч */
        if (ball.own) { ball.x = me.x + me.face * 9; ball.y = me.y - 1; }
        else {
          ball.x += ball.vx * dt; ball.y += ball.vy * dt;
          const fr = Math.pow(BALL_FRICTION, dt); ball.vx *= fr; ball.vy *= fr;
          if (ball.y < Y0) { ball.y = Y0; ball.vy = Math.abs(ball.vy); }
          if (ball.y > Y1) { ball.y = Y1; ball.vy = -Math.abs(ball.vy); }
          if (ball.x < X0) { ball.x = X0; ball.vx = Math.abs(ball.vx); }
          if (me.stun <= 0 && Math.hypot(ball.x - me.x, ball.y - me.y) < 11 && Math.hypot(ball.vx, ball.vy) < 140) ball.own = true;
        }
        /* защитники */
        const spd = 36 + s.goals * 6;
        d.forEach((p) => {
          p.cd = Math.max(0, p.cd - dt);
          const tx = ball.own ? me.x : ball.x, ty = ball.own ? me.y : ball.y;
          const ddx = tx - p.x, ddy = ty - p.y, dd = Math.hypot(ddx, ddy) || 1;
          if (dd > 6) { p.x += (ddx / dd) * spd * dt; p.y += (ddy / dd) * spd * dt; p.face = ddx > 0 ? 1 : -1; }
          if (p.cd <= 0 && ball.own && Math.hypot(p.x - me.x, p.y - me.y) < 9) {
            ball.own = false; ball.vx = -me.face * (50 + Math.random() * 60); ball.vy = (Math.random() - 0.5) * 90;
            me.stun = 0.7; p.cd = 1.4; s.msg = 'Отобрали!'; s.msgT = 0.8;
          } else if (p.cd <= 0 && !ball.own && Math.hypot(p.x - ball.x, p.y - ball.y) < 8) {
            ball.vx = -(60 + Math.random() * 80); ball.vy = (Math.random() - 0.5) * 80; p.cd = 0.9;
          }
        });
        /* вратарь */
        if (ball.own) k.aim = null;
        if (k.react > 0) k.react -= dt;
        const flying = !ball.own && ball.vx > 20 && k.aim !== null && k.react <= 0;
        const idleY = 152 + Math.sin(k.ph + s.t * 1.3) * 12;
        k.y += clamp((flying ? (k.aim as number) : idleY) - k.y, -KEEPER_SPEED * dt, KEEPER_SPEED * dt);
        k.y = clamp(k.y, 136, 166);
        /* ворота */
        if (!ball.own && ball.x >= GOAL_X) {
          if (Math.abs(ball.y - k.y) < KEEPER_CATCH) { k.aim = null; ball.x = GOAL_X - 3; ball.vx = -100; ball.vy = (Math.random() - 0.5) * 80; s.msg = 'Вратарь взял!'; s.msgT = 0.9; }
          else { s.goals += 1; s.freeze = 99; s.msg = 'ГОЛ!'; s.msgT = 99; setGoals(s.goals); setPanel(true); }
        }
      }
      if (s.hasOwn !== ball.own) { s.hasOwn = ball.own; setHasBall(ball.own); }
      /* отрисовка */
      g.clearRect(0, 0, VW, VH);
      drawBackdrop(g, 'field', CAMX);
      g.save(); g.translate(-CAMX, 0);
      const ents: Array<{ y: number; fn: () => void }> = [
        { y: k.y, fn: () => drawPerson(g, { x: GOAL_X + 6, y: k.y, face: -1, pose: 'stand', hold: null, moving: true, talk: false, seed: 1 }, LOOKS.g1, now) },
        { y: d[0]!.y, fn: () => drawPerson(g, { x: d[0]!.x, y: d[0]!.y, face: d[0]!.face, pose: 'stand', hold: null, moving: true, talk: false, seed: 2 }, LOOKS.g2, now) },
        { y: d[1]!.y, fn: () => drawPerson(g, { x: d[1]!.x, y: d[1]!.y, face: d[1]!.face, pose: 'stand', hold: null, moving: true, talk: false, seed: 3 }, LOOKS.g3, now) },
        { y: me.y, fn: () => drawPerson(g, { x: me.x, y: me.y, face: me.face, pose: 'stand', hold: null, moving: Math.hypot(me.tx - me.x, me.ty - me.y) > 1.5 && me.stun <= 0, talk: false, seed: 0 }, LOOKS.him, now) },
      ].sort((a, b) => a.y - b.y);
      ents.forEach((e) => e.fn());
      R(g, ball.x - 3, ball.y + 2, 6, 1, 'rgba(0,0,0,.35)');
      D(g, ball.x, ball.y, 3, '#f4f4f4'); R(g, ball.x - 1, ball.y - 1, 2, 2, '#222');
      if (ball.own && s.freeze <= 0) {
        const aimY = Y0 + 4 + (0.5 + 0.5 * Math.sin(s.t * 2.4)) * (Y1 - Y0 - 8);
        for (let i = 0; i < 12; i++) R(g, ball.x + ((GOAL_X - ball.x) * i) / 12, ball.y + ((aimY - ball.y) * i) / 12, 1, 1, 'rgba(255,255,255,.5)');
        R(g, GOAL_X - 8, aimY - 1, 8, 2, '#ff5a6a'); R(g, GOAL_X - 4, aimY - 5, 2, 10, '#ff5a6a');
      }
      g.restore();
      R(g, 6, 6, 74, 14, 'rgba(0,0,0,.6)'); txt(g, `Голы: ${s.goals}`, 43, 16, '#fff', 8);
      if (s.msgT > 0) { txt(g, s.msg, VW / 2, 70, s.msg === 'ГОЛ!' ? '#ffe36a' : '#fff', s.msg === 'ГОЛ!' ? 22 : 12); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const m = S.current.me;
      const onControl = !!(e.target as HTMLElement | null)?.closest?.('button,a,input,select,textarea');
      if (e.key === ' ' || e.key === 'Enter') {
        // если фокус на кнопке, пусть сработает она сама (иначе клавиатурой не нажать «Идти дальше»)
        if (onControl) return;
        e.preventDefault(); shoot();
      } else if (e.key === 'ArrowLeft' || e.key === 'a') { e.preventDefault(); m.tx = clamp(m.x - 50, X0, X1); }
      else if (e.key === 'ArrowRight' || e.key === 'd') { e.preventDefault(); m.tx = clamp(m.x + 50, X0, X1); }
      else if (e.key === 'ArrowUp' || e.key === 'w') { e.preventDefault(); m.ty = clamp(m.y - 20, Y0, Y1); }
      else if (e.key === 'ArrowDown' || e.key === 's') { e.preventDefault(); m.ty = clamp(m.y + 20, Y0, Y1); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const tap = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * VW + CAMX, y = ((e.clientY - r.top) / r.height) * VH;
    S.current.me.tx = clamp(x, X0, X1); S.current.me.ty = clamp(y, Y0, Y1);
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-3xl" style={{ boxShadow: '0 0 0 2px #0b0820, 0 0 0 4px #6d5aa8' }}>
        <canvas ref={cv} width={VW} height={VH} onPointerDown={tap} role="img" aria-label="Футбольное поле во дворе. Тапайте по полю, чтобы бежать, кнопка «Удар!» бьёт по воротам" className="block aspect-[16/9] w-full touch-none bg-ink" style={{ imageRendering: 'pixelated' }} />
        <p className="sr-only" aria-live="assertive">{panel ? `Гол! Голов: ${goals}` : ''}</p>
        {panel && (
          <div className="absolute inset-0 grid place-items-center bg-black/55">
            <div className="text-center">
              <p className="font-hand text-4xl text-amber-300">Гол!</p>
              <p className="mt-1 font-mono text-xs text-lilac/80">Голов: {goals}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={resetPlay} className="rounded-2xl bg-white/10 px-5 py-3 text-sm text-lilac ring-1 ring-white/20 active:scale-95">
                  Играть дальше
                </button>
                <button ref={nextRef} type="button" onClick={() => onDone(true)} className="rounded-2xl bg-coral px-5 py-3 text-sm font-semibold text-ink active:scale-95">
                  Идти дальше ▶
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="rounded-2xl bg-[#120e1e] p-3.5 font-mono text-xs leading-relaxed text-lilac/80" style={{ boxShadow: '0 0 0 2px #0b0820, 0 0 0 4px #6d5aa8' }}>
        <p className="mb-2 font-bold uppercase tracking-wider text-coral">Футбол во дворе</p>
        <p>Тапай по полю, чтобы бежать. Подойди к мячу, и он прилипнет к ногам. Красный прицел ездит по воротам: жми «Удар!», когда он там, где вратаря нет. Защитники отбирают мяч. С клавиатуры: стрелки или WASD, пробел для удара.</p>
        <button
          type="button"
          onClick={shoot}
          disabled={!hasBall || panel}
          className="mt-3 w-full rounded-2xl bg-coral py-3.5 text-base font-bold text-ink transition active:scale-95 disabled:opacity-40"
        >
          Удар! {hasBall ? '' : '(сначала возьми мяч)'}
        </button>
        <button type="button" onClick={() => onDone(false)} className="mt-2 w-full py-3 text-center text-xs text-lilac/60 underline">
          пропустить матч
        </button>
      </div>
    </div>
  );
}
