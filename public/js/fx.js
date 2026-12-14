// Looks only: the football (a real spinning sphere), dust, sand, grass and sparks, and the shadows each scene casts.
// Nothing here touches the rules or the score, so random numbers are fine.

// ---------- the ball: a truncated-icosahedron football drawn from its 12 black pentagons and their seams ----------
const PHI = (1 + Math.sqrt(5)) / 2;
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const CENTRES = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) CENTRES.push(norm([0, a, b * PHI]), norm([a, b * PHI, 0]), norm([b * PHI, 0, a]));
const PENT_ANGLE = 0.36; // how far a pentagon's corners sit from its centre, in radians
const PENTS = CENTRES.map((c) => {
  const e1 = norm(cross(c, Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const e2 = cross(c, e1);
  const out = [];
  for (let i = 0; i < 5; i++) {
    const t = (i * 2 * Math.PI) / 5;
    const ca = Math.cos(PENT_ANGLE), sa = Math.sin(PENT_ANGLE);
    out.push(norm([ca * c[0] + sa * (Math.cos(t) * e1[0] + Math.sin(t) * e2[0]), ca * c[1] + sa * (Math.cos(t) * e1[1] + Math.sin(t) * e2[1]), ca * c[2] + sa * (Math.cos(t) * e1[2] + Math.sin(t) * e2[2])]));
  }
  return out;
});
// Seams: each pentagon corner joins the nearest corner of another pentagon.
const SEAMS = [];
PENTS.forEach((pa, i) => pa.forEach((p) => {
  let best = null, bd = 9;
  PENTS.forEach((pb, j) => { if (j !== i) pb.forEach((q) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < bd) { bd = d; best = q; } }); });
  if (i < PENTS.findIndex((pb) => pb.includes(best))) SEAMS.push([p, best]);
}));

