// The three places to play. Each is a still picture with a short looping clip of the same view
// (made in Higgsfield, 15 Dec 2026). The page shows them behind a see-through canvas: the still at once,
// the clip faded in over it when the phone and connection allow. Nothing here touches the rules.

export const GROUND = 0.9; // where the player stands, as a share of the canvas height

// slots: the blank advert boards painted into each scene, as shares of the picture (x, y, width, height),
// measured by eye from the stills. A sponsor's artwork is laid over these later.
export const SCENES = {
  mtaani: {
    still: 'img/mtaani.webp',
    video: 'video/mtaani.mp4',
    slots: [
      { id: 'billboard', x: 0.033, y: 0.562, w: 0.173, h: 0.06 },
      { id: 'wall', x: 0.795, y: 0.743, w: 0.189, h: 0.048 },
    ],
  },
  ufukweni: {
    still: 'img/ufukweni.webp',
    video: 'video/ufukweni.mp4',
    slots: [
      { id: 'billboard', x: 0.037, y: 0.701, w: 0.238, h: 0.067 },
      { id: 'kiosk', x: 0.729, y: 0.655, w: 0.215, h: 0.039 },
    ],
  },
  uwanjani: {
    still: 'img/uwanjani.webp',
    video: 'video/uwanjani.mp4',
    slots: [
      { id: 'screen', x: 0.779, y: 0.448, w: 0.192, h: 0.067 },
      { id: 'boards', x: 0, y: 0.83, w: 1, h: 0.033 },
    ],
  },
};

const MOTION_KEY = 'dd_motion';

// Moving scenes cost data and battery. The player's own choice wins; otherwise they are off for
// data-saver mode, a 2G connection, or a phone set to reduce motion.
export function motionChoice() {
  try {
    const v = localStorage.getItem(MOTION_KEY);
    return v === 'on' || v === 'off' ? v : null;
  } catch {
    return null;
  }
}
export function motionWanted() {
  const choice = motionChoice();
  if (choice) return choice === 'on';
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return false;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}
export function setMotion(on) {
  try {
    localStorage.setItem(MOTION_KEY, on ? 'on' : 'off');
  } catch {}
}

export function mountScene(stage, env) {
  const s = SCENES[env] || SCENES.mtaani;
  const img = stage.querySelector('img');
  const v = stage.querySelector('video');
  stage.classList.remove('live');
  if (img.getAttribute('src') !== s.still) img.src = s.still;
  v.pause();
  if (!motionWanted()) {
    if (v.getAttribute('src')) {
      v.removeAttribute('src');
      v.load();
    }
    return;
  }
  if (v.getAttribute('src') !== s.video) v.src = s.video;
  v.muted = true;
  v.onplaying = () => {
    if (v.getAttribute('src') === s.video) stage.classList.add('live');
  };
  const p = v.play();
  if (p && p.catch) p.catch(() => {}); // the still stays if the phone refuses to play
}

export function unmountScene(stage) {
  const v = stage.querySelector('video');
  v.pause();
  stage.classList.remove('live');
}

