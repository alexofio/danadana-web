// Placeholder environment art, drawn in code until the Higgsfield scenes are ready.
// Each scene is painted once into an offscreen canvas and reused every frame.

import { mulberry32 } from './sim.js';

export const GROUND = 0.9; // ground line as a share of the canvas height

const cache = new Map();

export function sceneFor(env, w, h) {
  const key = `${env}:${w}x${h}`;
  if (cache.has(key)) return cache.get(key);
  cache.clear();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  (PAINT[env] || PAINT.mtaani)(ctx, w, h);
  cache.set(key, c);
  return c;
}

function sky(ctx, w, h, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, h * GROUND);
  stops.forEach(([at, col]) => g.addColorStop(at, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function ground(ctx, w, h, top, bottom) {
  const y = h * GROUND;
  const g = ctx.createLinearGradient(0, y, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, y, w, h - y);
}

const PAINT = {
  mtaani(ctx, w, h) {
    const r = mulberry32(11);
    sky(ctx, w, h, [[0, '#f7d08a'], [0.6, '#f2a65a'], [1, '#e9853f']]);
    // houses and shops along the street
    const base = h * GROUND;
    let x = -10;
    while (x < w) {
      const bw = w * (0.16 + r() * 0.14);
      const bh = h * (0.2 + r() * 0.14);
      ctx.fillStyle = ['#c9764a', '#d9a066', '#b85c3c', '#e0b87e'][Math.floor(r() * 4)];
      ctx.fillRect(x, base - bh, bw, bh);
      ctx.fillStyle = '#7a3b22';
      ctx.fillRect(x - 4, base - bh - h * 0.012, bw + 8, h * 0.014); // tin roof
      ctx.fillStyle = 'rgba(40,20,10,.55)';
      ctx.fillRect(x + bw * 0.38, base - bh * 0.5, bw * 0.22, bh * 0.5); // door
      // sponsor slot: a painted shop sign
      ctx.fillStyle = '#fff3d6';
      ctx.fillRect(x + bw * 0.12, base - bh * 0.86, bw * 0.76, bh * 0.2);
      x += bw + w * 0.02;
    }
    ground(ctx, w, h, '#b86b3d', '#8f4a27');
    // stick goalposts
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = Math.max(3, w * 0.008);
    ctx.beginPath();
    ctx.moveTo(w * 0.06, base);
    ctx.lineTo(w * 0.06, base - h * 0.14);
    ctx.lineTo(w * 0.24, base - h * 0.14);
    ctx.lineTo(w * 0.24, base);
    ctx.stroke();
  },

  ufukweni(ctx, w, h) {
    sky(ctx, w, h, [[0, '#ff8f5a'], [0.55, '#ffc47a'], [1, '#ffe3a6']]);
    ctx.fillStyle = '#fff1c2';
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.5, w * 0.11, 0, Math.PI * 2);
    ctx.fill();
    // sea
    const seaTop = h * 0.56;
    const g = ctx.createLinearGradient(0, seaTop, 0, h * GROUND);
    g.addColorStop(0, '#1f8a8a');
    g.addColorStop(1, '#4fb8a8');
    ctx.fillStyle = g;
    ctx.fillRect(0, seaTop, w, h * GROUND - seaTop);
    // dhow
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(w * 0.2, h * 0.6, w * 0.14, h * 0.012);
    ctx.fillStyle = '#fff8e8';
    ctx.beginPath();
    ctx.moveTo(w * 0.27, h * 0.6);
    ctx.lineTo(w * 0.27, h * 0.5);
    ctx.lineTo(w * 0.35, h * 0.595);
    ctx.fill();
    ground(ctx, w, h, '#f0d49a', '#d9b877');
    // palm
    ctx.strokeStyle = '#5a4023';
    ctx.lineWidth = w * 0.022;
    ctx.beginPath();
    ctx.moveTo(w * 0.9, h * GROUND);
    ctx.quadraticCurveTo(w * 0.84, h * 0.66, w * 0.88, h * 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#2f6b3a';
    ctx.lineWidth = w * 0.016;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.95 + (i * Math.PI * 0.9) / 5;
      ctx.beginPath();
      ctx.moveTo(w * 0.88, h * 0.5);
      ctx.quadraticCurveTo(
        w * 0.88 + Math.cos(a) * w * 0.1,
        h * 0.5 + Math.sin(a) * w * 0.14,
        w * 0.88 + Math.cos(a) * w * 0.2,
        h * 0.5 + Math.sin(a) * w * 0.08 + w * 0.05,
      );
      ctx.stroke();
    }
  },

  uwanjani(ctx, w, h) {
    const r = mulberry32(29);
    sky(ctx, w, h, [[0, '#050a1c'], [0.7, '#0b1a44'], [1, '#12306b']]);
    // stand with a crowd
    const top = h * 0.5;
    const base = h * GROUND;
    ctx.fillStyle = '#16224a';
    ctx.fillRect(0, top, w, base - top);
    const cols = ['#f2b544', '#e8e8f0', '#e05a4a', '#4aa3e0', '#7fd18a'];
    const s = Math.max(2, w * 0.007);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = cols[Math.floor(r() * cols.length)];
      ctx.globalAlpha = 0.35 + r() * 0.5;
      ctx.fillRect(r() * w, top + r() * (base - top - h * 0.06), s, s);
    }
    ctx.globalAlpha = 1;
    // sponsor slot: pitch-side boards
    ctx.fillStyle = '#0b1228';
    ctx.fillRect(0, base - h * 0.055, w, h * 0.055);
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((w * i) / 4, base - h * 0.055);
      ctx.lineTo((w * i) / 4, base);
      ctx.stroke();
    }
    // floodlights
    [0.12, 0.88].forEach((fx) => {
      const g = ctx.createRadialGradient(w * fx, h * 0.14, 0, w * fx, h * 0.14, w * 0.5);
      g.addColorStop(0, 'rgba(255,250,220,.75)');
      g.addColorStop(0.15, 'rgba(255,250,220,.22)');
      g.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#cfd6e8';
      ctx.fillRect(w * fx - 2, h * 0.14, 4, top - h * 0.14);
    });
    // pitch
    const y = base;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#1f8a45' : '#23994d';
      ctx.fillRect((w * i) / 6, y, w / 6 + 1, h - y);
    }
  },
};

