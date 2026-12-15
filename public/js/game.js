// One round of Danadana on a canvas. The rules live in sim.js; this file only
// draws, reads the player's taps and keeps the touch log.

import { makeSchedule, judge, scoreLog, multiplierFor, RULES } from './sim.js';
import { drawPlayer, drawPlayerShadow, GROUND } from './scenes.js';
import { Ball, Fx, LOOK, ballShadow } from './fx.js';
import { Mover } from './player.js';

const FONT = 'Montserrat, system-ui, sans-serif';

const COUNTDOWN_MS = 3000;
const SWIPE_PX = 28;
const SWIPE_WAIT_MS = 130;

export class Game {
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.env = opts.env;
    this.seed = opts.seed;
    this.best = Number(opts.best) || 0; // the player's record before this round, for the celebration only
    this.onEnd = opts.onEnd || (() => {});
    this.onHud = opts.onHud || (() => {});
    this.onSound = opts.onSound || (() => {}); // (name, volume 0..1, run): looks and sound stay out of the rules
    this.labels = opts.labels || {};
    this.skin = opts.skin || '#8d5a3b';
    this.kit = opts.kit || '#FDBC02';
    this.bot = opts.bot || null; // test hook: { touches: n }
    this.sched = makeSchedule(this.seed, this.env);
    this.log = [];
    this.n = 0; // index of the touch the player is waiting for
    this.score = 0;
    this.streak = 0;
    this.state = 'countdown';
    this.playerX = 500;
    this.mover = new Mover(500); // how the player moves (looks only)
    this.look = LOOK[this.env] || LOOK.mtaani;
    this.ball = new Ball();
    this.ball.wz = 2; // the first ball turns lazily as it drops
    this.fx = new Fx(this.env);
    this.loose = null; // the ball once the round is over: it falls, bounces and rolls
    this.frameAt = performance.now();
    this.pops = [];
    this.pending = null;
    this.prev = { t: 0, x: 500, y: 0.3 }; // where the ball last was
    this.ideal = this.sched.step(0).T;
    this.raf = 0;
    this._down = (e) => this.pointerDown(e);
    this._move = (e) => this.pointerMove(e);
    this._up = (e) => this.pointerUp(e);
    this._resize = () => this.resize();
    canvas.addEventListener('pointerdown', this._down);
    canvas.addEventListener('pointermove', this._move);
    canvas.addEventListener('pointerup', this._up);
    canvas.addEventListener('pointercancel', this._up);
    window.addEventListener('resize', this._resize);
    this.resize();
    this.setUp(); // the player picks his move for the first ball
    this.wall0 = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    this.onHud({ score: 0, touches: 0, mult: 1 });
  }

  // A full-page advert is up: the picture stands still until it is closed. Only ever between rounds.
  freeze(on) {
    if (this.state === 'dead' || !!on === !!this.frozen) return;
    this.frozen = !!on;
    cancelAnimationFrame(this.raf);
    if (!on) this.raf = requestAnimationFrame(this.loop);
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.state = 'dead';
    this.canvas.removeEventListener('pointerdown', this._down);
    this.canvas.removeEventListener('pointermove', this._move);
    this.canvas.removeEventListener('pointerup', this._up);
    this.canvas.removeEventListener('pointercancel', this._up);
    window.removeEventListener('resize', this._resize);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = this.canvas.getBoundingClientRect();
    this.w = this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.h = this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.dpr = dpr;
  }

  // Looks only: the player chooses a move for the coming touch, and that decides how high the ball is met.
  setUp() {
    const step = this.sched.step(this.n);
    this.aimY = this.mover.plan(step.zone, step.trick, step.x, this.w, this.h, Math.max(10, this.w * 0.045));
  }

  // Round clock in ms. Starts at zero when the countdown ends.
  now() {
    return performance.now() - this.wall0 - COUNTDOWN_MS;
  }

  fieldX(e) {
    const r = this.canvas.getBoundingClientRect();
    return Math.max(0, Math.min(1000, Math.round(((e.clientX - r.left) / r.width) * 1000)));
  }

  pointerDown(e) {
    if (this.state !== 'play') return;
    e.preventDefault();
    const t = Math.round(this.now());
    const x = this.fieldX(e);
    this.playerX = x;
    const step = this.sched.step(this.n);
    // A tap while the ball is still on its way up is ignored, not punished.
    if (t < this.ideal - Math.max(step.W, step.T * 0.5)) return;
    if (step.trick) {
      // Wait a moment to see whether this is a swipe up.
      this.pending = { t, x, y: e.clientY, id: e.pointerId, due: performance.now() + SWIPE_WAIT_MS };
    } else {
      this.touch({ t, x, k: 0 });
    }
  }

  pointerMove(e) {
    if (this.state !== 'play') return;
    if (this.pending && e.pointerId === this.pending.id && this.pending.y - e.clientY > SWIPE_PX) {
      const p = this.pending;
      this.pending = null;
      this.touch({ t: p.t, x: p.x, k: 1 });
    }
  }

  pointerUp(e) {
    if (this.pending && e.pointerId === this.pending.id) {
      const p = this.pending;
      this.pending = null;
      if (this.state === 'play') this.touch({ t: p.t, x: p.x, k: 0 });
    }
  }

  touch(tap) {
    const step = this.sched.step(this.n);
    const res = judge(step, this.sched.env, this.ideal, tap, this.streak);
    this.log.push(tap);
    if (!res.ok) return this.finish(res.end);
    this.score += res.points;
    this.streak = res.streak;
    this.mover.touched(performance.now(), res.perfect || res.trick);
    const aimY = this.aimY;
    {
      // looks: spin on the ball, dust from the standing foot, sparks for a perfect touch or a trick
      const cx = (step.x / 1000) * this.w, cy = aimY * this.h, size = this.h * 0.024;
      this.ball.kick(step.zone, this.sched.step(this.n + 1).x - step.x, res.trick);
      if (step.zone !== 2) this.fx.puff((this.mover.x / 1000) * this.w, this.h * GROUND, size, res.trick ? 1 : 0.55);
      this.onSound(step.zone === 2 ? 'head' : 'kick', 1);
      if (res.trick) this.onSound('trick', 1);
      if (res.perfect) this.onSound('perfect', 1, res.streak); // streak = perfect touches in a row, this one included
      if (res.trick) this.fx.sparks(cx, cy, size, '#ff5fa2', 12);
      else if (res.perfect) this.fx.sparks(cx, cy, size, '#FDBC02', 8);
    }
    this.prev = { t: tap.t, x: step.x, y: aimY };
    this.n += 1;
    this.ideal = tap.t + this.sched.step(this.n).T;
    this.setUp();
    const word = res.trick ? this.labels.trick : res.perfect ? this.labels.perfect : this.labels.clean;
    this.pops.push({ text: `${word || ''} +${res.points}`, x: step.x, y: aimY, at: performance.now(), big: res.perfect || res.trick });
    this.onHud({ score: this.score, touches: this.n, mult: multiplierFor(this.streak) });
  }

  finish(reason) {
    if (this.state !== 'play') return;
    {
      // looks: from here the ball is loose. Take its place and speed now, then let it fall, bounce and roll.
      const t = this.now(), a = this.ballAt(t), b = this.ballAt(t - 16);
      const px = (v) => (v / 1000) * this.w;
      // A dropped ball is already at the ground when the round ends: start it just above, still coming down, so it lands and bounces.
      const r = Math.max(10, this.w * 0.045), floor = this.h * GROUND - r;
      const vy = ((a.y - b.y) * this.h) / 0.016;
      this.loose = { x: px(a.x), y: Math.min(a.y * this.h, floor - this.h * 0.03), vx: (px(a.x) - px(b.x)) / 0.016, vy: reason === 'drop' ? Math.max(vy, this.h * 1.0) : vy, rest: false };
    }
    this.onSound('whistle', 1);
    this.state = 'over';
    this.endReason = reason;
    this.endWall = performance.now();
    // The result shown is recomputed from the log, exactly as the server will do.
    const result = scoreLog(this.seed, this.env, this.log);
    this.mover.finish(reason, performance.now(), result.score, this.best); // how he takes it depends on the score
    setTimeout(() => {
      if (this.state === 'dead') return;
      this.onEnd({ ...result, seed: this.seed, env: this.env, log: this.log, rules: RULES.version });
    }, 1400); // long enough to see how the player takes it before the result card covers them
  }

  ballAt(t) {
    const step = this.sched.step(this.n);
    const span = Math.max(1, this.ideal - this.prev.t);
    const u = (t - this.prev.t) / span;
    const y1 = this.aimY;
    const apex = Math.min(0.34, 0.26 * (span / RULES.baseFlightMs) + 0.06);
    const x = this.prev.x + (step.x - this.prev.x) * Math.min(u, 1.15);
    let y = this.prev.y + (y1 - this.prev.y) * u - apex * 4 * u * (1 - u);
    if (this.n === 0) y = 0.12 + (y1 - 0.12) * u * u; // first ball simply drops
    return { x, y: Math.min(y, GROUND - 0.012), u, step };
  }

  loop() {
    if (this.state === 'dead') return;
    const t = this.now();
    if (this.state === 'countdown') {
      const left = Math.max(1, Math.ceil(-t / 1000));
      if (t < 0 && left !== this.counted) { this.counted = left; this.onSound('count', 1); } // 3, 2, 1
      if (t >= 0) { this.state = 'play'; this.onSound('go', 1); }
    }
    if (this.state === 'play') {
      const step = this.sched.step(this.n);
      if (this.pending && performance.now() >= this.pending.due) {
        const p = this.pending;
        this.pending = null;
        this.touch({ t: p.t, x: p.x, k: 0 });
      }
      if (this.bot && this.state === 'play' && t >= this.ideal && this.n < this.bot.touches) {
        this.playerX = step.x;
        this.touch({ t: Math.round(this.ideal), x: step.x, k: step.trick ? 1 : 0 });
      }
      if (this.state === 'play' && t > this.ideal + step.W) this.finish('drop');
      if (this.state === 'play' && t > RULES.capMs) this.finish('cap');
    }
    this.draw(t);
    this.raf = requestAnimationFrame(this.loop);
  }

  draw(t) {
    const { ctx, w, h } = this;
    const nowW0 = performance.now();
    const dt = Math.min(0.05, (nowW0 - this.frameAt) / 1000);
    this.frameAt = nowW0;
    ctx.clearRect(0, 0, w, h); // the scene is the page layer behind this canvas
    const px = (x) => (x / 1000) * w;
    {
      // the player: one frame of his movement
      const playing = this.state !== 'over';
      const nb = this.ballAt(Math.max(t, 0));
      const fig = this.mover.frame(dt, nowW0, this.state === 'play' ? nb.u : 0, this.state === 'play' ? this.ideal - t : 1e9, this.state === 'play' ? nb.x : this.mover.x, playing, this.state !== 'countdown');
      if (fig.stepping > 0.75 && Math.random() < dt * 9) this.fx.puff(px(fig.x), h * GROUND, h * 0.016, 0.35, Math.sign(-this.mover.speed));
      drawPlayerShadow(ctx, w, h, fig, this.look.shadows);
      drawPlayer(ctx, w, h, fig);
      this.fig = fig;
    }

    const r = Math.max(10, w * 0.045);
    if (this.state === 'countdown') {
      const left = Math.ceil(-t / 1000);
      ctx.fillStyle = 'rgba(11,18,40,.5)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${Math.round(w * 0.3)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.max(1, left)), w / 2, h * 0.42);
      return;
    }

    const b = this.ballAt(t);
    const step = b.step;
    const cx = px(step.x);
    const cy = this.aimY * h;

    if (this.state === 'play') {
      // target: a ring that closes on the contact point as the ball arrives
      const left = this.ideal - t;
      const inWindow = Math.abs(left) <= step.W;
      const grow = Math.max(0, Math.min(1, left / 700));
      const ring = r * (1.15 + grow * 1.9);
      ctx.lineWidth = Math.max(4, w * 0.014); // dark edge first, so the ring reads against a bright sky
      ctx.strokeStyle = 'rgba(11,18,40,.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(2, w * 0.008);
      ctx.strokeStyle = step.trick ? '#ff5fa2' : inWindow ? '#36D399' : '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = step.trick ? 'rgba(255,95,162,.32)' : 'rgba(255,255,255,.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
      ctx.fill();
      if (step.trick) {
        ctx.fillStyle = '#fff';
        ctx.font = `800 ${Math.round(r * 1.1)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('↑', cx, cy - r * 2.6);
      }
      if (step.gust) {
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.font = `800 ${Math.round(w * 0.085)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(step.gust < 0 ? '«' : '»', w / 2, h * 0.16);
      }
    }

    // the ball: in play it follows the round's flight; once the round is over it is loose
    const gy = h * GROUND;
    let bx = px(b.x);
    let by = b.y * h;
    if (this.loose) {
      const L = this.loose, floor = gy - r;
      if (!L.rest) {
        L.vy += h * 2.6 * dt;
        L.x += L.vx * dt;
        L.y += L.vy * dt;
        if (L.y >= floor) {
          L.y = floor;
          if (L.vy > h * 0.12) {
            this.fx.puff(L.x, gy, r * 1.5, Math.min(1.8, L.vy / (h * 0.6)), Math.sign(L.vx));
            this.ball.squash = Math.min(1, L.vy / (h * 0.9));
            this.onSound('bounce', Math.min(1, L.vy / (h * 0.9)));
            L.vy = -L.vy * 0.46;
            L.vx *= 0.78;
            if (Math.abs(L.vx) < w * 0.12) L.vx = (L.vx >= 0 ? 1 : -1) * w * (0.12 + Math.random() * 0.1); // it never lands dead: it rolls away
          } else {
            L.vy = 0;
            L.vx *= 1 - dt * 1.3; // rolling to a stop
            if (Math.abs(L.vx) < 4) { L.vx = 0; L.rest = true; }
          }
        }
        if (L.x < r) { L.x = r; L.vx = Math.abs(L.vx) * 0.5; }
        if (L.x > w - r) { L.x = w - r; L.vx = -Math.abs(L.vx) * 0.5; }
        // on the ground a ball turns exactly as fast as it travels
        if (L.y >= floor - 1) { this.ball.wz = L.vx / r; this.ball.wx *= 1 - dt * 6; this.ball.wy *= 1 - dt * 6; }
      } else {
        this.ball.wz = 0; this.ball.wx = 0; this.ball.wy = 0;
      }
      bx = L.x;
      by = L.y;
    } else {
      // in the air the spin dies away slowly
      this.ball.wx *= 1 - dt * 0.5;
      this.ball.wy *= 1 - dt * 0.5;
      this.ball.wz *= 1 - dt * 0.3;
      if (step.gust && this.state === 'play') this.fx.gust(w, h, step.gust);
    }
    this.ball.step(dt);
    this.fx.step(dt);
    ballShadow(ctx, this.look, bx, by, gy, r, h);
    this.ball.draw(ctx, bx, by, r, this.look.night);
    this.fx.draw(ctx);

    // the start call, for a moment after the countdown
    if (this.state === 'play' && t < 700 && this.labels.go) {
      const a = t / 700;
      ctx.globalAlpha = 1 - a * a;
      ctx.fillStyle = '#FDBC02';
      ctx.strokeStyle = 'rgba(11,18,40,.85)';
      ctx.lineWidth = Math.max(4, w * 0.016);
      ctx.font = `800 ${Math.round(w * (0.17 + a * 0.03))}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(this.labels.go, w / 2, h * 0.42);
      ctx.fillText(this.labels.go, w / 2, h * 0.42);
      ctx.globalAlpha = 1;
    }

    // floating words
    const nowW = performance.now();
    this.pops = this.pops.filter((p) => nowW - p.at < 800);
    for (const p of this.pops) {
      const a = (nowW - p.at) / 800;
      ctx.globalAlpha = 1 - a;
      ctx.fillStyle = p.big ? '#FDBC02' : '#ffffff';
      ctx.strokeStyle = 'rgba(11,18,40,.8)';
      ctx.lineWidth = Math.max(3, w * 0.01);
      ctx.font = `800 ${Math.round(w * (p.big ? 0.062 : 0.048))}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const y = p.y * h - r * 2 - a * h * 0.07;
      ctx.strokeText(p.text, px(p.x), y);
      ctx.fillText(p.text, px(p.x), y);
      ctx.globalAlpha = 1;
    }
  }
}