// The first player character (Higgsfield, 15 Dec 2026): four pose pictures on see-through backgrounds, all at one
// scale. Sizes are in sprite pixels, where the standing figure is STAND_H tall; ax is the point across each picture
// that is drawn at the player's position (between body and the foot, knee or forehead that meets the ball).
// A fixed character for now: the avatar builder's parts (hair, kit, skin tone) come later as layered pieces.
export const STAND_H = 560;
// cx: the middle of his body across the picture (player.js leans and mirrors the picture about it).
// ax, sy: where the ball meets him: across the picture, and how high above the ground the touching surface is.
export const POSES = {
  stand: { src: 'img/player-stand.webp', w: 181, h: 562, cx: 90 },
  foot: { src: 'img/player-foot.webp', w: 319, h: 515, cx: 150, ax: 201, sy: 186 },
  knee: { src: 'img/player-knee.webp', w: 347, h: 555, cx: 150, ax: 217, sy: 335 },
  head: { src: 'img/player-head.webp', w: 244, h: 552, cx: 100, ax: 104, sy: 550 },
  // drawn 15 Dec 2026 (Higgsfield, same character): the waiting stance, more touches, tricks and reactions
  ready: { src: 'img/player-ready.webp', w: 299, h: 559, cx: 150 },
  instep: { src: 'img/player-instep.webp', w: 397, h: 556, cx: 211, ax: 137, sy: 161 },
  low: { src: 'img/player-low.webp', w: 350, h: 563, cx: 195, ax: 40, sy: 110 },
  outside: { src: 'img/player-outside.webp', w: 419, h: 565, cx: 220, ax: 310, sy: 239 },
  heel: { src: 'img/player-heel.webp', w: 374, h: 564, cx: 198, ax: 95, sy: 338 },
  thigh: { src: 'img/player-thigh.webp', w: 350, h: 547, cx: 199, ax: 229, sy: 308 },
  chest: { src: 'img/player-chest.webp', w: 405, h: 542, cx: 217, ax: 199, sy: 356 },
  jumphead: { src: 'img/player-jumphead.webp', w: 256, h: 547, cx: 132, ax: 99, sy: 536 },
  atw: { src: 'img/player-atw.webp', w: 419, h: 525, cx: 180, ax: 334, sy: 251 },
  neckstall: { src: 'img/player-neckstall.webp', w: 430, h: 443, cx: 216, ax: 235, sy: 352 },
  rainbow: { src: 'img/player-rainbow.webp', w: 407, h: 555, cx: 222, ax: 358, sy: 300 },
  pump: { src: 'img/player-pump.webp', w: 260, h: 612, cx: 133 },
  slump: { src: 'img/player-slump.webp', w: 260, h: 575, cx: 122 },
  lunge: { src: 'img/player-lunge.webp', w: 427, h: 512, cx: 248 },
};
const CORE = ['stand', 'foot', 'knee', 'head'];
// On data-saver or 2G only the four core pictures are fetched; player.js falls back to them.
const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
const lite = !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')));
for (const [key, p] of Object.entries(POSES)) {
  if (lite && !CORE.includes(key)) continue;
  p.img = new Image();
  p.img.decoding = 'async';
  p.img.src = p.src;
}
const ready = (p) => !!p && !!p.img && p.img.complete && p.img.naturalWidth > 0;
export const poseReady = (key) => ready(POSES[key]);

const poseFor = (key) => {
  let p = POSES[key] || POSES.stand;
  if (!ready(p)) p = POSES.stand;
  return ready(p) ? p : null;
};
// The pose as a flat black shape, made once, for casting shadows.
function shapeOf(p) {
  if (!p.shape) {
    const c = document.createElement('canvas');
    c.width = p.w;
    c.height = p.h;
    const x = c.getContext('2d');
    x.drawImage(p.img, 0, 0, p.w, p.h);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#000';
    x.fillRect(0, 0, p.w, p.h);
    p.shape = c;
  }
  return p.shape;
}

// The player's shadow lying on the ground behind them, one for each light in the scene (fx.js LOOK.shadows).
// fig comes from player.js: { x (0..1000), layers [{ pose, a, flip }], sx, sy, rot, lift }.
export function drawPlayerShadow(ctx, w, h, fig, shadows) {
  const top = fig.layers[fig.layers.length - 1];
  const lay = top.a >= 0.5 ? top : fig.layers[0];
  const p = poseFor(lay.pose);
  if (!p) return;
  const gy = h * GROUND;
  const k = (h * 0.3) / STAND_H;
  for (const s of shadows) {
    ctx.save();
    ctx.globalAlpha = s.a * (1 - Math.min(0.5, fig.lift * 6)); // fainter while he is off the ground
    ctx.translate((fig.x / 1000) * w, gy);
    ctx.transform(1, 0, -s.lean * s.len, s.len, 0, 0); // laid flat: squashed to len, slanted by lean
    ctx.scale(lay.flip * fig.sx, fig.sy);
    ctx.drawImage(shapeOf(p), -p.cx * k, -p.h * k, p.w * k, p.h * k);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Draw the player on the ground line. Everything turns, leans and squashes about the point between his feet.
export function drawPlayer(ctx, w, h, fig) {
  const gy = h * GROUND;
  const u = h * 0.3; // height of the standing figure
  const k = u / STAND_H;
  const x = (fig.x / 1000) * w;
  // a soft dark patch right under the feet
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.ellipse(x, gy + u * 0.006, u * 0.13 * (1 - fig.lift * 3), u * 0.022, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, gy - fig.lift * u);
  ctx.rotate(fig.rot);
  for (const l of fig.layers) {
    const p = poseFor(l.pose);
    if (!p) continue;
    ctx.save();
    ctx.scale(l.flip * fig.sx, fig.sy);
    ctx.globalAlpha = l.a;
    ctx.drawImage(p.img, -p.cx * k, -p.h * k, p.w * k, p.h * k);
    ctx.restore();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