// Placeholder player figure. Replaced by the cut-out avatar puppet later.
export function drawPlayer(ctx, x, h, w, pose, kick, skin, kit) {
  const gy = h * GROUND;
  const u = h * 0.3; // figure height
  const headR = u * 0.11;
  const hipY = gy - u * 0.46;
  const shoulderY = gy - u * 0.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.ellipse(x, gy + u * 0.015, u * 0.2, u * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  // legs
  const legW = u * 0.075;
  ctx.strokeStyle = skin;
  ctx.lineWidth = legW;
  const lift = kick; // 0..1
  const standX = x - u * 0.07;
  ctx.beginPath();
  ctx.moveTo(x - u * 0.05, hipY);
  ctx.lineTo(standX, gy - u * 0.03);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + u * 0.05, hipY);
  if (pose === 1) {
    // knee up
    ctx.lineTo(x + u * 0.17, hipY - u * 0.05 * lift + u * 0.2 * (1 - lift));
    ctx.lineTo(x + u * 0.16, hipY + u * 0.22 + u * 0.2 * (1 - lift));
  } else if (pose === 0) {
    // foot out in front
    ctx.lineTo(x + u * 0.1 + u * 0.06 * lift, hipY + u * 0.22);
    ctx.lineTo(x + u * 0.1 + u * 0.14 * lift, gy - u * 0.03 - u * 0.14 * lift);
  } else {
    ctx.lineTo(x + u * 0.08, gy - u * 0.03);
  }
  ctx.stroke();
  // shorts
  ctx.fillStyle = '#0b1228';
  ctx.fillRect(x - u * 0.11, hipY - u * 0.06, u * 0.22, u * 0.15);
  // jersey
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.roundRect(x - u * 0.12, shoulderY, u * 0.24, u * 0.32, u * 0.05);
  ctx.fill();
  // arms
  ctx.strokeStyle = skin;
  ctx.lineWidth = u * 0.055;
  ctx.beginPath();
  ctx.moveTo(x - u * 0.12, shoulderY + u * 0.04);
  ctx.lineTo(x - u * 0.24, shoulderY + u * 0.2);
  ctx.moveTo(x + u * 0.12, shoulderY + u * 0.04);
  ctx.lineTo(x + u * 0.24, shoulderY + u * 0.18);
  ctx.stroke();
  // head (nods up for a header)
  const hy = shoulderY - headR * 0.9 - (pose === 2 ? u * 0.03 * lift : 0);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(x, hy, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b1210';
  ctx.beginPath();
  ctx.arc(x, hy - headR * 0.25, headR * 1.02, Math.PI, 0);
  ctx.fill();
}

export function drawBall(ctx, x, y, r, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#14141c';
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#14141c';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38);
  }
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
}