export class Ball {
  constructor() {
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; // orientation
    this.wx = 0; this.wy = 0; this.wz = 0; // spin, radians a second, about the screen's x, y and z axes
    this.squash = 0; // 1 at a touch, eases to 0
    this.ticks = 0;
  }
  // A touch sets the ball spinning: backspin from a foot or knee, a flick sideways when it is sent across.
  kick(zone, dx, trick) {
    const s = trick ? 2.2 : 1;
    this.wx = (zone === 2 ? 3 : 9 + Math.random() * 4) * s;
    this.wy = (dx / 60) * 5 + (Math.random() - 0.5) * 2;
    this.wz = (dx / 60) * 4 * s + (trick ? 10 : 0);
    this.squash = 1;
  }
  step(dt) {
    const rot = (ax, a) => {
      if (!a) return;
      const c = Math.cos(a), s = Math.sin(a), m = this.m;
      const R = ax === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : ax === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1];
      this.m = [0, 1, 2].flatMap((r) => [0, 1, 2].map((k) => R[r * 3] * m[k] + R[r * 3 + 1] * m[3 + k] + R[r * 3 + 2] * m[6 + k]));
    };
    rot(0, this.wx * dt); rot(1, this.wy * dt); rot(2, this.wz * dt);
    this.squash = Math.max(0, this.squash - dt * 7);
    if (++this.ticks % 900 === 0) { // keep the matrix square after many small turns
      const a = norm(this.m.slice(0, 3)), b0 = this.m.slice(3, 6), d = a[0] * b0[0] + a[1] * b0[1] + a[2] * b0[2];
      const b = norm([b0[0] - d * a[0], b0[1] - d * a[1], b0[2] - d * a[2]]), c = cross(a, b);
      this.m = [...a, ...b, ...c];
    }
  }
  draw(ctx, x, y, r, night) {
    const m = this.m;
    const tx = (p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
    const sq = 1 - this.squash * 0.16;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 + this.squash * 0.1, sq);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fbfbf7';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(20,22,34,.55)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    for (const [p, q] of SEAMS) {
      const a = tx(p), b = tx(q);
      if (a[2] + b[2] > 0.1) { ctx.moveTo(a[0] * r, a[1] * r); ctx.lineTo(b[0] * r, b[1] * r); }
    }
    ctx.stroke();
    ctx.fillStyle = '#14161f';
    for (const pent of PENTS) {
      const pts = pent.map(tx);
      if (pts.reduce((s, p) => s + p[2], 0) < -1.2) continue; // on the far side
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0] * r, p[1] * r) : ctx.moveTo(p[0] * r, p[1] * r)));
      ctx.closePath();
      ctx.fill();
    }
    // roundness: light from the upper left, shade to the lower right
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
    g.addColorStop(0, 'rgba(255,255,255,.5)');
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(1, night ? 'rgba(6,10,30,.5)' : 'rgba(40,24,10,.38)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    ctx.lineWidth = Math.max(1.5, r * 0.1);
    ctx.strokeStyle = '#14161f';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// ---------- what each scene's ground and light are like ----------
// shadow: how the player's shadow lies on the ground. len = its length as a share of the figure's height,
// lean = how far it slants sideways, a = how dark. The stadium's floodlights throw two.
export const LOOK = {
  mtaani: { dust: ['#c98458', '#b96f44', '#dba27a'], kind: 'dust', shadows: [{ len: 0.2, lean: 1.1, a: 0.34 }], night: false },
  ufukweni: { dust: ['#f6e3ae', '#ecd08f', '#fff3cf'], kind: 'sand', shadows: [{ len: 0.09, lean: 0.25, a: 0.4 }], night: false },
  uwanjani: { dust: ['#59b84a', '#2f8f38', '#8ad46e'], kind: 'grass', shadows: [{ len: 0.11, lean: 1.4, a: 0.2 }, { len: 0.11, lean: -1.4, a: 0.2 }], night: true },
};

// ---------- particles ----------
const MAX = 90;
export class Fx {
  constructor(env) {
    this.look = LOOK[env] || LOOK.mtaani;
    this.p = [];
  }
  add(o) { if (this.p.length < MAX) this.p.push(o); }
  // A puff from the ground at (x, y): dust or sand billows, grass flies up in flecks. size is in pixels.
  puff(x, y, size, strength = 1, dir = 0) {
    const L = this.look, n = Math.round((L.kind === 'grass' ? 7 : 6) * strength);
    for (let i = 0; i < n; i++) {
      const col = L.dust[Math.floor(Math.random() * L.dust.length)];
      if (L.kind === 'grass') {
        this.add({ t: 'fleck', x: x + (Math.random() - 0.5) * size, y, vx: (Math.random() - 0.5 + dir * 0.5) * size * 5, vy: -(1.5 + Math.random() * 3) * size, g: size * 14, r: size * (0.08 + Math.random() * 0.08), rot: Math.random() * 6, life: 0, max: 0.45 + Math.random() * 0.3, col });
      } else {
        this.add({ t: 'cloud', x: x + (Math.random() - 0.5) * size, y: y - Math.random() * size * 0.2, vx: (Math.random() - 0.5 + dir * 0.6) * size * 2.2, vy: -(0.3 + Math.random() * 1.1) * size, g: -size * 0.4, r: size * (0.22 + Math.random() * 0.25), grow: size * (0.5 + Math.random() * 0.6), life: 0, max: 0.5 + Math.random() * 0.45, col, a: L.kind === 'sand' ? 0.7 : 0.6 });
      }
    }
  }
  // A ring of short sparks where a perfect touch or a trick lands.
  sparks(x, y, size, col, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, sp = size * (5 + Math.random() * 4);
      this.add({ t: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: size * 6, r: size * 0.12, life: 0, max: 0.28 + Math.random() * 0.15, col });
    }
  }
  // Sand or dust carried across the screen by a gust (dir -1 left, 1 right).
  gust(w, h, dir) {
    if (Math.random() > 0.5) return;
    const L = this.look;
    this.add({ t: 'streak', x: dir > 0 ? -20 : w + 20, y: h * (0.45 + Math.random() * 0.42), vx: dir * w * (0.9 + Math.random() * 0.6), vy: (Math.random() - 0.5) * h * 0.03, g: 0, r: w * (0.02 + Math.random() * 0.03), life: 0, max: 1.1, col: L.dust[0] });
  }
  step(dt) {
    for (const p of this.p) {
      p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t === 'cloud') { p.r += p.grow * dt; p.vx *= 1 - dt * 2.5; p.vy *= 1 - dt * 2; }
      if (p.t === 'fleck') p.rot += dt * 9;
    }
    this.p = this.p.filter((p) => p.life < p.max);
  }
  draw(ctx) {
    for (const p of this.p) {
      const k = p.life / p.max;
      ctx.fillStyle = p.col;
      if (p.t === 'cloud') {
        // a soft-edged billow: solid in the middle, fading to nothing at the rim
        ctx.globalAlpha = p.a * (1 - k) * (1 - k);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, p.col);
        g.addColorStop(0.45, p.col);
        g.addColorStop(1, `${p.col}00`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      } else if (p.t === 'fleck') {
        ctx.globalAlpha = 1 - k * k;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.r, -p.r * 0.35, p.r * 2, p.r * 0.7); ctx.restore();
      } else if (p.t === 'spark') {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(1.5, p.r); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
      } else {
        ctx.globalAlpha = 0.35 * Math.sin(Math.PI * Math.min(1, k));
        ctx.fillRect(p.x, p.y, p.r * 2.2, Math.max(1, p.r * 0.07));
      }
    }
    ctx.globalAlpha = 1;
  }
}

// The ball's shadow on the ground: tighter and darker as the ball comes down. One for each light in the scene.
export function ballShadow(ctx, look, bx, by, gy, r, h) {
  const up = Math.max(0, Math.min(1, (gy - by) / (h * 0.55))); // 0 on the ground, 1 high up
  for (const s of look.shadows) {
    const x = bx + s.lean * (gy - by) * 0.12, rx = r * (1.05 - up * 0.45), ry = r * (0.3 - up * 0.12);
    const g = ctx.createRadialGradient(x, gy + r * 0.15, 0, x, gy + r * 0.15, rx);
    const a = (s.a + 0.12) * (1 - up * 0.72);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(0.6, `rgba(0,0,0,${a * 0.55})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(x, gy + r * 0.15); ctx.scale(1, ry / rx); ctx.translate(-x, -(gy + r * 0.15));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, gy + r * 0.15, rx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
